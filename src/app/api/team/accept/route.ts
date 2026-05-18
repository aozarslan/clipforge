/**
 * POST /api/team/accept
 *
 * Accept a pending team invite. Validates the token, ensures the invited
 * email matches the logged-in user's email (security check — prevents one
 * user accepting another's invite even with leaked token).
 *
 * Body: { token: string }
 *
 * Returns: { team, role }
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const acceptSchema = z.object({
  token: z.string().min(20).max(80),
});

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true },
  });
  if (!dbUser) {
    return NextResponse.json(errorResponse("Kullanıcı bulunamadı"), {
      status: 404,
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = acceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz token"), { status: 400 });
  }

  const invite = await prisma.teamInvite.findUnique({
    where: { token: parsed.data.token },
    select: {
      id: true,
      teamId: true,
      email: true,
      role: true,
      acceptedAt: true,
      expiresAt: true,
      team: { select: { id: true, name: true } },
    },
  });

  if (!invite) {
    return NextResponse.json(errorResponse("Davet bulunamadı"), { status: 404 });
  }
  if (invite.acceptedAt) {
    return NextResponse.json(errorResponse("Bu davet zaten kabul edildi"), {
      status: 400,
    });
  }
  if (invite.expiresAt < new Date()) {
    return NextResponse.json(errorResponse("Davetin süresi dolmuş"), {
      status: 400,
    });
  }
  if (invite.email.toLowerCase() !== dbUser.email.toLowerCase()) {
    return NextResponse.json(
      errorResponse("Bu davet farklı bir email için."),
      { status: 403 }
    );
  }

  // Ensure not already in another team as a member (one team per user)
  const existingMembership = await prisma.teamMembership.findFirst({
    where: { userId: authUser.id },
    select: { id: true, teamId: true },
  });
  if (existingMembership) {
    if (existingMembership.teamId === invite.teamId) {
      return NextResponse.json(
        errorResponse("Zaten bu takımın üyesisin."),
        { status: 400 }
      );
    }
    return NextResponse.json(
      errorResponse(
        "Önce mevcut takımdan ayrılman gerekiyor — kullanıcılar yalnızca bir takıma ait olabilir."
      ),
      { status: 400 }
    );
  }

  await prisma.$transaction([
    prisma.teamMembership.create({
      data: {
        teamId: invite.teamId,
        userId: authUser.id,
        role: invite.role,
      },
    }),
    prisma.teamInvite.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    }),
  ]);

  log.info("team.invite_accepted", {
    userId: authUser.id,
    teamId: invite.teamId,
    inviteId: invite.id,
  });

  return NextResponse.json(
    successResponse({
      team: invite.team,
      role: invite.role,
    })
  );
}
