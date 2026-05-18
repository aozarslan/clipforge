// TEMPORARY: OpenAI fallback for testing without Anthropic credits
// TODO: Restore Anthropic Claude when ANTHROPIC_API_KEY is configured
// Original Claude implementation is preserved in git history (commit before this change)
// Production should use Claude Sonnet for better viral segment reasoning

// import Anthropic from "@anthropic-ai/sdk"; // TEMPORARILY DISABLED — restore when ANTHROPIC_API_KEY is available
import OpenAI from "openai";
import fs from "node:fs";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Clients (lazy singletons — worker process only)
// ---------------------------------------------------------------------------

let _openai: OpenAI | null = null;

function openai(): OpenAI {
  return (_openai ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY! }));
}

// TEMPORARILY DISABLED — restore when ANTHROPIC_API_KEY is available
// let _claude: Anthropic | null = null;
// function claude(): Anthropic {
//   return (_claude ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! }));
// }

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface ViralSegment {
  start: number;
  end: number;
  reason: string;
  viralScore: number;
}

export interface ClipContent {
  caption: string;
  hook: string;
  hashtags: string[];
}

// ---------------------------------------------------------------------------
// Whisper transcription
// ---------------------------------------------------------------------------

/**
 * Transcribes an audio file using OpenAI Whisper.
 * Audio must be under 25 MB; use extractAudio() to produce a small WAV first.
 */
export async function transcribeAudio(
  audioPath: string
): Promise<{ segments: TranscriptSegment[]; text: string; language: string }> {
  const audioStream = fs.createReadStream(audioPath);

  const response = await openai().audio.transcriptions.create({
    file: audioStream,
    model: "whisper-1",
    response_format: "verbose_json",
    timestamp_granularities: ["segment"],
  });

  const segments: TranscriptSegment[] = (response.segments ?? []).map((s) => ({
    start: s.start,
    end: s.end,
    text: s.text.trim(),
  }));

  return {
    segments,
    text: response.text,
    language: response.language ?? "en",
  };
}

// ---------------------------------------------------------------------------
// Viral segment selection (TEMPORARY: GPT-4o — restore Claude Sonnet later)
// ---------------------------------------------------------------------------

const viralSegmentsSchema = z.object({
  segments: z.array(
    z.object({
      start: z.number(),
      end: z.number(),
      reason: z.string(),
      viralScore: z.number().int().min(0).max(100),
    })
  ),
});

/**
 * Uses Claude Sonnet to analyse a transcript and pick the most viral clips.
 * Returns up to `maxClips` segments between 30–90 seconds.
 */
export async function selectViralSegments(
  transcriptSegments: TranscriptSegment[],
  videoDurationSec: number,
  maxClips = 5
): Promise<ViralSegment[]> {
  const transcriptText = transcriptSegments
    .map((s) => `[${s.start.toFixed(1)}s – ${s.end.toFixed(1)}s] ${s.text}`)
    .join("\n");

  const response = await openai().chat.completions.create({
    model: "gpt-4o", // TEMPORARY: swap back to claude-sonnet-4-6
    max_tokens: 2048,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: "You are an expert viral content editor. Output ONLY valid JSON — no markdown, no explanation.",
      },
      {
        role: "user",
        content: `Analyse the following video transcript (total duration: ${videoDurationSec}s) and identify the ${maxClips} most viral-worthy segments.

RULES:
- Each segment must be 30–90 seconds long
- Prefer segments with strong hooks, surprising facts, emotional peaks, or clear value
- Segments must not overlap

TRANSCRIPT:
${transcriptText}

Return JSON matching this exact schema:
{
  "segments": [
    {
      "start": <number, seconds>,
      "end": <number, seconds>,
      "reason": "<why this is viral>",
      "viralScore": <0-100>
    }
  ]
}`,
      },
    ],
  });

  const raw = response.choices[0].message.content ?? "";

  // Extract JSON even if model adds surrounding text
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error("OpenAI returned no parseable JSON for segment selection");

  const parsed = viralSegmentsSchema.parse(JSON.parse(jsonMatch[0]));

  // Sort by viralScore descending, cap at maxClips
  return parsed.segments
    .sort((a, b) => b.viralScore - a.viralScore)
    .slice(0, maxClips);
}

// ---------------------------------------------------------------------------
// Clip content generation (TEMPORARY: GPT-4o-mini — restore Claude Haiku later)
// ---------------------------------------------------------------------------

async function askHaiku(prompt: string): Promise<string> {
  const response = await openai().chat.completions.create({
    model: "gpt-4o-mini", // TEMPORARY: swap back to claude-haiku-4-5-20251001
    max_tokens: 512,
    messages: [{ role: "user", content: prompt }],
  });
  return response.choices[0].message.content?.trim() ?? "";
}

/** Generates a TikTok/Reels-style caption (≤150 chars, punchy). */
export type OutputLang = "tr" | "en" | "auto";

function langInstruction(lang: OutputLang): string {
  if (lang === "tr")
    return "OUTPUT LANGUAGE: Natural Turkish, localised for Turkish social-media users. No foreign words.";
  if (lang === "en")
    return "OUTPUT LANGUAGE: Natural English for international/US-style social-media audience. No foreign words.";
  return "OUTPUT LANGUAGE: Match the source transcript's language. Stay natural.";
}

export async function generateCaption(
  clipText: string,
  videoContext: string,
  outputLang: OutputLang = "tr"
): Promise<string> {
  const raw = await askHaiku(
    `${langInstruction(outputLang)}

Write ONE punchy social media caption (≤150 chars) for this video clip. No hashtags. No quotes. Just the caption text.

Video context: ${videoContext}
Clip transcript: ${clipText}`
  );
  return raw.slice(0, 150);
}

/** Generates a viral hook for the first 3 seconds of the clip. */
export async function generateHook(
  clipText: string,
  videoContext: string,
  outputLang: OutputLang = "tr"
): Promise<string> {
  const raw = await askHaiku(
    `${langInstruction(outputLang)}

Write ONE viral hook (≤80 chars) that grabs attention in the first 3 seconds. It should create curiosity or FOMO. No quotes. The hook MUST be in the output language above.

Video context: ${videoContext}
Clip transcript: ${clipText}`
  );
  return raw.slice(0, 80);
}

/** Generates 10–15 relevant hashtags (without the # symbol). */
export async function generateHashtags(
  clipText: string,
  videoContext: string,
  outputLang: OutputLang = "tr"
): Promise<string[]> {
  const marketHint =
    outputLang === "tr"
      ? "Hashtags should be discoverable by Turkish users (e.g. mac, gol, antrenman)."
      : outputLang === "en"
      ? "Hashtags should be discoverable on international TikTok/Reels."
      : "Hashtags in the source language, natural mix.";

  const raw = await askHaiku(
    `${langInstruction(outputLang)}

${marketHint}

Generate 12 relevant hashtags for this video clip. Return ONLY a comma-separated list of words (no # symbols, no spaces in tags).

Video context: ${videoContext}
Clip transcript: ${clipText}`
  );

  return raw
    .split(/[,\n]/)
    .map((t) => t.trim().replace(/^#/, "").replace(/\s+/g, ""))
    .filter(Boolean)
    .slice(0, 15);
}

/** Generates caption, hook, and hashtags in parallel. */
export async function generateClipContent(
  clipText: string,
  videoContext: string,
  outputLang: OutputLang = "tr"
): Promise<ClipContent> {
  const [caption, hook, hashtags] = await Promise.all([
    generateCaption(clipText, videoContext, outputLang),
    generateHook(clipText, videoContext, outputLang),
    generateHashtags(clipText, videoContext, outputLang),
  ]);
  return { caption, hook, hashtags };
}
