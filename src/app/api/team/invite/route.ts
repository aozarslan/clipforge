/**
 * POST /api/team/invite
 *
 * Owner creates an invite for an email. Returns invite token — the UI shows
 * a copyable URL (/team/accept/[token]) that the invitee opens to accept.
 *
 * In production this would email the invitee; for MVP we just surface the URL.
 *
 * Auth: only the team owner.
 * Rate limit: 50 / hr / team.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { randomBytes } from "node:crypto";

const inviteSchema = z.object({
  email: z.email().max(120),
  role: z.enum(["editor", "viewer"]).default("editor"),
});

const INVITE_TTL_DAYS = 7;

function makeToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const team = await prisma.team.findFirst({
    where: { ownerId: authUser.id },
    select: { id: true },
  });
  if (!team) {
    return NextResponse.json(
      errorResponse("Önce bir takım oluştur."),
      { status: 400 }
    );
  }

  const rl = await rateLimit(`team:invite:${team.id}`, 50, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçerli email gerekli"), {
      status: 400,
    });
  }

  // Cap: max 25 active invites per team
  const open = await prisma.teamInvite.count({
    where: { teamId: team.id, acceptedAt: null, expiresAt: { gt: new Date() } },
  });
  if (open >= 25) {
    return NextResponse.json(
      errorResponse("Aynı anda en fazla 25 açık davetin olabilir."),
      { status: 400 }
    );
  }

  const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

  const invite = await prisma.teamInvite.create({
    data: {
      teamId: team.id,
      email: parsed.data.email.toLowerCase(),
      role: parsed.data.role,
      token: makeToken(),
      invitedBy: authUser.id,
      expiresAt,
    },
  });

  log.info("team.invite_created", {
    userId: authUser.id,
    teamId: team.id,
    inviteId: invite.id,
  });

  // Resolve team name + inviter name for the email
  const [teamInfo, inviter] = await Promise.all([
    prisma.team.findUnique({
      where: { id: team.id },
      select: { name: true },
    }),
    prisma.user.findUnique({
      where: { id: authUser.id },
      select: { name: true, email: true },
    }),
  ]);

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? "https://clipforge.app";
  const acceptUrl = `${baseUrl}/team/accept/${invite.token}`;

  // Fire-and-forget — failure doesn't block the API response. UI still
  // surfaces the copyable accept-link in case email never arrives.
  void (async () => {
    const { teamInviteEmail, sendEmail } = await import("@/lib/email");
    const tpl = teamInviteEmail({
      inviterName:
        inviter?.name ?? inviter?.email?.split("@")[0] ?? "Bir kullanıcı",
      teamName: teamInfo?.name ?? "ClipForge",
      role: parsed.data.role,
      acceptUrl,
    });
    await sendEmail({
      to: invite.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
  })();

  return NextResponse.json(
    successResponse({
      invite: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        token: invite.token,
        expiresAt: invite.expiresAt,
        acceptUrl: `/team/accept/${invite.token}`,
      },
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
