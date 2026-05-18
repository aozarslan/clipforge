/**
 * GET /api/admin/memetic?since=14d
 *
 * Memetic Engine v1 admin dashboard data — aggregates the signals that let us
 * answer:
 *   - Which hook pattern produces the most positive feedback?
 *   - Which prompt version wins on viral score and user retention?
 *   - Which titles/hooks are users actually picking over AI's suggestions?
 *
 * This is the foundation for the reinforcement loop: feedback flows here →
 * we publish winners back to `src/lib/prompts/*` as new versions.
 *
 * Returns: { hookPatterns, promptVersions, topHooks, topFeedbackSamples }
 *
 * Auth: admin email OR AGENCY plan.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

interface FeedbackMeta {
  clipId?: string;
  rating?: "positive" | "negative";
  target?: "hook" | "caption" | "viral_score" | "clip";
  reason?: string;
  aiViralScore?: number;
  clipTitle?: string;
}

interface HookPickMeta {
  pattern?: string;
  viralScore?: number;
  position?: number;
  promptVersion?: string;
}

interface PromptUsedMeta {
  promptKey?: string;
  version?: string;
  status?: string;
  canaryPct?: number;
}

function parseSince(raw: string | null): Date {
  const m = (raw ?? "14d").match(/^(\d+)([dhm])$/i);
  if (!m) return new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const multiplier = unit === "d" ? 86400 : unit === "h" ? 3600 : 60;
  return new Date(Date.now() - n * multiplier * 1000);
}

export async function GET(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true, plan: true },
  });

  if (
    !user ||
    (!ADMIN_EMAILS.has(user.email.toLowerCase()) && user.plan !== "AGENCY")
  ) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }

  const since = parseSince(req.nextUrl.searchParams.get("since"));

  try {
    // ---------------------------------------------------------------------
    // 1) Hook-pick distribution by pattern
    // ---------------------------------------------------------------------
    const hookPickRows = await prisma.usageLog.findMany({
      where: { action: "hook_variant_picked", createdAt: { gte: since } },
      select: { metadata: true, createdAt: true },
      take: 1000,
    });
    const patternCounts = new Map<string, { picks: number; avgScore: number; positions: number[] }>();
    for (const r of hookPickRows) {
      const m = (r.metadata as FeedbackMeta & HookPickMeta) ?? {};
      const pattern = m.pattern ?? "unknown";
      const entry =
        patternCounts.get(pattern) ?? { picks: 0, avgScore: 0, positions: [] };
      entry.picks += 1;
      if (typeof m.viralScore === "number") {
        entry.avgScore =
          (entry.avgScore * (entry.picks - 1) + m.viralScore) / entry.picks;
      }
      if (typeof m.position === "number") {
        entry.positions.push(m.position);
      }
      patternCounts.set(pattern, entry);
    }
    const hookPatterns = Array.from(patternCounts.entries())
      .map(([pattern, v]) => ({
        pattern,
        picks: v.picks,
        avgScore: Math.round(v.avgScore),
        avgPosition:
          v.positions.length > 0
            ? Number(
                (v.positions.reduce((a, b) => a + b, 0) / v.positions.length).toFixed(2)
              )
            : null,
      }))
      .sort((a, b) => b.picks - a.picks);

    // ---------------------------------------------------------------------
    // 2) Prompt version performance — uses + correlated viral score
    // ---------------------------------------------------------------------
    const promptRows = await prisma.usageLog.findMany({
      where: { action: "ai_prompt_used", createdAt: { gte: since } },
      select: { metadata: true },
      take: 5000,
    });
    const promptVersionCounts = new Map<
      string,
      { uses: number; key: string; canaryPct: number | null; status: string | null }
    >();
    for (const r of promptRows) {
      const m = (r.metadata as PromptUsedMeta) ?? {};
      const versionKey = `${m.promptKey ?? "?"}@${m.version ?? "?"}`;
      const entry = promptVersionCounts.get(versionKey) ?? {
        uses: 0,
        key: m.promptKey ?? "?",
        canaryPct: typeof m.canaryPct === "number" ? m.canaryPct : null,
        status: m.status ?? null,
      };
      entry.uses += 1;
      promptVersionCounts.set(versionKey, entry);
    }
    const promptVersions = Array.from(promptVersionCounts.entries())
      .map(([versionKey, v]) => ({
        key: v.key,
        version: versionKey.split("@")[1],
        uses: v.uses,
        status: v.status,
        canaryPct: v.canaryPct,
      }))
      .sort((a, b) => b.uses - a.uses);

    // ---------------------------------------------------------------------
    // 3) Clip-feedback distribution (target × rating matrix)
    // ---------------------------------------------------------------------
    const feedbackRows = await prisma.usageLog.findMany({
      where: { action: "clip_feedback", createdAt: { gte: since } },
      select: { metadata: true },
      take: 2000,
    });
    const feedbackMatrix: Record<string, { positive: number; negative: number }> = {};
    let totalFeedback = 0;
    let positiveCount = 0;
    for (const r of feedbackRows) {
      const m = (r.metadata as FeedbackMeta) ?? {};
      const target = m.target ?? "clip";
      const cell = feedbackMatrix[target] ?? { positive: 0, negative: 0 };
      if (m.rating === "positive") {
        cell.positive += 1;
        positiveCount += 1;
      } else if (m.rating === "negative") {
        cell.negative += 1;
      }
      totalFeedback += 1;
      feedbackMatrix[target] = cell;
    }
    const feedbackBreakdown = Object.entries(feedbackMatrix).map(
      ([target, counts]) => ({
        target,
        positive: counts.positive,
        negative: counts.negative,
        ratio:
          counts.positive + counts.negative > 0
            ? Number(
                (counts.positive / (counts.positive + counts.negative)).toFixed(2)
              )
            : 0,
      })
    );
    const overallSentiment =
      totalFeedback > 0 ? Number((positiveCount / totalFeedback).toFixed(2)) : null;

    // ---------------------------------------------------------------------
    // 4) Top published clips by viral score (lets admins inspect winners)
    // ---------------------------------------------------------------------
    const topClips = await prisma.clip.findMany({
      where: { status: "READY", viralScore: { not: null } },
      orderBy: [{ viralScore: "desc" }, { createdAt: "desc" }],
      take: 12,
      select: {
        id: true,
        title: true,
        viralScore: true,
        duration: true,
        hashtags: true,
        scheduledPlatform: true,
        publishedAt: true,
        project: { select: { id: true, title: true, outputLanguage: true } },
      },
    });

    return NextResponse.json(
      successResponse({
        since: since.toISOString(),
        hookPatterns,
        promptVersions,
        feedbackBreakdown,
        feedbackStats: {
          total: totalFeedback,
          positive: positiveCount,
          negative: totalFeedback - positiveCount,
          overallSentiment,
        },
        topClips: topClips.map((c) => ({
          id: c.id,
          title: c.title,
          viralScore: c.viralScore,
          duration: Math.round(c.duration),
          hashtags: c.hashtags.slice(0, 4),
          platform: c.scheduledPlatform,
          published: c.publishedAt !== null,
          project: c.project,
        })),
      })
    );
  } catch (err) {
    console.error("[admin/memetic] aggregation failed:", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
