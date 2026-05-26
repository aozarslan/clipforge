/**
 * Project Health Score — composite 0-100 metric per project.
 *
 * Inputs (all from clips of this project):
 *   • Volume         — clip count (10+ = max signal)
 *   • Quality        — avg viralScore across READY clips
 *   • Completion     — % of clips that reached READY (vs FAILED/PENDING)
 *   • Variety        — distinct hashtag count (avoid topic-only repetition)
 *   • Distribution   — % of clips that are scheduledFor a future date
 *
 * Weights chosen so a "perfect" project (10 clips, avg viral 80,
 * all READY, 10 hashtags, 80% scheduled) → ≈95.
 *
 * Returns score + breakdown so the UI can show "why".
 */

import { prisma } from "./prisma";

export interface HealthBreakdown {
  volume: number;
  quality: number;
  completion: number;
  variety: number;
  distribution: number;
}

export interface ProjectHealth {
  projectId: string;
  score: number;
  band: "excellent" | "good" | "needs_work" | "poor" | "empty";
  breakdown: HealthBreakdown;
  signals: string[];
}

const WEIGHTS = {
  volume: 0.15,
  quality: 0.35,
  completion: 0.2,
  variety: 0.15,
  distribution: 0.15,
};

function band(score: number): ProjectHealth["band"] {
  if (score === 0) return "empty";
  if (score >= 80) return "excellent";
  if (score >= 60) return "good";
  if (score >= 40) return "needs_work";
  return "poor";
}

export async function computeProjectHealth(
  projectId: string
): Promise<ProjectHealth> {
  const clips = await prisma.clip.findMany({
    where: { projectId },
    select: {
      status: true,
      viralScore: true,
      hashtags: true,
      scheduledFor: true,
    },
  });

  if (clips.length === 0) {
    return {
      projectId,
      score: 0,
      band: "empty",
      breakdown: { volume: 0, quality: 0, completion: 0, variety: 0, distribution: 0 },
      signals: ["Hiç klip yok"],
    };
  }

  const ready = clips.filter((c) => c.status === "READY");
  const readyWithScore = ready.filter((c) => c.viralScore != null);

  // Volume — 10 clip = 100, capped
  const volume = Math.min(100, (clips.length / 10) * 100);

  // Quality — avg viral, but only count READY+scored. If none scored, 0.
  const quality =
    readyWithScore.length > 0
      ? readyWithScore.reduce((s, c) => s + (c.viralScore ?? 0), 0) /
        readyWithScore.length
      : 0;

  // Completion — % of clips that are READY
  const completion = (ready.length / clips.length) * 100;

  // Variety — distinct hashtags across all clips, capped at 10
  const allTags = new Set<string>();
  for (const c of ready) {
    for (const t of c.hashtags) allTags.add(t.toLowerCase());
  }
  const variety = Math.min(100, (allTags.size / 10) * 100);

  // Distribution — % of clips scheduledFor future
  const now = new Date();
  const futureScheduled = clips.filter(
    (c) => c.scheduledFor && c.scheduledFor > now
  ).length;
  const distribution = ready.length > 0 ? (futureScheduled / ready.length) * 100 : 0;

  const score = Math.round(
    volume * WEIGHTS.volume +
      quality * WEIGHTS.quality +
      completion * WEIGHTS.completion +
      variety * WEIGHTS.variety +
      distribution * WEIGHTS.distribution
  );

  const signals: string[] = [];
  if (quality < 50) signals.push(`Düşük viral skor (${Math.round(quality)})`);
  if (completion < 80) signals.push(`${ready.length}/${clips.length} klip hazır`);
  if (variety < 30) signals.push(`Az hashtag çeşitliliği (${allTags.size})`);
  if (distribution < 20) signals.push("Planlama düşük — Calendar'a sürükle");
  if (clips.length < 3) signals.push("Daha çok klip üretebilirsin");
  if (signals.length === 0 && score >= 80) signals.push("Mükemmel sağlık 🚀");

  return {
    projectId,
    score: Math.max(0, Math.min(100, score)),
    band: band(score),
    breakdown: {
      volume: Math.round(volume),
      quality: Math.round(quality),
      completion: Math.round(completion),
      variety: Math.round(variety),
      distribution: Math.round(distribution),
    },
    signals,
  };
}

/**
 * Batch — compute health for N projects in parallel (each project does its
 * own DB query so this is N round-trips; fine for <50 projects per dashboard).
 */
export async function computeMultiProjectHealth(
  projectIds: string[]
): Promise<Map<string, ProjectHealth>> {
  if (projectIds.length === 0) return new Map();
  const results = await Promise.all(projectIds.map((id) => computeProjectHealth(id)));
  return new Map(results.map((r) => [r.projectId, r]));
}
