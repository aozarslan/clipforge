/**
 * GET /api/cron/promote-prompts
 *
 * Nightly cron — runs the reinforcement cycle. Persists PromptDecision rows
 * for admin to review. Does NOT auto-modify prompt code; that's a manual
 * 1-click action in /diagnostics/prompts.
 *
 * Auth: header `x-cron-secret: $CRON_SECRET`.
 */

import { NextRequest, NextResponse } from "next/server";
import { runReinforcementCycle } from "@/lib/prompt-reinforcement";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const got = req.headers.get("x-cron-secret");

  if (!expected) {
    return NextResponse.json(
      errorResponse("CRON_SECRET not configured."),
      { status: 500 }
    );
  }
  if (got !== expected) {
    return NextResponse.json(errorResponse("Forbidden"), { status: 401 });
  }

  const started = Date.now();
  try {
    const { decisions, scanned } = await runReinforcementCycle();
    return NextResponse.json(
      successResponse({
        scanned,
        decisions: decisions.length,
        kinds: {
          promote: decisions.filter((d) => d.kind === "promote_to_stable").length,
          deprecateStale: decisions.filter((d) => d.kind === "deprecate_stale").length,
          deprecateLoser: decisions.filter((d) => d.kind === "deprecate_loser").length,
        },
        durationMs: Date.now() - started,
      })
    );
  } catch (err) {
    log.error("cron.promote_prompts_failed", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
