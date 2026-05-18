/**
 * Memetic Engine v0 — telemetry collection.
 *
 * Strateji: her clip ile yapılan kullanıcı aksiyonu (edit, regenerate, share,
 * delete, view) anonim sinyal olarak biriktirilir. 6-12 ay sonra bu data:
 *   - Hangi hook pattern'leri "keep" oranı yüksek
 *   - Hangi caption uzunluğu en çok regenerate edilir
 *   - Hangi viral skor aralığı paylaşım oranı yüksek
 *   - Hangi hashtag kombinasyonları kullanıcı tarafından silinir
 *
 * Bu sinyalleri kullanarak:
 *   - Viral selection algoritmasını fine-tune et
 *   - Pattern bazlı caption şablonları öner
 *   - Negatif örnek ile model eğitimi (rejected hooks)
 *
 * Network effect moat: ne kadar çok kullanıcı → ne kadar çok sinyal →
 * o kadar iyi AI → rakipler kopyalayamaz.
 *
 * Şu an için: prisma.usageLog tablosunu kullanıyoruz. İleride dedicated
 * `memeticSignal` tablosu açılabilir (daha temiz aggregation için).
 */

import { prisma } from "@/lib/prisma";

export type TelemetryEvent =
  // User-initiated content actions
  | "clip_viewed"
  | "clip_played"
  | "clip_downloaded"
  | "clip_shared_link"
  | "clip_shared_poster"
  | "clip_shared_x"
  | "clip_shared_whatsapp"
  | "clip_edited_manual"
  | "clip_regenerated"
  | "clip_deleted"
  | "clip_recut"
  | "clip_auto_emoji"
  | "clip_trend_hashtags"
  // Reinforcement loop
  | "clip_feedback"
  | "hook_variant_picked"
  // AI usage
  | "ai_chat_message"
  | "ai_insights_request"
  | "ai_serial_plan"
  | "ai_script_generated"
  | "ai_prompt_used"
  // Project-level
  | "project_renamed"
  | "project_bulk_download_zip"
  | "project_bulk_download_csv"
  // Public surfaces
  | "share_page_viewed"
  | "demo_generated"
  | "trends_viewed";

interface TrackOptions {
  userId?: string | null;
  clipId?: string;
  projectId?: string;
  /** Free-form structured data; stays in usageLog.metadata JSON */
  metadata?: Record<string, unknown>;
}

/**
 * Fire-and-forget telemetry — never blocks the request, never throws to caller.
 *
 * Usage:
 *   track("clip_shared_link", { userId, clipId, metadata: { source: "ClipCard" } });
 */
export async function track(
  event: TelemetryEvent,
  opts: TrackOptions = {}
): Promise<void> {
  // No userId is fine — anonymous tracking still useful for aggregate signals
  // (e.g. /demo page hits). Skip if NO user AND no clipId/projectId — too anonymous.
  if (!opts.userId && !opts.clipId && !opts.projectId) return;

  try {
    await prisma.usageLog.create({
      data: {
        userId: opts.userId ?? "anonymous",
        action: event,
        creditsUsed: 0,
        metadata: {
          ts: Date.now(),
          clipId: opts.clipId,
          projectId: opts.projectId,
          ...opts.metadata,
        } as object,
      },
    });
  } catch (err) {
    // Telemetry MUST NOT break the user flow. Log + swallow.
    console.warn(`[telemetry] track(${event}) failed:`, err);
  }
}

/**
 * Aggregate signals over a time window. Used by admin endpoint for insights.
 *
 * Returns event counts grouped by event type.
 */
export async function aggregateSignals(opts: {
  /** ISO date string — events on or after this time */
  since?: Date;
  /** Optional: filter by user */
  userId?: string;
}): Promise<Array<{ event: string; count: number }>> {
  const where = {
    ...(opts.since && { createdAt: { gte: opts.since } }),
    ...(opts.userId && { userId: opts.userId }),
  };

  const rows = await prisma.usageLog.groupBy({
    by: ["action"],
    where,
    _count: { _all: true },
    orderBy: { _count: { id: "desc" } },
  });

  return rows.map((r) => ({
    event: r.action,
    count: r._count._all,
  }));
}

/**
 * Per-clip engagement score derived from telemetry signals.
 *
 * Heuristic v0:
 *   + 5 per share (any channel)
 *   + 3 per download
 *   + 2 per poster download
 *   + 1 per chat edit (engagement signal)
 *   - 2 per regenerate (regenerate = user wasn't happy)
 *   - 5 per delete
 *
 * Daha sofistike scoring için ML modeli ileride.
 */
export async function getClipEngagement(clipId: string): Promise<{
  score: number;
  breakdown: Record<string, number>;
}> {
  const logs = await prisma.usageLog.findMany({
    where: {
      action: { in: [
        "clip_shared_link",
        "clip_shared_poster",
        "clip_shared_x",
        "clip_shared_whatsapp",
        "clip_downloaded",
        "clip_edited_manual",
        "clip_regenerated",
        "clip_deleted",
        "ai_chat_message",
      ] },
      metadata: { path: ["clipId"], equals: clipId },
    },
    select: { action: true },
  });

  const breakdown: Record<string, number> = {};
  let score = 0;

  for (const log of logs) {
    breakdown[log.action] = (breakdown[log.action] ?? 0) + 1;
    if (log.action.startsWith("clip_shared")) score += 5;
    else if (log.action === "clip_downloaded") score += 3;
    else if (log.action === "ai_chat_message") score += 1;
    else if (log.action === "clip_edited_manual") score += 1;
    else if (log.action === "clip_regenerated") score -= 2;
    else if (log.action === "clip_deleted") score -= 5;
  }

  return { score, breakdown };
}
