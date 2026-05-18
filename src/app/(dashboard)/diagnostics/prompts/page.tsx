/**
 * Prompt Performance dashboard — head-to-head version comparison.
 * Admin-only.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import PromptPerformanceClient from "./PromptPerformanceClient";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

export const metadata = {
  title: "Prompt Performance — ClipForge Admin",
  description: "AI prompt versiyonlarının head-to-head karşılaştırması.",
};

export const dynamic = "force-dynamic";

export default async function PromptPerformancePage() {
  const user = await requireAuth();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, plan: true },
  });

  const isAdmin =
    !!dbUser &&
    (ADMIN_EMAILS.has(dbUser.email.toLowerCase()) || dbUser.plan === "AGENCY");

  if (!isAdmin) redirect("/dashboard");

  return <PromptPerformanceClient />;
}
