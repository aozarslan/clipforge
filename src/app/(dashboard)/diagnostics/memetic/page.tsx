/**
 * Memetic Engine v1 admin dashboard. Inspects the closed feedback loop:
 *   hook pattern picks → feedback ratings → prompt-version performance → top clips
 *
 * Goal: visualize the reinforcement signals that decide our next prompt revision.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import MemeticClient from "./MemeticClient";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

export const metadata = {
  title: "Memetic Engine — ClipForge Admin",
  description:
    "Hook pattern performansı, prompt versiyon istatistikleri ve feedback dağılımı.",
};

export const dynamic = "force-dynamic";

export default async function MemeticPage() {
  const user = await requireAuth();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, plan: true },
  });

  const isAdmin =
    !!dbUser &&
    (ADMIN_EMAILS.has(dbUser.email.toLowerCase()) || dbUser.plan === "AGENCY");

  if (!isAdmin) redirect("/dashboard");

  return <MemeticClient />;
}
