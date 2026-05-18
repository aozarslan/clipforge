/**
 * GET /api/cron/analytics-sync
 *
 * Cron-triggered worker that pulls platform analytics for every published
 * clip. Designed to be called hourly by Vercel Cron, Render Cron, or any
 * external scheduler.
 *
 * Auth: requires header `x-cron-secret: $CRON_SECRET`. Without the secret
 * the endpoint 401s — we don't want a leak to let strangers DOS our DB.
 */

import { NextRequest, NextResponse } from "next/server";
import { syncAnalytics } from "@/lib/analytics-sync";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const expected = process.env.CRON_SECRET;
  const got = req.headers.get("x-cron-secret");

  if (!expected) {
    log.warn("cron.analytics_sync.no_secret_configured");
    return NextResponse.json(
      errorResponse(
        "CRON_SECRET not configured. Refusing to run sync without auth."
      ),
      { status: 500 }
    );
  }

  if (got !== expected) {
    return NextResponse.json(errorResponse("Forbidden"), { status: 401 });
  }

  const started = Date.now();
  try {
    const { synced, errors } = await syncAnalytics({ maxClips: 500 });
    return NextResponse.json(
      successResponse({
        synced,
        errors,
        durationMs: Date.now() - started,
      })
    );
  } catch (err) {
    log.error("cron.analytics_sync.failed", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
