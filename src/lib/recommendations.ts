/**
 * Smart Recommendations Engine — produces a ranked list of "next best actions"
 * for a single user, based on their own data.
 *
 * Sources combined:
 *   - Hook pattern history (UsageLog.hook_variant_picked) — find user's
 *     strongest pattern, flag if recent clips drifted from it
 *   - Schedule gaps (Clip.scheduledFor distribution) — unfilled prime-time slots
 *   - Feedback breakdown — targets with low ratio = areas to improve
 *   - Viral score trend — 14-day delta vs prior 14-day
 *   - Analytics outcomes — clips with views < expected given viralScore
 *   - Prompt usage — never used Director / Caption Studio etc → onboarding hint
 *
 * Each recommendation has:
 *   - priority (0-100, higher = surface first)
 *   - category (growth | quality | usage | activation)
 *   - actionUrl (the page that fulfils it)
 *
 * Output: top 8, ranked. Cacheable per-user for ~10min (we don't cache here;
 * the API route can wrap with revalidate).
 */

import { prisma } from "./prisma";

export type RecCategory = "growth" | "quality" | "usage" | "activation";

export interface Recommendation {
  id: string;
  title: string;
  body: string;
  priority: number;
  category: RecCategory;
  actionLabel: string;
  actionUrl: string;
  icon: string;
}

interface FeedbackMeta {
  rating?: "positive" | "negative";
  target?: string;
}

interface HookPickMeta {
  pattern?: string;
  viralScore?: number;
}

// ---------------------------------------------------------------------------
// Individual recommendation generators
// ---------------------------------------------------------------------------

async function recHookPattern(userId: string): Promise<Recommendation[]> {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  const picks = await prisma.usageLog.findMany({
    where: { userId, action: "hook_variant_picked", createdAt: { gte: since } },
    select: { metadata: true },
    take: 300,
  });
  if (picks.length < 8) return [];

  const counts: Record<string, { picks: number; scoreSum: number }> = {};
  for (const p of picks) {
    const m = (p.metadata as HookPickMeta) ?? {};
    const pattern = m.pattern ?? "unknown";
    const c = counts[pattern] ?? { picks: 0, scoreSum: 0 };
    c.picks += 1;
    c.scoreSum += typeof m.viralScore === "number" ? m.viralScore : 0;
    counts[pattern] = c;
  }
  const ranked = Object.entries(counts)
    .map(([pattern, v]) => ({
      pattern,
      picks: v.picks,
      avg: v.picks > 0 ? v.scoreSum / v.picks : 0,
    }))
    .sort((a, b) => b.avg - a.avg);

  const top = ranked[0];
  if (!top || top.picks < 3) return [];

  return [
    {
      id: "hook-pattern-leverage",
      title: `Senin kazanan kalıbın: "${top.pattern}"`,
      body: `Son 60 günde ${top.picks} kez seçtin, ortalama viral skor ${Math.round(top.avg)}. Yeni klipte buna ağırlık ver.`,
      priority: 75,
      category: "quality",
      actionLabel: "Hook A/B Lab aç",
      actionUrl: "/projects",
      icon: "🎯",
    },
  ];
}

async function recScheduleGaps(userId: string): Promise<Recommendation[]> {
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
  const filled = new Set(
    scheduled
      .map((c) => c.scheduledFor?.toISOString().slice(0, 10))
      .filter(Boolean) as string[]
  );

  // Prime days = Sun(0) Wed(3) Thu(4)
  let unfilled = 0;
  for (let i = 0; i < 14; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    const dow = d.getDay();
    if ([0, 3, 4].includes(dow) && !filled.has(d.toISOString().slice(0, 10))) {
      unfilled++;
    }
  }
  if (unfilled < 2) return [];

  return [
    {
      id: "schedule-prime-gaps",
      title: `${unfilled} prime-time slotu boş`,
      body: `Önümüzdeki 14 gün içindeki Çar/Per/Paz akşam slotlarının ${unfilled}'i planlanmamış. Calendar'dan sürükle bırak.`,
      priority: 70,
      category: "growth",
      actionLabel: "Calendar aç",
      actionUrl: "/calendar",
      icon: "📅",
    },
  ];
}

async function recFeedbackWeakness(userId: string): Promise<Recommendation[]> {
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const rows = await prisma.usageLog.findMany({
    where: { userId, action: "clip_feedback", createdAt: { gte: since } },
    select: { metadata: true },
    take: 500,
  });
  if (rows.length < 8) return [];
  const matrix: Record<string, { pos: number; neg: number }> = {};
  for (const r of rows) {
    const m = (r.metadata as FeedbackMeta) ?? {};
    const t = m.target ?? "clip";
    const cell = matrix[t] ?? { pos: 0, neg: 0 };
    if (m.rating === "positive") cell.pos += 1;
    else if (m.rating === "negative") cell.neg += 1;
    matrix[t] = cell;
  }
  const lowest = Object.entries(matrix)
    .map(([t, v]) => ({
      t,
      total: v.pos + v.neg,
      ratio: v.pos + v.neg > 0 ? v.pos / (v.pos + v.neg) : 1,
    }))
    .filter((x) => x.total >= 5)
    .sort((a, b) => a.ratio - b.ratio)[0];
  if (!lowest || lowest.ratio > 0.5) return [];
  const label =
    lowest.t === "hook"
      ? "hook'lar"
      : lowest.t === "caption"
      ? "caption'lar"
      : lowest.t === "viral_score"
      ? "viral skor"
      : "klipler";
  return [
    {
      id: `feedback-weakness-${lowest.t}`,
      title: `${label} için en düşük puanı veriyorsun`,
      body: `Son 90 günde ${label} hedefli geri bildirimlerin %${Math.round(lowest.ratio * 100)}'i olumlu. Memetic dashboard'da pattern incelemeyi dene.`,
      priority: 60,
      category: "quality",
      actionLabel: "Memetic incele",
      actionUrl: "/diagnostics/memetic",
      icon: "💬",
    },
  ];
}

async function recViralTrend(userId: string): Promise<Recommendation[]> {
  const now = new Date();
  const mid = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
  const start = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);

  const [recent, prior] = await Promise.all([
    prisma.clip.aggregate({
      where: { project: { userId }, viralScore: { not: null }, createdAt: { gte: mid } },
      _avg: { viralScore: true },
      _count: { _all: true },
    }),
    prisma.clip.aggregate({
      where: {
        project: { userId },
        viralScore: { not: null },
        createdAt: { gte: start, lt: mid },
      },
      _avg: { viralScore: true },
      _count: { _all: true },
    }),
  ]);

  const recentAvg = recent._avg.viralScore ?? null;
  const priorAvg = prior._avg.viralScore ?? null;
  if (recentAvg == null || priorAvg == null) return [];
  if (recent._count._all < 3 || prior._count._all < 3) return [];

  const delta = recentAvg - priorAvg;
  if (delta < -5) {
    return [
      {
        id: "viral-trend-down",
        title: `Viral skor düşüyor: ${Math.round(priorAvg)} → ${Math.round(recentAvg)}`,
        body: `Son 14 günün ortalaması önceki 14'e göre ${Math.round(Math.abs(delta))} puan daha düşük. AI Asistan'a "neden" diye sor.`,
        priority: 85,
        category: "quality",
        actionLabel: "AI Asistan'a sor",
        actionUrl: "/assistant",
        icon: "📉",
      },
    ];
  }
  if (delta > 5) {
    return [
      {
        id: "viral-trend-up",
        title: `Viral skor yükseliyor: ${Math.round(priorAvg)} → ${Math.round(recentAvg)}`,
        body: `+${Math.round(delta)} puan! Bu dönemde ne yaptığını analiz et — Memetic dashboard kalıpları gösteriyor.`,
        priority: 50,
        category: "growth",
        actionLabel: "Pattern'i bul",
        actionUrl: "/diagnostics/memetic",
        icon: "📈",
      },
    ];
  }
  return [];
}

async function recFeatureActivation(
  userId: string
): Promise<Recommendation[]> {
  // Has the user tried these key features?
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const logs = await prisma.usageLog.findMany({
    where: {
      userId,
      action: {
        in: [
          "ai_director",
          "caption_generated",
          "hook_variant_picked",
          "voiceover",
          "render_aspect_requested",
        ],
      },
      createdAt: { gte: since },
    },
    select: { action: true },
    distinct: ["action"],
  });
  const tried = new Set(logs.map((l) => l.action));

  const recs: Recommendation[] = [];
  if (!tried.has("ai_director")) {
    recs.push({
      id: "activation-director",
      title: "AI Director Mode'u hiç denemedin",
      body: "Konu yaz, AI sana baştan sona shoot-ready video planı versin. 1 kredi.",
      priority: 55,
      category: "activation",
      actionLabel: "Director'ı aç",
      actionUrl: "/director",
      icon: "🎬",
    });
  }
  if (!tried.has("hook_variant_picked")) {
    recs.push({
      id: "activation-hook-lab",
      title: "Hook A/B Lab kullanmadın",
      body: "Klibin için 5 farklı hook varyantı üret, en iyisini seç. AI feedback öğreniyor.",
      priority: 50,
      category: "activation",
      actionLabel: "Hook Lab nedir?",
      actionUrl: "/help",
      icon: "🧪",
    });
  }
  if (!tried.has("voiceover")) {
    recs.push({
      id: "activation-voiceover",
      title: "Voice-over hiç üretmedin",
      body: "Script'ini AI ses ile dinle — ritim hatası ya da kelime kurban olan kısımları yakala.",
      priority: 35,
      category: "activation",
      actionLabel: "Director'da dene",
      actionUrl: "/director",
      icon: "🔊",
    });
  }
  return recs;
}

async function recNoProjectYet(userId: string): Promise<Recommendation[]> {
  const count = await prisma.project.count({ where: { userId } });
  if (count > 0) return [];
  return [
    {
      id: "first-project",
      title: "İlk projeni oluştur",
      body: "YouTube linki yapıştır veya video yükle — AI 3 dakikada viral klipler üretir.",
      priority: 100,
      category: "activation",
      actionLabel: "Yeni proje",
      actionUrl: "/new",
      icon: "🚀",
    },
  ];
}

async function recReferralUntapped(userId: string): Promise<Recommendation[]> {
  const r = await prisma.referral.findFirst({
    where: { inviterId: userId },
    select: { id: true, status: true },
  });
  if (!r) return [];
  // If they have a code but no successful referral yet, nudge them
  const successful = await prisma.referral.count({
    where: { inviterId: userId, status: "rewarded" },
  });
  if (successful > 0) return [];
  return [
    {
      id: "referral-share",
      title: "Referans kodunu hâlâ paylaşmadın",
      body: "Davet ettiğin kişi ödeme yapınca sen +10 kredi kazanırsın. Linkini Twitter/X'te paylaş.",
      priority: 30,
      category: "growth",
      actionLabel: "Kodu kopyala",
      actionUrl: "/referral",
      icon: "🎁",
    },
  ];
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function recommendationsFor(userId: string): Promise<Recommendation[]> {
  // Some generators short-circuit when user is brand new
  const noProj = await recNoProjectYet(userId);
  if (noProj.length > 0) return noProj;

  const [hooks, schedule, feedback, trend, activation, referral] = await Promise.all([
    recHookPattern(userId),
    recScheduleGaps(userId),
    recFeedbackWeakness(userId),
    recViralTrend(userId),
    recFeatureActivation(userId),
    recReferralUntapped(userId),
  ]);

  const all = [...hooks, ...schedule, ...feedback, ...trend, ...activation, ...referral];
  return all.sort((a, b) => b.priority - a.priority).slice(0, 8);
}
