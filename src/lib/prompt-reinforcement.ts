/**
 * Reinforcement Engine v2 — closes the loop between prompt usage and
 * downstream user feedback so prompts auto-graduate from experimental
 * → stable, and stale stable prompts get retired.
 *
 * Pipeline (nightly cron):
 *   1. For each prompt key, collect last 30 days of `ai_prompt_used` logs
 *   2. For each (key, version): count uses + correlated `clip_feedback`
 *      ratings + the average viral score the clip ended up with
 *   3. Compute win-rate: positives / (positives + negatives)
 *   4. Decide:
 *       • status=experimental + uses ≥ 30 + winRate ≥ 0.65 + 5pp ahead of
 *         current stable → graduate to stable
 *       • status=stable + replaced by a new winner → mark deprecated
 *       • status=experimental + uses ≥ 30 + winRate < 0.35 → mark deprecated
 *
 * Output: structured decisions + a UsageLog entry so admins can audit.
 *
 * Note: Versions are defined in src/lib/prompts/*.ts files. The "decision"
 * here doesn't *modify* those files (that's a code change requiring review),
 * it persists the recommendation in `PromptDecision` and the admin promotes
 * via a 1-click UI button. This keeps the human-in-the-loop safe.
 */

import { prisma } from "./prisma";
import { listPrompts } from "./prompts";
import { log } from "./logger";

export interface VersionStats {
  promptKey: string;
  version: string;
  status: string;
  uses: number;
  positive: number;
  negative: number;
  winRate: number | null; // 0..1, null if insufficient data
  avgViralScore: number | null;
}

export type DecisionKind =
  | "promote_to_stable"
  | "deprecate_stale"
  | "deprecate_loser"
  | "no_change";

export interface Decision {
  promptKey: string;
  version: string;
  kind: DecisionKind;
  /** Why this decision was made — shown to admin in UI */
  reason: string;
  /** Snapshot of the stats that drove the decision */
  stats: VersionStats;
}

const MIN_USES = 30;
const PROMOTE_WIN_RATE = 0.65;
const DEPRECATE_WIN_RATE = 0.35;
const MIN_LEAD = 0.05; // 5 percentage points

interface PromptUsedMeta {
  promptKey?: string;
  version?: string;
  clipId?: string;
}

interface FeedbackMeta {
  clipId?: string;
  rating?: "positive" | "negative";
  aiViralScore?: number;
}

/**
 * Compute per-version stats for every prompt key. Reads UsageLog raw, joins
 * in memory (small dataset, ~10K rows per 30 days max).
 */
export async function computeAllStats(sinceDays = 30): Promise<VersionStats[]> {
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

  // Pull usage logs
  const [usedRows, feedbackRows] = await Promise.all([
    prisma.usageLog.findMany({
      where: { action: "ai_prompt_used", createdAt: { gte: since } },
      select: { metadata: true },
      take: 20000,
    }),
    prisma.usageLog.findMany({
      where: { action: "clip_feedback", createdAt: { gte: since } },
      select: { metadata: true },
      take: 10000,
    }),
  ]);

  // Build clipId → (key, version) map
  const clipToVersion = new Map<string, { key: string; version: string }>();
  const versionMap = new Map<string, VersionStats>();

  // Include registered prompts even if no logs yet (so admins see them in UI)
  for (const prompt of listPrompts()) {
    for (const v of prompt.versions) {
      const k = `${prompt.key}@${v.version}`;
      versionMap.set(k, {
        promptKey: prompt.key,
        version: v.version,
        status: v.status,
        uses: 0,
        positive: 0,
        negative: 0,
        winRate: null,
        avgViralScore: null,
      });
    }
  }

  for (const r of usedRows) {
    const m = (r.metadata as PromptUsedMeta) ?? {};
    if (!m.promptKey || !m.version) continue;
    const key = `${m.promptKey}@${m.version}`;
    const stats = versionMap.get(key);
    if (!stats) continue; // unregistered version
    stats.uses += 1;
    if (m.clipId) clipToVersion.set(m.clipId, { key: m.promptKey, version: m.version });
  }

  // Map feedback to version via clipId
  const viralAcc = new Map<string, { sum: number; n: number }>();
  for (const r of feedbackRows) {
    const m = (r.metadata as FeedbackMeta) ?? {};
    if (!m.clipId) continue;
    const v = clipToVersion.get(m.clipId);
    if (!v) continue;
    const key = `${v.key}@${v.version}`;
    const stats = versionMap.get(key);
    if (!stats) continue;
    if (m.rating === "positive") stats.positive += 1;
    else if (m.rating === "negative") stats.negative += 1;
    if (typeof m.aiViralScore === "number") {
      const acc = viralAcc.get(key) ?? { sum: 0, n: 0 };
      acc.sum += m.aiViralScore;
      acc.n += 1;
      viralAcc.set(key, acc);
    }
  }

  // Finalise win-rates + avg viral
  for (const [key, stats] of versionMap.entries()) {
    const total = stats.positive + stats.negative;
    stats.winRate = total > 0 ? stats.positive / total : null;
    const acc = viralAcc.get(key);
    stats.avgViralScore = acc && acc.n > 0 ? Math.round(acc.sum / acc.n) : null;
  }

  return Array.from(versionMap.values());
}

/**
 * Decide per (promptKey, version) what action the reinforcement engine
 * recommends. Decisions are conservative — they only fire when sample size
 * AND lead margin are both healthy.
 */
export function decide(stats: VersionStats[]): Decision[] {
  // Group by promptKey
  const byKey = new Map<string, VersionStats[]>();
  for (const s of stats) {
    const arr = byKey.get(s.promptKey) ?? [];
    arr.push(s);
    byKey.set(s.promptKey, arr);
  }

  const decisions: Decision[] = [];

  for (const [promptKey, versions] of byKey.entries()) {
    const stable = versions.find((v) => v.status === "stable");
    const experimentals = versions.filter((v) => v.status === "experimental");

    for (const exp of experimentals) {
      if (exp.uses < MIN_USES) {
        decisions.push({
          promptKey,
          version: exp.version,
          kind: "no_change",
          reason: `Yetersiz veri (${exp.uses}/${MIN_USES} kullanım)`,
          stats: exp,
        });
        continue;
      }
      if (exp.winRate == null) {
        decisions.push({
          promptKey,
          version: exp.version,
          kind: "no_change",
          reason: "Feedback yok, henüz değerlendirilemez",
          stats: exp,
        });
        continue;
      }
      // Loser path
      if (exp.winRate < DEPRECATE_WIN_RATE) {
        decisions.push({
          promptKey,
          version: exp.version,
          kind: "deprecate_loser",
          reason: `Win rate %${Math.round(exp.winRate * 100)} — %${Math.round(DEPRECATE_WIN_RATE * 100)} altında`,
          stats: exp,
        });
        continue;
      }
      // Winner path
      if (exp.winRate >= PROMOTE_WIN_RATE) {
        const lead = stable?.winRate != null ? exp.winRate - stable.winRate : 1;
        if (lead >= MIN_LEAD) {
          decisions.push({
            promptKey,
            version: exp.version,
            kind: "promote_to_stable",
            reason: stable
              ? `Win rate %${Math.round(exp.winRate * 100)}, stable v${stable.version}'dan %${Math.round(lead * 100)} ileride`
              : `Win rate %${Math.round(exp.winRate * 100)}, stable yok — graduate`,
            stats: exp,
          });
          if (stable) {
            decisions.push({
              promptKey,
              version: stable.version,
              kind: "deprecate_stale",
              reason: `v${exp.version} kazandı (%${Math.round(exp.winRate * 100)} vs %${Math.round(stable.winRate! * 100)})`,
              stats: stable,
            });
          }
          continue;
        }
      }
      // Default
      decisions.push({
        promptKey,
        version: exp.version,
        kind: "no_change",
        reason: `Yakın yarış (%${Math.round(exp.winRate * 100)}) — bekle`,
        stats: exp,
      });
    }
  }

  return decisions;
}

/**
 * Persist decisions for admin review. Each run replaces yesterday's pending
 * decisions for the same (key, version) pair via PromptDecision.upsert.
 */
export async function persistDecisions(decisions: Decision[]): Promise<void> {
  for (const d of decisions) {
    if (d.kind === "no_change") continue;
    await prisma.promptDecision.upsert({
      where: {
        promptKey_version_kind: {
          promptKey: d.promptKey,
          version: d.version,
          kind: d.kind,
        },
      },
      create: {
        promptKey: d.promptKey,
        version: d.version,
        kind: d.kind,
        reason: d.reason,
        stats: d.stats as unknown as object,
        appliedAt: null,
      },
      update: {
        reason: d.reason,
        stats: d.stats as unknown as object,
      },
    });
  }
  log.info("reinforcement.decisions_persisted", { count: decisions.length });
}

/**
 * Run the full reinforcement cycle. Called by /api/cron/promote-prompts.
 */
export async function runReinforcementCycle(): Promise<{
  decisions: Decision[];
  scanned: number;
}> {
  const stats = await computeAllStats(30);
  const decisions = decide(stats);
  await persistDecisions(decisions);
  return { decisions, scanned: stats.length };
}
