/**
 * Tool definitions for the AI Chat with Your Content feature.
 *
 * GPT-4 calls these tools to query the user's data and answer questions like:
 *   "What's my best-performing hook pattern this month?"
 *   "Which prompt version produced my top 3 clips?"
 *   "Show me the calendar slots I haven't filled."
 *
 * Each tool is sandboxed to the user's data only (userId guard).
 */

import { prisma } from "./prisma";

export interface ToolContext {
  userId: string;
}

export const CHAT_TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "get_my_recent_clips",
      description:
        "Kullanıcının son üretilen kliplerini liste olarak döndürür. Viral skor, hook, hashtag, tarih bilgisi gelir.",
      parameters: {
        type: "object",
        properties: {
          limit: {
            type: "number",
            description: "Kaç klip dönmeli (1-50). Varsayılan 10.",
            minimum: 1,
            maximum: 50,
          },
          minViralScore: {
            type: "number",
            description:
              "Sadece bu skorun üstündeki klipleri dön. Yoksa hepsi.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_top_hook_patterns",
      description:
        "Kullanıcının kliplerinden en çok tercih edilen hook pattern'i ve skor ortalamasını döndürür. Memetic Engine sinyali.",
      parameters: {
        type: "object",
        properties: {
          sinceDays: {
            type: "number",
            description: "Bugünden geriye gün sayısı. Varsayılan 30.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_my_analytics_summary",
      description:
        "Yayınlanmış kliplerin toplam view/like/share toplamı + en iyi performans gösteren klip.",
      parameters: {
        type: "object",
        properties: {
          platform: {
            type: "string",
            enum: ["tiktok", "shorts", "reels", "x", "instagram", "any"],
            description: "Hangi platforma odaklan. 'any' = hepsi.",
          },
        },
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_unfilled_calendar_slots",
      description:
        "Önümüzdeki 14 gün içinde planlanmamış prime-time günleri döndürür (Çar/Per/Paz).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_feedback_breakdown",
      description:
        "Kullanıcının clip-feedback dağılımı. Pozitif/negatif sayım, en eleştirilen target (hook/caption/score).",
      parameters: { type: "object", properties: {} },
    },
  },
];

// ---------------------------------------------------------------------------
// Tool dispatcher
// ---------------------------------------------------------------------------

interface AnalyticsRow {
  views: number;
  likes: number;
  shares: number;
  comments: number;
  engagement: number;
}

interface FeedbackMeta {
  rating?: "positive" | "negative";
  target?: string;
}

interface HookPickMeta {
  pattern?: string;
  viralScore?: number;
}

export async function dispatchTool(
  name: string,
  args: unknown,
  ctx: ToolContext
): Promise<unknown> {
  const userId = ctx.userId;
  const a = (args ?? {}) as Record<string, unknown>;

  switch (name) {
    case "get_my_recent_clips": {
      const limit = Math.min(50, Math.max(1, Number(a.limit ?? 10)));
      const minViralScore = typeof a.minViralScore === "number" ? a.minViralScore : null;
      const clips = await prisma.clip.findMany({
        where: {
          project: { userId },
          status: "READY",
          ...(minViralScore != null && {
            viralScore: { gte: minViralScore },
          }),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: {
          id: true,
          title: true,
          viralScore: true,
          hashtags: true,
          duration: true,
          createdAt: true,
          scheduledFor: true,
          publishedAt: true,
        },
      });
      return clips.map((c) => ({
        id: c.id,
        title: c.title,
        viralScore: c.viralScore,
        hashtags: c.hashtags,
        durationSec: Math.round(c.duration),
        createdAt: c.createdAt.toISOString().slice(0, 10),
        scheduled: c.scheduledFor != null,
        published: c.publishedAt != null,
      }));
    }

    case "get_top_hook_patterns": {
      const sinceDays = Number(a.sinceDays ?? 30);
      const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);
      const picks = await prisma.usageLog.findMany({
        where: {
          userId,
          action: "hook_variant_picked",
          createdAt: { gte: since },
        },
        select: { metadata: true },
        take: 500,
      });
      const map = new Map<string, { count: number; scoreSum: number }>();
      for (const p of picks) {
        const m = (p.metadata as HookPickMeta) ?? {};
        const pattern = m.pattern ?? "unknown";
        const e = map.get(pattern) ?? { count: 0, scoreSum: 0 };
        e.count += 1;
        e.scoreSum += typeof m.viralScore === "number" ? m.viralScore : 0;
        map.set(pattern, e);
      }
      return Array.from(map.entries())
        .map(([pattern, v]) => ({
          pattern,
          picks: v.count,
          avgScore: v.count > 0 ? Math.round(v.scoreSum / v.count) : 0,
        }))
        .sort((a, b) => b.picks - a.picks);
    }

    case "get_my_analytics_summary": {
      const platform = (a.platform as string) ?? "any";
      const clips = await prisma.clip.findMany({
        where: {
          project: { userId },
          publishedAt: { not: null },
        },
        select: {
          id: true,
          title: true,
          viralScore: true,
          analytics: {
            orderBy: { fetchedAt: "desc" },
            take: 1,
            where: platform === "any" ? {} : { platform },
            select: {
              views: true,
              likes: true,
              shares: true,
              comments: true,
              engagement: true,
              platform: true,
            },
          },
        },
        take: 200,
      });

      let totalViews = 0;
      let totalLikes = 0;
      let totalShares = 0;
      let totalComments = 0;
      let topClipTitle = "";
      let topClipViews = 0;

      for (const c of clips) {
        const latest = c.analytics[0] as AnalyticsRow | undefined;
        if (!latest) continue;
        totalViews += latest.views;
        totalLikes += latest.likes;
        totalShares += latest.shares;
        totalComments += latest.comments;
        if (latest.views > topClipViews) {
          topClipViews = latest.views;
          topClipTitle = c.title ?? "Başlıksız";
        }
      }

      return {
        platform,
        clipsWithData: clips.filter((c) => c.analytics.length > 0).length,
        totals: {
          views: totalViews,
          likes: totalLikes,
          shares: totalShares,
          comments: totalComments,
        },
        topClip: topClipTitle
          ? { title: topClipTitle, views: topClipViews }
          : null,
      };
    }

    case "get_unfilled_calendar_slots": {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000);

      const scheduled = await prisma.clip.findMany({
        where: {
          project: { userId },
          scheduledFor: { gte: start, lte: end },
        },
        select: { scheduledFor: true },
      });
      const filledDates = new Set(
        scheduled.map((c) =>
          c.scheduledFor ? c.scheduledFor.toISOString().slice(0, 10) : null
        )
      );

      const slots: Array<{
        date: string;
        dayOfWeek: string;
        isPrimeTime: boolean;
        filled: boolean;
      }> = [];
      const days = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];
      for (let i = 0; i < 14; i++) {
        const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
        const iso = d.toISOString().slice(0, 10);
        const dow = d.getDay();
        slots.push({
          date: iso,
          dayOfWeek: days[dow],
          isPrimeTime: dow === 0 || dow === 3 || dow === 4,
          filled: filledDates.has(iso),
        });
      }
      return slots.filter((s) => s.isPrimeTime && !s.filled);
    }

    case "get_feedback_breakdown": {
      const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const rows = await prisma.usageLog.findMany({
        where: { userId, action: "clip_feedback", createdAt: { gte: since } },
        select: { metadata: true },
        take: 1000,
      });
      const matrix: Record<string, { pos: number; neg: number }> = {};
      let totalPos = 0;
      let totalNeg = 0;
      for (const r of rows) {
        const m = (r.metadata as FeedbackMeta) ?? {};
        const target = m.target ?? "clip";
        const cell = matrix[target] ?? { pos: 0, neg: 0 };
        if (m.rating === "positive") {
          cell.pos += 1;
          totalPos += 1;
        } else if (m.rating === "negative") {
          cell.neg += 1;
          totalNeg += 1;
        }
        matrix[target] = cell;
      }
      return {
        total: totalPos + totalNeg,
        positive: totalPos,
        negative: totalNeg,
        breakdown: Object.entries(matrix).map(([target, counts]) => ({
          target,
          positive: counts.pos,
          negative: counts.neg,
          ratio:
            counts.pos + counts.neg > 0
              ? Number((counts.pos / (counts.pos + counts.neg)).toFixed(2))
              : 0,
        })),
      };
    }

    default:
      return { error: `Bilinmeyen tool: ${name}` };
  }
}
