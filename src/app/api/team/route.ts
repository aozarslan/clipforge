/**
 * /api/team
 *
 * GET  — get user's current team (if any) with members + pending invites
 * POST — create a team (one per user as owner)
 *
 * Auth: AGENCY plan only — team workspace is the plan's flagship feature.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const createSchema = z.object({
  name: z.string().min(1).max(80),
});

async function getTeamContext(userId: string) {
  // First, see if user is an owner
  const owned = await prisma.team.findFirst({
    where: { ownerId: userId },
    select: {
      id: true,
      name: true,
      creditsLimit: true,
      creditsUsed: true,
      createdAt: true,
    },
  });

  if (owned) return { team: owned, role: "owner" as const };

  // Otherwise, see if user is a member
  const membership = await prisma.teamMembership.findFirst({
    where: { userId },
    select: {
      role: true,
      team: {
        select: {
          id: true,
          name: true,
          creditsLimit: true,
          creditsUsed: true,
          createdAt: true,
        },
      },
    },
  });
  if (membership?.team)
    return { team: membership.team, role: membership.role as "editor" | "viewer" };

  return null;
}

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const ctx = await getTeamContext(authUser.id);
  if (!ctx) {
    return NextResponse.json(successResponse({ team: null }));
  }

  // Load members + open invites
  const [members, invites] = await Promise.all([
    prisma.teamMembership.findMany({
      where: { teamId: ctx.team.id },
      orderBy: { joinedAt: "asc" },
      select: {
        id: true,
        role: true,
        joinedAt: true,
        userId: true,
      },
    }),
    prisma.teamInvite.findMany({
      where: { teamId: ctx.team.id, acceptedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
      },
    }),
  ]);

  // Resolve user details for members
  const userIds = members.map((m) => m.userId);
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, email: true, name: true, avatarUrl: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  return NextResponse.json(
    successResponse({
      team: ctx.team,
      role: ctx.role,
      members: members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: m.role,
        joinedAt: m.joinedAt,
        email: userMap.get(m.userId)?.email ?? null,
        name: userMap.get(m.userId)?.name ?? null,
        avatarUrl: userMap.get(m.userId)?.avatarUrl ?? null,
      })),
      invites,
    })
  );
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  if (dbUser?.plan !== "AGENCY") {
    return NextResponse.json(
      errorResponse("Takım workspace yalnızca AGENCY planlarında. Yükselt."),
      { status: 403 }
    );
  }

  const rl = await rateLimit(`team:create:${authUser.id}`, 5, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  // Prevent duplicate owned teams
  const existing = await prisma.team.findFirst({
    where: { ownerId: authUser.id },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      errorResponse("Zaten bir takımın var. Sadece bir takıma sahip olabilirsin."),
      { status: 409, headers: rateLimitHeaders(rl) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Takım adı gerekli"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const team = await prisma.$transaction(async (tx) => {
    const t = await tx.team.create({
      data: {
        name: parsed.data.name,
        ownerId: authUser.id,
      },
    });
    // Owner is also a membership row for unified queries
    await tx.teamMembership.create({
      data: {
        teamId: t.id,
        userId: authUser.id,
        role: "owner",
      },
    });
    return t;
  });

  log.info("team.created", { userId: authUser.id, teamId: team.id });

  return NextResponse.json(successResponse({ team }), {
    headers: rateLimitHeaders(rl),
  });
}
