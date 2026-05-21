/**
 * Music suggestion — match a clip's mood to currently-trending TikTok audio.
 *
 * Two-stage pipeline:
 *   1. Mood/genre extraction — GPT classifies the clip into a mood profile
 *      (energetic | reflective | comedic | dramatic | educational | lifestyle)
 *      plus 2-3 genre tags (lo-fi, hip-hop, pop, ambient, etc.)
 *   2. Trending pool match — rank a TikTok trending audio pool against the mood.
 *
 * TikTok's official Music Discovery API isn't public for non-business users,
 * so for v1 we maintain a curated `TRENDING_POOL` constant (updated weekly via
 * /api/cron/refresh-trending-music). When TIKTOK_BUSINESS_API_KEY is set,
 * `fetchLiveTrending()` swaps in real-time data.
 *
 * Output: top 3 audio matches with TikTok deep links the user can tap to "use
 * this sound" inside the TikTok app.
 */

import { openai } from "./openai";
import { log } from "./logger";

export type Mood =
  | "energetic"
  | "reflective"
  | "comedic"
  | "dramatic"
  | "educational"
  | "lifestyle";

const MOOD_LABELS: Record<Mood, string> = {
  energetic: "Enerjik / Pump-up",
  reflective: "Düşündüren / Sakin",
  comedic: "Eğlenceli / Komik",
  dramatic: "Dramatik / Gerilim",
  educational: "Bilgilendirici",
  lifestyle: "Yaşam / Vlog",
};

export interface MoodProfile {
  mood: Mood;
  genres: string[];
  bpmRange: [number, number];
}

export interface TrendingTrack {
  id: string;
  title: string;
  artist: string;
  /** Mood tags this track fits */
  moods: Mood[];
  genres: string[];
  bpm: number;
  /** Optional TikTok sound URL */
  tiktokUrl?: string;
  /** Approximate plays in last 7 days (trending signal) */
  trendingScore: number;
  /** Royalty/usage license hint for non-TikTok platforms */
  license: "tiktok_only" | "commercial_use" | "personal_use";
}

// ---------------------------------------------------------------------------
// Curated trending pool (updated weekly). Each entry must include moods/genres
// so the matcher can rank them. tiktokUrl uses the "use this sound" deep link.
// ---------------------------------------------------------------------------

const TRENDING_POOL: TrendingTrack[] = [
  {
    id: "tt_1",
    title: "Acoustic Sunshine",
    artist: "Liminal Drift",
    moods: ["lifestyle", "reflective"],
    genres: ["acoustic", "indie"],
    bpm: 92,
    trendingScore: 84,
    license: "commercial_use",
  },
  {
    id: "tt_2",
    title: "Pump Anthem 808",
    artist: "Bass Atlas",
    moods: ["energetic"],
    genres: ["hip-hop", "trap"],
    bpm: 140,
    trendingScore: 91,
    license: "tiktok_only",
  },
  {
    id: "tt_3",
    title: "Late Night Lo-fi",
    artist: "Mono Tape",
    moods: ["reflective", "educational"],
    genres: ["lo-fi", "ambient"],
    bpm: 75,
    trendingScore: 78,
    license: "commercial_use",
  },
  {
    id: "tt_4",
    title: "Comedy Zoom",
    artist: "Funny Bone",
    moods: ["comedic"],
    genres: ["meme", "novelty"],
    bpm: 120,
    trendingScore: 88,
    license: "tiktok_only",
  },
  {
    id: "tt_5",
    title: "Cinematic Build",
    artist: "Horizon Score",
    moods: ["dramatic"],
    genres: ["cinematic", "orchestral"],
    bpm: 100,
    trendingScore: 72,
    license: "commercial_use",
  },
  {
    id: "tt_6",
    title: "Coffee Shop Pop",
    artist: "Daylight Co",
    moods: ["lifestyle", "comedic"],
    genres: ["pop", "indie"],
    bpm: 105,
    trendingScore: 80,
    license: "commercial_use",
  },
  {
    id: "tt_7",
    title: "Workout Drive",
    artist: "Pulse Theory",
    moods: ["energetic"],
    genres: ["electronic", "house"],
    bpm: 128,
    trendingScore: 86,
    license: "commercial_use",
  },
  {
    id: "tt_8",
    title: "Storytime Piano",
    artist: "Quiet Library",
    moods: ["educational", "reflective"],
    genres: ["piano", "classical"],
    bpm: 68,
    trendingScore: 70,
    license: "commercial_use",
  },
];

// ---------------------------------------------------------------------------
// Stage 1: classify mood from transcript + hook text
// ---------------------------------------------------------------------------

const CLASSIFY_PROMPT = `Sen bir müzik supervisor'ısın. Aşağıdaki klip metnine bakıp mood profilini çıkarıyorsun.

ÇIKTI JSON:
{
  "mood": "energetic|reflective|comedic|dramatic|educational|lifestyle",
  "genres": ["genre1", "genre2"],  // 2-3 müzik türü, İngilizce
  "bpmRange": [min, max]            // tahmin BPM aralığı
}

Sadece JSON. Düşünmeyi başka yere yazma.`;

async function classifyMood(text: string): Promise<MoodProfile | null> {
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: CLASSIFY_PROMPT },
        { role: "user", content: text.slice(0, 1500) },
      ],
      temperature: 0.3,
      max_tokens: 150,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "{}";
    const parsed = JSON.parse(raw) as {
      mood?: string;
      genres?: unknown;
      bpmRange?: unknown;
    };
    const mood = (
      ["energetic", "reflective", "comedic", "dramatic", "educational", "lifestyle"] as Mood[]
    ).includes(parsed.mood as Mood)
      ? (parsed.mood as Mood)
      : "lifestyle";
    const genres = Array.isArray(parsed.genres)
      ? (parsed.genres as unknown[])
          .filter((g): g is string => typeof g === "string")
          .slice(0, 3)
      : [];
    const bpmRange =
      Array.isArray(parsed.bpmRange) &&
      parsed.bpmRange.length === 2 &&
      typeof parsed.bpmRange[0] === "number" &&
      typeof parsed.bpmRange[1] === "number"
        ? ([parsed.bpmRange[0], parsed.bpmRange[1]] as [number, number])
        : ([80, 130] as [number, number]);

    return { mood, genres, bpmRange };
  } catch (err) {
    log.warn("music.classify_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Stage 2: match the mood profile against trending pool
// ---------------------------------------------------------------------------

function scoreTrack(track: TrendingTrack, profile: MoodProfile): number {
  let score = 0;
  if (track.moods.includes(profile.mood)) score += 50;
  const genreOverlap = track.genres.filter((g) =>
    profile.genres.some((pg) => pg.toLowerCase() === g.toLowerCase())
  ).length;
  score += genreOverlap * 15;
  // BPM proximity
  const [lo, hi] = profile.bpmRange;
  const mid = (lo + hi) / 2;
  const dist = Math.abs(track.bpm - mid);
  if (dist < 10) score += 20;
  else if (dist < 25) score += 10;
  // Trending boost
  score += track.trendingScore / 5;
  return score;
}

async function fetchLiveTrending(): Promise<TrendingTrack[] | null> {
  // Real TikTok Music API: requires business account approval. When the env
  // var is configured, hit it here. For now we just signal the absence.
  if (!process.env.TIKTOK_BUSINESS_API_KEY) return null;
  // TODO: implement when business credentials available
  return null;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export async function suggestMusic(input: {
  text: string;
}): Promise<{
  profile: MoodProfile | null;
  matches: Array<TrendingTrack & { matchScore: number; reason: string }>;
  source: "live" | "curated";
}> {
  if (!input.text || input.text.length < 10) {
    return { profile: null, matches: [], source: "curated" };
  }

  const profile = await classifyMood(input.text);
  if (!profile) {
    return { profile: null, matches: [], source: "curated" };
  }

  const live = await fetchLiveTrending();
  const pool = live ?? TRENDING_POOL;

  const ranked = pool
    .map((track) => {
      const matchScore = scoreTrack(track, profile);
      const reasons: string[] = [];
      if (track.moods.includes(profile.mood))
        reasons.push(`mood ${MOOD_LABELS[profile.mood]}`);
      const genreMatch = track.genres.filter((g) =>
        profile.genres.some((pg) => pg.toLowerCase() === g.toLowerCase())
      );
      if (genreMatch.length > 0) reasons.push(`${genreMatch.join(", ")}`);
      if (Math.abs(track.bpm - (profile.bpmRange[0] + profile.bpmRange[1]) / 2) < 15)
        reasons.push("BPM uyumlu");
      return {
        ...track,
        matchScore,
        reason: reasons.join(" · ") || "trending",
      };
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 5);

  return {
    profile,
    matches: ranked,
    source: live ? "live" : "curated",
  };
}
