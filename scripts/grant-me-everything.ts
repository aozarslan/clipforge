/**
 * One-off dev script — upgrades a user to AGENCY plan with effectively
 * unlimited credits. Use during local testing only.
 *
 * Run:
 *   npx tsx scripts/grant-me-everything.ts
 *   npx tsx scripts/grant-me-everything.ts other-user@example.com
 */

import "dotenv/config";
import { prisma } from "../src/lib/prisma";

const DEFAULT_EMAIL = "aliozarslanse@gmail.com";

async function main() {
  const email = process.argv[2] ?? DEFAULT_EMAIL;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing) {
    console.error(`[grant] No user found with email: ${email}`);
    process.exit(1);
  }

  const updated = await prisma.user.update({
    where: { email },
    data: {
      plan: "AGENCY",
      creditsUsed: 0,
      creditsLimit: 99999,
    },
  });

  console.log("[grant] Upgraded user:");
  console.log({
    email: updated.email,
    name: updated.name,
    plan: updated.plan,
    creditsUsed: updated.creditsUsed,
    creditsLimit: updated.creditsLimit,
  });
  console.log("\n✓ You now have AGENCY plan + 99,999 credits.");
  console.log("  - 15 clips per video (vs FREE: 3)");
  console.log("  - No watermark");
  console.log("  - Refresh dashboard to see new limits.");
}

main()
  .catch((err) => {
    console.error("[grant] Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
