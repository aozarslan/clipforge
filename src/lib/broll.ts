/**
 * Auto B-roll — fetches royalty-free stock video clips from Pexels based on
 * AI-extracted keywords from a clip's transcript. The worker then overlays
 * these B-rolls during "talking head only" segments, making the video feel
 * more dynamic without manual editing.
 *
 * Flow:
 *   1. Caller passes transcript text → we extract 3-5 visual keywords via GPT
 *   2. Query Pexels API per keyword → collect candidate clip URLs
 *   3. Worker downloads + overlays during user's silent gaps
 *
 * Requires PEXELS_API_KEY env var (free tier: 200 req/hr, plenty for users).
 * Without the key, returns synthetic suggestions so dev/demo still works.
 */

import { openai } from "./openai";
import { log } from "./logger";

export interface BRollKeyword {
  keyword: string;
  /** GPT's confidence that this keyword matches the visual mood */
  weight: number;
}

export interface BRollVideo {
  id: number;
  keyword: string;
  /** Pexels page URL (attribution link) */
  pageUrl: string;
  /** Direct mp4 URL — used by worker to download */
  videoUrl: string;
  width: number;
  height: number;
  durationSec: number;
  thumbnail: string;
  /** Pexels photographer name (must be credited per Pexels TOS) */
  photographer: string;
}

interface PexelsVideoFile {
  link: string;
  width: number;
  height: number;
  quality?: string;
}

interface PexelsVideoResponse {
  id: number;
  url: string;
  duration: number;
  user: { name: string };
  image: string;
  video_files: PexelsVideoFile[];
}

const KEYWORD_PROMPT = `Sen bir video yapımcısısın. Aşağıdaki transcript'e BAKIYORSUN ve TikTok / Reels için
overlay olarak konabilecek 4 farklı VISUAL B-ROLL anahtar kelimesi çıkarıyorsun. Her keyword
İNGİLİZCE olmalı (Pexels İngilizce arar), 1-2 kelimelik, GÖRSEL olarak çekilebilen şeyler:

✓ İyi: "city skyline", "coffee pour", "laptop typing", "running shoes"
✗ Kötü: "happiness", "success", "future" (soyut, görsel değil)

JSON döndür: { "keywords": [{ "keyword": "...", "weight": 0-100 }, ...] }
Sadece JSON, başka yazma.`;

/**
 * Use GPT-4o-mini to extract 3-5 visual keywords from a transcript.
 */
export async function extractBRollKeywords(
  transcript: string
): Promise<BRollKeyword[]> {
  if (!transcript || transcript.length < 20) return [];

  const trimmed = transcript.slice(0, 2000);
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: KEYWORD_PROMPT },
        { role: "user", content: trimmed },
      ],
      temperature: 0.6,
      max_tokens: 250,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "{}";
    const parsed = JSON.parse(raw) as { keywords?: unknown[] };
    if (!Array.isArray(parsed.keywords)) return [];
    return parsed.keywords
      .filter(
        (k): k is BRollKeyword =>
          typeof k === "object" &&
          k !== null &&
          typeof (k as BRollKeyword).keyword === "string" &&
          typeof (k as BRollKeyword).weight === "number"
      )
      .slice(0, 5)
      .map((k) => ({
        keyword: k.keyword.toLowerCase().trim().slice(0, 40),
        weight: Math.max(0, Math.min(100, k.weight)),
      }));
  } catch (err) {
    log.warn("broll.keyword_extract_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

/**
 * Query Pexels for video clips matching a keyword. Returns top 3 candidates.
 * Returns empty array if API key is missing (graceful degrade for dev).
 */
async function searchPexels(keyword: string): Promise<BRollVideo[]> {
  const key = process.env.PEXELS_API_KEY;
  if (!key) {
    log.warn("broll.pexels_no_key", { keyword });
    return [];
  }

  const url = `https://api.pexels.com/videos/search?per_page=3&query=${encodeURIComponent(
    keyword
  )}&orientation=portrait`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: key },
      // Pexels has rate-limits; if we get 429 just return empty
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      log.warn("broll.pexels_http_error", { keyword, status: res.status });
      return [];
    }
    const data = (await res.json()) as { videos?: PexelsVideoResponse[] };
    const videos = data.videos ?? [];
    return videos.map((v) => {
      // Pick the best mp4 file under 1080p (faster downloads)
      const sorted = [...v.video_files].sort((a, b) => b.width - a.width);
      const best = sorted.find((f) => f.width <= 1080) ?? sorted[0];
      return {
        id: v.id,
        keyword,
        pageUrl: v.url,
        videoUrl: best?.link ?? "",
        width: best?.width ?? 0,
        height: best?.height ?? 0,
        durationSec: v.duration,
        thumbnail: v.image,
        photographer: v.user.name,
      };
    });
  } catch (err) {
    log.warn("broll.pexels_search_failed", {
      keyword,
      error: err instanceof Error ? err.message : String(err),
    });
    return [];
  }
}

/**
 * End-to-end: from a transcript, return a flat list of B-roll candidates
 * across all extracted keywords. Each keyword contributes 3 candidates.
 */
export async function suggestBRoll(transcript: string): Promise<{
  keywords: BRollKeyword[];
  videos: BRollVideo[];
}> {
  const keywords = await extractBRollKeywords(transcript);
  if (keywords.length === 0) {
    return { keywords: [], videos: [] };
  }

  const perKeyword = await Promise.all(
    keywords.map((k) => searchPexels(k.keyword))
  );
  const videos = perKeyword.flat();
  return { keywords, videos };
}
