/**
 * Diagnostics → Jobs — live BullMQ queue observability for admins.
 */

import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import JobsClient from "./JobsClient";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

export const metadata = {
  title: "Job Observability — ClipForge Admin",
  description: "BullMQ queue depths + failed job retry.",
};

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const user = await requireAuth();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, plan: true },
  });
  const isAdmin =
    !!dbUser &&
    (ADMIN_EMAILS.has(dbUser.email.toLowerCase()) || dbUser.plan === "AGENCY");
  if (!isAdmin) redirect("/dashboard");
  return <JobsClient />;
}
