/**
 * Engagement Predictor v2 — extends score-calibration with feature signals.
 *
 * v1 (`calibrateClip`) only blends AI's viral score with the user's outcome
 * percentile. v2 enriches that with structural signals that correlate with
 * actual TikTok / Reels performance:
 *
 *   • Hook strength (length, question, number, personal pronoun bonuses)
 *   • Caption length (60-110 char sweet spot for TR market)
 *   • Hashtag coverage (3-7 = optimal, more dilutes)
 *   • Duration band (12-23s = TikTok algorithmic sweet spot)
 *   • Time-of-day match (Wed/Thu/Sun prime, 19:00-22:00 prime)
 *   • Pattern history (does this user perform better with curiosity_gap?)
 *
 * Each signal contributes a -10 to +10 nudge to the final score. The blend:
 *   final = clamp(0.45·AI + 0.35·outcomePercentile + 0.20·signalBonus, 0..100)
 *
 * Returns a structured breakdown so the UI can show "why" the score moved.
 */

import { prisma } from "./prisma";
import { calibrateClip } from "./score-calibration";
import { log } from "./logger";

interface ClipSnapshot {
  id: string;
  title: string | null;
  hook: unknown;
  caption: unknown;
  hashtags: string[];
  duration: number;
  viralScore: number | null;
  scheduledFor: Date | null;
  scheduledPlatform: string | null;
  project: { userId: string };
}

interface Signal {
  label: string;
  weight: number; // -10..+10
  reason: string;
}

export interface PredictionV2 {
  clipId: string;
  aiScore: number;
  outcomeScore: number | null;
  signalBonus: number;
  finalScore: number;
  confidence: "low" | "medium" | "high";
  signals: Signal[];
  recommendations: string[];
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

const TR_PERSONAL = /\b(ben|biz|sen|siz|sana|seni|bizim|benim)\b/i;
const POWER_WORDS = /\b(asla|hiç|sırrı|gizli|kimse|gerçek|aslında|bunu|şunu)\b/i;

// ---------------------------------------------------------------------------
// Individual signal calculators
// ---------------------------------------------------------------------------

function scoreHook(hookText: string): Signal {
  if (!hookText) {
    return {
      label: "Hook",
      weight: -8,
      reason: "Hook yok — AI seçimsiz kullanıcı kaybeder",
    };
  }
  const len = hookText.length;
  let w = 0;
  const reasons: string[] = [];
  if (len >= 30 && len <= 110) {
    w += 4;
    reasons.push("ideal uzunluk");
  } else if (len < 15) {
    w -= 4;
    reasons.push("çok kısa");
  } else if (len > 150) {
    w -= 3;
    reasons.push("uzun, dikkat dağıtır");
  }
  if (/\?$/.test(hookText)) {
    w += 3;
    reasons.push("soru — merak yaratır");
  }
  if (/\d/.test(hookText)) {
    w += 2;
    reasons.push("sayı içeriyor");
  }
  if (TR_PERSONAL.test(hookText)) {
    w += 2;
    reasons.push("kişisel zamir");
  }
  if (POWER_WORDS.test(hookText)) {
    w += 2;
    reasons.push("güç kelimesi");
  }
  return {
    label: "Hook",
    weight: Math.max(-10, Math.min(10, w)),
    reason: reasons.join(", ") || "nötr",
  };
}

function scoreCaption(captionText: string): Signal {
  if (!captionText) {
    return { label: "Caption", weight: -2, reason: "boş" };
  }
  const len = captionText.length;
  if (len >= 60 && len <= 110) {
    return { label: "Caption", weight: 4, reason: "TR sweet spot (60-110)" };
  }
  if (len >= 30 && len < 60) {
    return { label: "Caption", weight: 1, reason: "kısa ama yeterli" };
  }
  if (len > 200) {
    return { label: "Caption", weight: -3, reason: "fazla uzun, scroll" };
  }
  return { label: "Caption", weight: 0, reason: `${len} karakter` };
}

function scoreHashtags(tags: string[]): Signal {
  const n = tags.length;
  if (n >= 3 && n <= 7) {
    return {
      label: "Hashtag",
      weight: 3,
      reason: `${n} hashtag — optimal (3-7)`,
    };
  }
  if (n === 0) {
    return { label: "Hashtag", weight: -4, reason: "hiç yok — keşif zayıf" };
  }
  if (n > 15) {
    return {
      label: "Hashtag",
      weight: -3,
      reason: `${n} hashtag — fazla, spam algılanır`,
    };
  }
  return { label: "Hashtag", weight: 0, reason: `${n} hashtag` };
}

function scoreDuration(sec: number): Signal {
  if (sec >= 12 && sec <= 23) {
    return {
      label: "Süre",
      weight: 5,
      reason: `${Math.round(sec)}s — TikTok algoritma sweet spot`,
    };
  }
  if (sec >= 8 && sec < 12) {
    return { label: "Süre", weight: 1, reason: "kısa, completion yüksek" };
  }
  if (sec > 60) {
    return { label: "Süre", weight: -4, reason: "uzun — completion düşer" };
  }
  return { label: "Süre", weight: 0, reason: `${Math.round(sec)}s` };
}

function scoreSchedule(at: Date | null): Signal {
  if (!at) {
    return { label: "Planlama", weight: -2, reason: "planlanmadı" };
  }
  const dow = at.getDay();
  const hour = at.getHours();
  const isPrimeDay = dow === 0 || dow === 3 || dow === 4;
  const isPrimeHour = hour >= 19 && hour <= 22;
  if (isPrimeDay && isPrimeHour) {
    return {
      label: "Planlama",
      weight: 6,
      reason: "prime-time gün + saat eşleşti",
    };
  }
  if (isPrimeDay || isPrimeHour) {
    return {
      label: "Planlama",
      weight: 2,
      reason: isPrimeDay ? "iyi gün" : "iyi saat",
    };
  }
  return { label: "Planlama", weight: -1, reason: "off-peak" };
}

// ---------------------------------------------------------------------------
// User pattern history — has this user historically performed better with
// curiosity_gap hooks? If yes, the current clip's hook pattern matters more.
// ---------------------------------------------------------------------------

interface HookPickMeta {
  pattern?: string;
  viralScore?: number;
}

async function scoreUserPattern(
  userId: string,
  clipHook: string
): Promise<Signal> {
  // Detect this clip's pattern by simple keyword heuristic. (Real pattern
  // metadata lives in HookLab telemetry; we don't always have it on a clip.)
  const lower = clipHook.toLowerCase();
  let detectedPattern = "personal_revelation";
  if (/\?$/.test(clipHook)) detectedPattern = "curiosity_gap";
  else if (/asla|hiç|kaybedersin|yapma/i.test(lower))
    detectedPattern = "loss_aversion";
  else if (/şok|inanma|söyleyeceğim|sırrı/i.test(lower))
    detectedPattern = "pattern_interrupt";
  else if (/iddia|doğru mu|test/i.test(lower)) detectedPattern = "iddia_test";

  const recentPicks = await prisma.usageLog.findMany({
    where: {
      userId,
      action: "hook_variant_picked",
      createdAt: { gte: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000) },
    },
    select: { metadata: true },
    take: 200,
  });

  if (recentPicks.length < 5) {
    return {
      label: "Pattern",
      weight: 0,
      reason: "yeterli geçmiş yok (yeni hesap)",
    };
  }

  const counts: Record<string, { picks: number; scoreSum: number }> = {};
  for (const p of recentPicks) {
    const m = (p.metadata as HookPickMeta) ?? {};
    const pattern = m.pattern ?? "unknown";
    const c = counts[pattern] ?? { picks: 0, scoreSum: 0 };
    c.picks += 1;
    c.scoreSum += typeof m.viralScore === "number" ? m.viralScore : 0;
    counts[pattern] = c;
  }

  // Find the user's best-performing pattern
  const ranked = Object.entries(counts)
    .map(([pattern, v]) => ({
      pattern,
      picks: v.picks,
      avg: v.picks > 0 ? v.scoreSum / v.picks : 0,
    }))
    .sort((a, b) => b.avg - a.avg);

  if (ranked.length === 0) {
    return { label: "Pattern", weight: 0, reason: "veri yok" };
  }

  const userBest = ranked[0];
  if (userBest.pattern === detectedPattern) {
    return {
      label: "Pattern",
      weight: 4,
      reason: `senin en iyi pattern'in (${userBest.pattern}) ile eşleşti`,
    };
  }
  if (userBest.avg - (counts[detectedPattern]?.scoreSum ?? 0) > 15) {
    return {
      label: "Pattern",
      weight: -2,
      reason: `senin pattern'in ${userBest.pattern}, bu klip ${detectedPattern}`,
    };
  }
  return { label: "Pattern", weight: 0, reason: "nötr eşleşme" };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function predictV2(clipId: string): Promise<PredictionV2 | null> {
  const clip = (await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      hook: true,
      caption: true,
      hashtags: true,
      duration: true,
      viralScore: true,
      scheduledFor: true,
      scheduledPlatform: true,
      project: { select: { userId: true } },
    },
  })) as ClipSnapshot | null;

  if (!clip || clip.viralScore == null) return null;

  const hookText = extractText(clip.hook);
  const captionText = extractText(clip.caption);

  const signals: Signal[] = [
    scoreHook(hookText),
    scoreCaption(captionText),
    scoreHashtags(clip.hashtags),
    scoreDuration(clip.duration),
    scoreSchedule(clip.scheduledFor),
    await scoreUserPattern(clip.project.userId, hookText),
  ];

  const signalBonus = signals.reduce((s, x) => s + x.weight, 0);

  // v1 calibration brings in outcome data
  const v1 = await calibrateClip(clipId).catch(() => null);
  const aiScore = clip.viralScore;
  const outcomeScore = v1?.outcomePercentile ?? null;

  const blended =
    outcomeScore != null
      ? 0.45 * aiScore + 0.35 * outcomeScore + 0.2 * (signalBonus + 50)
      : 0.7 * aiScore + 0.3 * (signalBonus + 50);

  const finalScore = Math.max(0, Math.min(100, Math.round(blended)));

  const confidence: PredictionV2["confidence"] =
    outcomeScore != null && (v1?.samplesUsed ?? 0) >= 10
      ? "high"
      : outcomeScore != null
      ? "medium"
      : "low";

  // Recommendations — actionable nudges based on weakest signals
  const recommendations: string[] = [];
  const negatives = signals.filter((s) => s.weight < 0).sort((a, b) => a.weight - b.weight);
  for (const neg of negatives.slice(0, 3)) {
    switch (neg.label) {
      case "Hook":
        recommendations.push("Hook A/B Lab'dan farklı pattern dene — özellikle merak uyandıran soru kalıbı.");
        break;
      case "Caption":
        recommendations.push("Caption'ı 60-110 karakter aralığına çek (TR sweet spot).");
        break;
      case "Hashtag":
        recommendations.push("3-7 hashtag'e indir. Çok fazlası keşif algoritmasında spam sinyali.");
        break;
      case "Süre":
        recommendations.push("Smart Trim'i çalıştır — 12-23s aralığına otomatik çekecek.");
        break;
      case "Planlama":
        recommendations.push("Çar/Per/Paz 19:00-22:00 arasına planla — calendar'da prime-time görünür.");
        break;
      case "Pattern":
        recommendations.push("Kendi en iyi pattern'inle yeni bir hook üret — Memetic dashboard'da hangisi olduğunu gör.");
        break;
    }
  }

  log.info("predictor_v2.computed", {
    clipId,
    aiScore,
    outcomeScore,
    signalBonus,
    finalScore,
    confidence,
  });

  return {
    clipId,
    aiScore,
    outcomeScore,
    signalBonus,
    finalScore,
    confidence,
    signals,
    recommendations,
  };
}
