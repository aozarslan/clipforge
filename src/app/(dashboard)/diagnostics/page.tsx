import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import DiagnosticsClient from "./DiagnosticsClient";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

export const metadata = {
  title: "Tanılama — ClipForge Admin",
  description: "Servis sağlık paneli — Postgres, Redis, OpenAI, R2.",
};

// Always fresh, never cache.
export const dynamic = "force-dynamic";

export default async function DiagnosticsPage() {
  const user = await requireAuth();
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, plan: true },
  });

  // Gate: admin email OR AGENCY plan only
  const isAdmin =
    !!dbUser &&
    (ADMIN_EMAILS.has(dbUser.email.toLowerCase()) || dbUser.plan === "AGENCY");

  if (!isAdmin) {
    redirect("/dashboard");
  }

  return <DiagnosticsClient />;
}
