/**
 * Client-side telemetry helper.
 *
 * Fires POST /api/telemetry/track for user actions worth measuring.
 *
 * Best practices:
 *   - NEVER await the result in user-facing flow (use `void trackClient(...)`)
 *   - NEVER throw — silently swallow errors so telemetry failures can't break UI
 *   - Use `navigator.sendBeacon` when available (survives page navigation)
 */

export type ClientTelemetryEvent =
  | "clip_viewed"
  | "clip_played"
  | "clip_downloaded"
  | "clip_shared_link"
  | "clip_shared_poster"
  | "clip_shared_x"
  | "clip_shared_whatsapp"
  | "share_page_viewed"
  | "demo_generated"
  | "project_bulk_download_zip"
  | "project_bulk_download_csv"
  | "hook_variant_picked"
  | "clip_feedback";

interface TrackPayload {
  event: ClientTelemetryEvent;
  clipId?: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
}

export function trackClient(payload: TrackPayload): void {
  if (typeof window === "undefined") return;

  try {
    const body = JSON.stringify(payload);
    const url = "/api/telemetry/track";

    // sendBeacon is fire-and-forget and survives navigation — perfect for telemetry.
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(url, blob);
      return;
    }

    // Fallback: standard fetch, but don't block
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // Silent — telemetry failures must not surface to user
    });
  } catch {
    // Silent
  }
}
