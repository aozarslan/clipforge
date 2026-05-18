/**
 * Analytics sync — fetches view/like/share counts from connected social
 * accounts and persists snapshots in ClipAnalytics.
 *
 * Currently:
 *   - TikTok: stub (returns synthetic data based on hours since publish).
 *     When TIKTOK_CLIENT_KEY is set + token-refresh wired, swap stub for
 *     real Display API call.
 *
 * Designed as a library so it's callable from:
 *   - /api/cron/analytics-sync (hourly trigger)
 *   - /api/clips/[id]/refresh-analytics (manual trigger)
 *   - test scripts (synthetic seed data)
 *
 * Returns the count of clips successfully synced.
 */

import { prisma } from "./prisma";
import { log } from "./logger";

interface PlatformStats {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  externalId?: string | null;
}

/**
 * Stub TikTok stats — until OAuth credentials and Display API access are
 * configured, we generate synthetic numbers proportional to hours since
 * publish. This lets the entire UI + storage pipeline be exercised in dev.
 *
 * Real implementation: GET /v2/research/video/query (or /v2/video/list with
 * client_credentials grant if business account) using SocialAccount.accessToken.
 */
async function fetchTikTokStats(
  clipId: string,
  publishedAt: Date,
  viralScore: number | null
): Promise<PlatformStats> {
  if (process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_FETCH_REAL === "true") {
    // TODO: real API path once credentials in place
    log.warn("analytics-sync.tiktok_real_not_implemented", { clipId });
  }

  // Synthetic stats: views ramp up faster for higher viral-score clips.
  const hoursSince = Math.max(1, (Date.now() - publishedAt.getTime()) / 3_600_000);
  const baseMultiplier = (viralScore ?? 50) / 50; // ~0.4× to ~2× depending on score
  const hashSeed = (clipId.charCodeAt(0) || 1) % 7; // deterministic per-clip jitter
  const views = Math.round(
    hoursSince * 120 * baseMultiplier * (1 + hashSeed / 10)
  );
  const likes = Math.round(views * 0.082);
  const comments = Math.round(views * 0.011);
  const shares = Math.round(views * 0.014);
  return { views, likes, comments, shares };
}

function computeEngagement(stats: PlatformStats): number {
  if (stats.views === 0) return 0;
  return Number(
    (((stats.likes + stats.comments + stats.shares) / stats.views) * 100).toFixed(2)
  );
}

/**
 * Sync analytics for every clip the user has published to TikTok (and other
 * platforms once wired up). Idempotent — writes a fresh snapshot row per
 * fetch, so charts can show growth curves.
 *
 * Scope:
 *   - `userId` provided → only that user's clips
 *   - undefined         → all users (cron)
 */
export async function syncAnalytics(opts?: {
  userId?: string;
  maxClips?: number;
}): Promise<{ synced: number; errors: number }> {
  const maxClips = opts?.maxClips ?? 500;

  // Find clips that have been published
  const clips = await prisma.clip.findMany({
    where: {
      publishedAt: { not: null },
      ...(opts?.userId
        ? { project: { userId: opts.userId } }
        : {}),
    },
    orderBy: { publishedAt: "desc" },
    take: maxClips,
    select: {
      id: true,
      publishedAt: true,
      scheduledPlatform: true,
      viralScore: true,
      project: { select: { userId: true } },
    },
  });

  let synced = 0;
  let errors = 0;

  for (const c of clips) {
    if (!c.publishedAt) continue;
    const platform = c.scheduledPlatform ?? "tiktok";

    try {
      let stats: PlatformStats;
      if (platform === "tiktok") {
        stats = await fetchTikTokStats(c.id, c.publishedAt, c.viralScore);
      } else {
        // Other platforms not yet wired; skip cleanly
        continue;
      }

      await prisma.clipAnalytics.create({
        data: {
          clipId: c.id,
          platform,
          externalId: stats.externalId ?? null,
          views: stats.views,
          likes: stats.likes,
          comments: stats.comments,
          shares: stats.shares,
          engagement: computeEngagement(stats),
        },
      });
      synced += 1;
    } catch (err) {
      errors += 1;
      log.error("analytics-sync.snapshot_failed", err, {
        clipId: c.id,
        platform,
      });
    }
  }

  log.info("analytics-sync.done", { synced, errors, scanned: clips.length });
  return { synced, errors };
}
