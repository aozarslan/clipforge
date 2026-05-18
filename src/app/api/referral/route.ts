/**
 * /api/referral
 *
 * GET  — get or create the user's referral code + list referrals
 * POST — claim a referral code at signup (or after) — body { code: "ALI-K9T2" }
 *
 * Reward logic (executed by Stripe webhook when invitee's first paid sub
 * activates): see /api/webhooks/stripe → applyReferralReward.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const claimSchema = z.object({
  code: z.string().min(3).max(40).regex(/^[A-Z0-9-]+$/i),
});

/** Generates a short readable code from the user's name/email. */
function buildCode(seed: string): string {
  const base = seed
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase() || "USER";
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}-${rand}`;
}

/** Idempotently fetch or create the user's invite code. */
async function getOrCreateCode(userId: string, seed: string): Promise<string> {
  const existing = await prisma.referral.findFirst({
    where: { inviterId: userId, status: { in: ["pending_signup", "pending_paid"] } },
    select: { code: true },
  });
  if (existing) return existing.code;

  // Try a few candidates to avoid unique-constraint races
  for (let i = 0; i < 5; i++) {
    const code = buildCode(seed);
    try {
      await prisma.referral.create({
        data: {
          inviterId: userId,
          code,
          status: "pending_signup",
          expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        },
      });
      return code;
    } catch {
      // collision — retry
    }
  }
  throw new Error("Kod üretilemedi");
}

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { name: true, email: true },
  });
  const seed = dbUser?.name ?? dbUser?.email?.split("@")[0] ?? "user";

  const code = await getOrCreateCode(authUser.id, seed);

  // Pull all referrals where user is inviter
  const referrals = await prisma.referral.findMany({
    where: { inviterId: authUser.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      code: true,
      inviteeId: true,
      status: true,
      rewardedAt: true,
      creditsAwarded: true,
      createdAt: true,
    },
  });

  // Stats
  const totalRewardedCredits = referrals
    .filter((r) => r.status === "rewarded")
    .reduce((sum, r) => sum + r.creditsAwarded, 0);

  return NextResponse.json(
    successResponse({
      code,
      referrals,
      stats: {
        total: referrals.length,
        rewarded: referrals.filter((r) => r.status === "rewarded").length,
        pendingPaid: referrals.filter((r) => r.status === "pending_paid").length,
        totalRewardedCredits,
      },
    })
  );
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`referral:claim:${authUser.id}`, 10, 3600);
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
  const parsed = claimSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Kod biçimi yanlış"), { status: 400 });
  }

  const code = parsed.data.code.toUpperCase();

  // Find inviter referral
  const referral = await prisma.referral.findUnique({
    where: { code },
    select: { id: true, inviterId: true, inviteeId: true, status: true, expiresAt: true },
  });

  if (!referral) {
    return NextResponse.json(errorResponse("Kod bulunamadı"), { status: 404 });
  }
  if (referral.inviterId === authUser.id) {
    return NextResponse.json(errorResponse("Kendi kodunu kullanamazsın"), {
      status: 400,
    });
  }
  if (referral.expiresAt && referral.expiresAt < new Date()) {
    return NextResponse.json(errorResponse("Kodun süresi dolmuş"), { status: 400 });
  }
  if (referral.inviteeId) {
    return NextResponse.json(errorResponse("Bu kodu kimse daha önce kullanmış"), {
      status: 400,
    });
  }

  // Prevent claiming if user has already claimed any code
  const already = await prisma.referral.findFirst({
    where: { inviteeId: authUser.id },
    select: { id: true },
  });
  if (already) {
    return NextResponse.json(
      errorResponse("Zaten bir referral kodu kullandın."),
      { status: 400 }
    );
  }

  // Claim
  await prisma.referral.update({
    where: { id: referral.id },
    data: {
      inviteeId: authUser.id,
      status: "pending_paid",
    },
  });

  log.info("referral.claimed", {
    inviterId: referral.inviterId,
    inviteeId: authUser.id,
    code,
  });

  return NextResponse.json(
    successResponse({
      claimed: true,
      note: "İlk ödemeli aboneliğinde, hem sen hem davet eden 10 kredi kazanır.",
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
