/**
 * POST /api/telemetry/track
 *
 * Generic client-side telemetry sink — components fire events as users
 * interact (share, copy, download, etc). Lightweight, fire-and-forget.
 *
 * Body: { event: string, clipId?: string, projectId?: string, metadata?: object }
 *
 * Auth: optional. Logged-in users get their userId in the log; anonymous
 * users get "anonymous" — useful for /demo page hits where there's no auth.
 *
 * Rate limited per IP to prevent abuse (telemetry spam → DB bloat).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { rateLimit } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { track, type TelemetryEvent } from "@/lib/telemetry";

const VALID_EVENTS: TelemetryEvent[] = [
  "clip_viewed",
  "clip_played",
  "clip_downloaded",
  "clip_shared_link",
  "clip_shared_poster",
  "clip_shared_x",
  "clip_shared_whatsapp",
  "clip_edited_manual",
  "clip_regenerated",
  "clip_deleted",
  "clip_recut",
  "clip_auto_emoji",
  "clip_trend_hashtags",
  "ai_chat_message",
  "ai_insights_request",
  "ai_serial_plan",
  "project_renamed",
  "project_bulk_download_zip",
  "project_bulk_download_csv",
  "share_page_viewed",
  "demo_generated",
];

const bodySchema = z.object({
  event: z.enum(VALID_EVENTS as [string, ...string[]]),
  clipId: z.string().cuid().optional(),
  projectId: z.string().cuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(request: NextRequest) {
  // IP-based rate limit — 60 events per minute per IP
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "anonymous";
  const rl = await rateLimit(`telemetry:${ip}`, 60, 60);
  if (!rl.success) {
    // Silently swallow rate-limited events — telemetry is not critical
    return NextResponse.json(successResponse({ dropped: true }));
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  const authUser = await getServerUser().catch(() => null);

  // Fire and forget — never await on telemetry to keep response fast
  void track(body.event as TelemetryEvent, {
    userId: authUser?.id,
    clipId: body.clipId,
    projectId: body.projectId,
    metadata: body.metadata,
  });

  return NextResponse.json(successResponse({ ok: true }));
}
