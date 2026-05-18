/**
 * Performance prediction calibration.
 *
 * AI gives a viralScore 0-100 at clip generation. After the clip's been
 * published and analytics flow back via ClipAnalytics, we can compute the
 * actual outcome quartile (relative to the user's catalogue) and compare it
 * to the predicted score.
 *
 * Output: a `calibratedScore` that bends the AI prediction toward observed
 * reality. Used by the UI to show "AI says 78 → calibrated 71 (overestimate)".
 *
 * Algorithm:
 *   1. For each user, find the median view count of their published clips.
 *   2. For each clip, compute outcome percentile within user's set.
 *   3. Calibrated score = 0.6 * AI score + 0.4 * outcome percentile.
 *      → Heavy weight on outcome when we have data; falls back gracefully
 *        when the user only has 1-2 clips published (outcome unreliable).
 *
 * This is intentionally simple — a proper Bayesian update or isotonic
 * regression would be better but needs more data than typical free users
 * generate. Keep it readable; iterate when you have >1000 publishers.
 */

import { prisma } from "./prisma";
import { log } from "./logger";

export interface CalibrationResult {
  clipId: string;
  aiScore: number;
  outcomePercentile: number | null;
  calibratedScore: number;
  samplesUsed: number;
}

/** Returns calibrated scores for every published clip a user owns. */
export async function calibrateUserScores(
  userId: string
): Promise<CalibrationResult[]> {
  // Pull this user's clips that have been published + have at least one analytics snapshot
  const clips = await prisma.clip.findMany({
    where: {
      project: { userId },
      publishedAt: { not: null },
      viralScore: { not: null },
    },
    select: {
      id: true,
      viralScore: true,
      analytics: {
        orderBy: { fetchedAt: "desc" },
        take: 1,
        select: { views: true, engagement: true },
      },
    },
  });

  if (clips.length === 0) return [];

  // Build a view-count array to compute percentiles
  const viewsArr: number[] = clips
    .map((c) => c.analytics[0]?.views ?? 0)
    .filter((v) => v > 0)
    .sort((a, b) => a - b);

  function percentileOf(views: number): number | null {
    if (viewsArr.length < 2) return null; // not enough data
    let idx = viewsArr.findIndex((v) => v >= views);
    if (idx < 0) idx = viewsArr.length - 1;
    return Math.round((idx / (viewsArr.length - 1)) * 100);
  }

  const results: CalibrationResult[] = clips.map((c) => {
    const ai = c.viralScore ?? 50;
    const views = c.analytics[0]?.views ?? 0;
    const percentile = views > 0 ? percentileOf(views) : null;
    const calibrated =
      percentile == null
        ? ai
        : Math.round(0.6 * ai + 0.4 * percentile);
    return {
      clipId: c.id,
      aiScore: ai,
      outcomePercentile: percentile,
      calibratedScore: calibrated,
      samplesUsed: viewsArr.length,
    };
  });

  log.info("calibration.computed", {
    userId,
    clips: results.length,
    samples: viewsArr.length,
  });

  return results;
}

/**
 * Returns a calibration adjustment for a SINGLE clip — used by the UI when
 * showing a clip's viral chip. Falls back to AI score if no data.
 */
export async function calibrateClip(clipId: string): Promise<CalibrationResult | null> {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      viralScore: true,
      project: { select: { userId: true } },
    },
  });
  if (!clip || clip.viralScore == null) return null;

  const all = await calibrateUserScores(clip.project.userId);
  return all.find((r) => r.clipId === clipId) ?? null;
}
