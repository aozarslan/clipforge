/**
 * /api/admin/prompts/decisions
 *
 * GET  — list pending PromptDecisions (sorted newest first)
 * POST — apply a decision: { decisionId } → marks appliedAt + appliedBy.
 *        This does NOT auto-modify prompt code — it's a "I've reviewed and
 *        accepted; I'll update the registry file in the next commit" stamp.
 *
 * Auth: admin email OR AGENCY.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

async function requireAdmin(): Promise<{ ok: true; userId: string } | { ok: false }> {
  const authUser = await getServerUser();
  if (!authUser) return { ok: false };
  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true, plan: true },
  });
  if (!dbUser) return { ok: false };
  const isAdmin =
    ADMIN_EMAILS.has(dbUser.email.toLowerCase()) || dbUser.plan === "AGENCY";
  return isAdmin ? { ok: true, userId: authUser.id } : { ok: false };
}

export async function GET(req: NextRequest) {
  const gate = await requireAdmin();
  if (!gate.ok) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }
  const onlyPending = req.nextUrl.searchParams.get("pending") === "1";
  const decisions = await prisma.promptDecision.findMany({
    where: onlyPending ? { appliedAt: null } : {},
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      promptKey: true,
      version: true,
      kind: true,
      reason: true,
      stats: true,
      appliedAt: true,
      appliedBy: true,
      createdAt: true,
    },
  });
  return NextResponse.json(successResponse({ decisions }));
}

const applySchema = z.object({
  decisionId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const gate = await requireAdmin();
  if (!gate.ok) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = applySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz body"), { status: 400 });
  }

  const updated = await prisma.promptDecision.update({
    where: { id: parsed.data.decisionId },
    data: { appliedAt: new Date(), appliedBy: gate.userId },
    select: { id: true, promptKey: true, version: true, kind: true },
  });
  log.info("admin.prompt_decision_applied", {
    adminId: gate.userId,
    decisionId: updated.id,
    kind: updated.kind,
  });
  return NextResponse.json(successResponse({ decision: updated }));
}
