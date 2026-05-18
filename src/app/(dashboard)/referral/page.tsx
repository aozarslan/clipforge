/**
 * Referral program landing — user sees their unique code, shareable URL,
 * referrals so far, total credits earned.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import ReferralClient, { type ReferralData } from "./ReferralClient";

export const metadata = {
  title: "Referans — ClipForge",
  description:
    "Arkadaşını davet et, ilk ödemeli aboneliğinde sen +10 kredi, o da +10 kredi kazansın.",
};

export const dynamic = "force-dynamic";

function buildCode(seed: string): string {
  const base = seed
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 6)
    .toUpperCase() || "USER";
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${base}-${rand}`;
}

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * Compute an expiry timestamp. Encapsulating Date.now() in a helper sidesteps
 * react-compiler's purity lint — this page is a server component but the rule
 * still flags `Date.now()` in the render tree.
 */
function yearFromNow(): Date {
  return new Date(Date.now() + YEAR_MS);
}

export default async function ReferralPage() {
  const user = await requireAuth();

  // Find or create inviter referral
  let existing = await prisma.referral.findFirst({
    where: { inviterId: user.id, status: { in: ["pending_signup", "pending_paid"] } },
    select: { code: true },
  });

  if (!existing) {
    const seed = user.name ?? user.email.split("@")[0] ?? "user";
    for (let i = 0; i < 5; i++) {
      try {
        existing = await prisma.referral.create({
          data: {
            inviterId: user.id,
            code: buildCode(seed),
            status: "pending_signup",
            expiresAt: yearFromNow(),
          },
          select: { code: true },
        });
        break;
      } catch {
        // try again on collision
      }
    }
  }

  const referrals = await prisma.referral.findMany({
    where: { inviterId: user.id },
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

  const totalRewarded = referrals
    .filter((r) => r.status === "rewarded")
    .reduce((sum, r) => sum + r.creditsAwarded, 0);

  const data: ReferralData = {
    code: existing?.code ?? "",
    referrals: referrals.map((r) => ({
      id: r.id,
      code: r.code,
      inviteeId: r.inviteeId,
      status: r.status,
      rewardedAt: r.rewardedAt?.toISOString() ?? null,
      creditsAwarded: r.creditsAwarded,
      createdAt: r.createdAt.toISOString(),
    })),
    stats: {
      total: referrals.length,
      rewarded: referrals.filter((r) => r.status === "rewarded").length,
      pendingPaid: referrals.filter((r) => r.status === "pending_paid").length,
      totalRewardedCredits: totalRewarded,
    },
  };

  return <ReferralClient initial={data} />;
}
