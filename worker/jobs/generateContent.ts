// TEMPORARY: OpenAI fallback for testing without Anthropic credits
// TODO: Restore Anthropic Claude when ANTHROPIC_API_KEY is configured
// Original Claude implementation is preserved in git history (commit before this change)
// Production should use Claude Sonnet for better viral segment reasoning

import type { Job } from "bullmq";
// import Anthropic from "@anthropic-ai/sdk"; // TEMPORARILY DISABLED — restore when ANTHROPIC_API_KEY is available
import OpenAI from "openai";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { burnSubtitlesQueue, type ContentGenerationJobData } from "@/lib/queue";

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

let _openai: OpenAI | null = null;
function openai(): OpenAI {
  return (_openai ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY! }));
}

// const MODEL = "claude-haiku-4-5-20251001"; // TEMPORARILY DISABLED
const MODEL = "gpt-4o-mini"; // TEMPORARY: swap back to claude-haiku-4-5-20251001
// Hooks are the single most important determinant of clip virality.
// gpt-4o-mini intermittently fails Turkish instructions and falls back to English
// viral-pattern English ("Don't miss...", "You won't believe..."). gpt-4o follows
// language constraints reliably. Cost diff ~$0.04/video — worth it.
const HOOK_MODEL = "gpt-4o";
const MAX_TOKENS = 1000;
const TEMPERATURE = 0.7;

/** Max clips processed simultaneously (Haiku is fast but rate limits apply). */
const CLIP_CONCURRENCY = 5;

// ---------------------------------------------------------------------------
// Zod schemas for each generation output
// ---------------------------------------------------------------------------

const captionSchema = z.object({
  tiktok: z.string().max(300),
  instagram: z.string().max(300),
  youtube_shorts: z.string().max(300),
});

const hookItemSchema = z.object({
  text: z.string().max(200),
  style: z.string().max(60),
  strength: z.number().int().min(1).max(100),
});
const hookSchema = z.object({
  hooks: z.array(hookItemSchema).min(1).max(10),
});

const hashtagItemSchema = z.object({
  tag: z.string().max(100),
  category: z.string().max(60),
  estimated_reach: z.string().max(30),
});
const hashtagSchema = z.object({
  hashtags: z.array(hashtagItemSchema).min(1).max(25),
});

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

/** Extracts JSON from AI output even when wrapped in markdown code fences. */
function extractJson(raw: string): string {
  const block = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (block) return block[1].trim();
  const obj = raw.match(/\{[\s\S]*\}/);
  if (obj) return obj[0];
  throw new Error("No parseable JSON found in AI response");
}

async function askHaiku(
  system: string,
  user: string,
  modelOverride?: string
): Promise<string> {
  const response = await openai().chat.completions.create({
    model: modelOverride ?? MODEL,
    max_tokens: MAX_TOKENS,
    temperature: TEMPERATURE,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: { type: "json_object" },
  });

  const content = response.choices[0].message.content;
  if (!content) {
    throw new Error("OpenAI returned an empty response");
  }
  return content.trim();
}

// ---------------------------------------------------------------------------
// Generation functions
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Output language enforcement
// ---------------------------------------------------------------------------
// Each project stores `outputLanguage` ("tr" | "en" | "auto"). At content
// generation time we pull it from the project and pass it through to every
// caption/hook/hashtag prompt. "auto" lets the model match the source
// transcript language without forcing translation.

export type OutputLang = "tr" | "en" | "auto";

function getLanguageInstruction(lang: OutputLang): string {
  switch (lang) {
    case "tr":
      return (
        "ÇIKTI DİLİ ZORUNLU: Türkçe. Kaynak transkript hangi dilde olursa olsun, " +
        "tüm caption, hook ve hashtag çıktıları DOĞAL TÜRKÇE olmalı — direkt çeviri değil, " +
        "Türk sosyal medya kullanıcısı için lokalize. Yabancı kelime/cümle sızmasın."
      );
    case "en":
      return (
        "OUTPUT LANGUAGE REQUIRED: English. Whatever language the source transcript " +
        "is in, all caption, hook, and hashtag outputs MUST be natural, native English " +
        "for an international/US-style social-media audience. No foreign words mixed in."
      );
    case "auto":
      return (
        "OUTPUT LANGUAGE: Match the source transcript language. If the transcript is " +
        "Turkish, output in Turkish; if English, in English. Keep it natural and " +
        "platform-native for that language's social-media audience."
      );
  }
}

// Backwards-compat alias for the existing prompts (default = Turkish).
const OUTPUT_LANGUAGE_INSTRUCTION = getLanguageInstruction("tr");

export async function generateCaption(
  clipTranscript: string,
  contentType: string,
  videoTitle: string,
  outputLang: OutputLang = "tr"
): Promise<z.infer<typeof captionSchema>> {
  const langInstruction = getLanguageInstruction(outputLang);
  const system = `You are a professional social-media copywriter who has produced TikTok, \
Reels, and Shorts content with millions of views. You adapt your tone and format per platform.

${langInstruction}

Respond ONLY with JSON. No explanation, no markdown.`;

  const user = `Video title: "${videoTitle}"
Content type: ${contentType}
Clip transcript (any source language): ${clipTranscript}

Write 3 platform-specific captions for this clip, all in the OUTPUT LANGUAGE specified above:
- TikTok: short, energetic, emoji, trend-native voice (≤150 chars)
- Instagram: slightly longer, tell a story, inspirational (≤220 chars)
- YouTube Shorts: curiosity-driven, "you have to watch this" feel (≤180 chars)

No hashtags in captions. ONLY JSON:
{
  "tiktok": "...",
  "instagram": "...",
  "youtube_shorts": "..."
}`;

  const raw = await askHaiku(system, user);
  return captionSchema.parse(JSON.parse(extractJson(raw)));
}

export async function generateHook(
  clipTranscript: string,
  contentType: string,
  videoTitle: string,
  outputLang: OutputLang = "tr"
): Promise<z.infer<typeof hookSchema>> {
  // gpt-4o has a strong English-viral-template bias ("Don't miss...", "Watch
  // what happens..."). We use few-shot examples in the target language + a
  // post-validation translation fallback. For Turkish output specifically the
  // bias is worst, so we keep the original Turkish few-shot framing.
  const langInstruction = getLanguageInstruction(outputLang);

  const fewShotGood =
    outputLang === "tr"
      ? [
          '"Bunu izledikten sonra fikrin değişecek..."',
          '"Kimsenin bilmediği gerçek şu ki:"',
          '"Sakın bu hatayı yapma — pişman olursun."',
          '"Şampiyonlar bu anda ne yapıyor görün."',
          '"Bu sahnenin sonu seni dondurur."',
        ].join("\n- ")
      : [
          '"Wait until you see what happens at the end..."',
          '"The one thing nobody tells you about this:"',
          '"Don\'t make this mistake — you\'ll regret it."',
          '"Watch how champions handle this moment."',
          '"The final 5 seconds will shock you."',
        ].join("\n- ");

  const system = `MANDATORY RULE: ALL hook sentences MUST be in the OUTPUT LANGUAGE specified \
below. A single foreign-language word = WRONG answer.

You're an elite social-media viral-hook expert. You write opening lines that stop the scroll \
within 3 seconds, optimised for TikTok and Reels.

GOOD HOOK EXAMPLES (style cue, in target language):
- ${fewShotGood}

BAD PATTERNS (never use):
- Mixed-language sentences
- Generic "Don't miss..." / "Watch what happens..." templates if target is non-English

${langInstruction}

Respond ONLY with valid JSON. No prose, no markdown.`;

  const user = `Video: "${videoTitle}"
Content type: ${contentType}
Clip transcript: ${clipTranscript}

Produce 5 different-style hook alternatives. Each must use a different psychological trigger.

Styles:
- curiosity_gap: information gap ("Nobody knows that...")
- shock_value: shocking statement ("Unbelievable moment...")
- relatability: shared experience ("We've all been here...")
- authority: expert framing ("What experts say:")
- fomo: fear of missing out ("If you miss this...")

FINAL REMINDER: every "text" field in the OUTPUT LANGUAGE. Foreign words = zero score.

JSON schema:
{
  "hooks": [
    { "text": "hook in target language (≤80 chars, natural spoken tone)", "style": "curiosity_gap", "strength": 85 }
  ]
}`;

  // Use gpt-4o for hooks — best instruction following.
  const raw = await askHaiku(system, user, HOOK_MODEL);
  const parsed = hookSchema.parse(JSON.parse(extractJson(raw)));

  // Safety net: detect language leakage and force-translate.
  // For "tr" output: detect English markers → translate to Turkish.
  // For "en" output: detect Turkish markers → translate to English.
  // For "auto": skip — match-source is acceptable in either language.
  if (outputLang === "tr") {
    for (let i = 0; i < parsed.hooks.length; i++) {
      if (looksLikeEnglish(parsed.hooks[i].text)) {
        parsed.hooks[i].text = await translateText(parsed.hooks[i].text, "tr");
      }
    }
  } else if (outputLang === "en") {
    for (let i = 0; i < parsed.hooks.length; i++) {
      if (looksLikeTurkish(parsed.hooks[i].text)) {
        parsed.hooks[i].text = await translateText(parsed.hooks[i].text, "en");
      }
    }
  }
  return parsed;
}

/** Detects English-looking text via common stop words rare in Turkish. */
function looksLikeEnglish(text: string): boolean {
  return /\b(don't|won't|the|watch|miss|discover|what|behind|secret|shocking|happen(ed|s)?|when|will|change|believe|out|here|this|that|never|why|how)\b/i.test(text);
}

/** Detects Turkish-looking text via tr-specific chars + common stop words. */
function looksLikeTurkish(text: string): boolean {
  return /[çğıİöşü]|\b(bir|ve|için|ile|bu|ne|var|yok|maç|gol|takım|sahip|olur|nasıl|niye)\b/i.test(text);
}

/**
 * Translates a hook into the target language while preserving its viral
 * punch. Used as a safety net after language detection — keeps output strictly
 * in the user's chosen output language regardless of model quirks.
 */
async function translateText(text: string, targetLang: "tr" | "en"): Promise<string> {
  const systemMap: Record<"tr" | "en", string> = {
    tr:
      "Sen Türk sosyal medya copywriter'ısın. Sana verilen yabancı dildeki viral hook " +
      "cümlesini, aynı duyguyu ve merakı koruyarak DOĞAL Türkçe hook'a çevir. " +
      "Direkt çeviri değil — Türk izleyicinin TikTok'ta görmek isteyeceği akıcı cümle. " +
      "Max 80 karakter. Sadece çevirilen cümleyi döndür, başka hiçbir şey yazma.",
    en:
      "You're a viral social-media copywriter. Translate the given hook into natural, " +
      "scroll-stopping English — not a literal translation but the same emotional pull " +
      "an English-speaking TikTok viewer would react to. Max 80 chars. " +
      "Return ONLY the translated sentence, nothing else.",
  };
  const response = await openai().chat.completions.create({
    model: "gpt-4o-mini",
    max_tokens: 120,
    temperature: 0.4,
    messages: [
      { role: "system", content: systemMap[targetLang] },
      { role: "user", content: text },
    ],
  });
  return response.choices[0].message.content?.trim().slice(0, 200) ?? text;
}

export async function generateHashtags(
  clipTranscript: string,
  contentType: string,
  videoTitle: string,
  outputLang: OutputLang = "tr"
): Promise<z.infer<typeof hashtagSchema>> {
  const langInstruction = getLanguageInstruction(outputLang);
  const marketHint =
    outputLang === "tr"
      ? "Hashtags should be searched by Turkish users (e.g. mac, gol, antrenman). Mostly Turkish words."
      : outputLang === "en"
      ? "Hashtags should be discoverable on international TikTok/Reels. Mostly English words."
      : "Hashtags in the language of the source content (auto). Mix where natural.";

  const system = `You are a social-media hashtag strategist. You craft hashtag sets that \
maximise discoverability for viral short-form content. You mix niche + medium + broad reach tags.

${langInstruction}

${marketHint}

Hashtag rules:
- NO leading '#' character (we add it client-side)
- No spaces — use camelCase or snake_case (yearOpener, son_dakika)
- No year ranges (2025-2026 ❌, sezon2026 ✅)
- Prefer single words over phrases

Respond ONLY with JSON.`;

  const user = `Video title: "${videoTitle}"
Content type: ${contentType}
Clip summary: ${clipTranscript.slice(0, 300)}

Produce 15–20 hashtags. Mix: 5 niche (small reach), 7 medium, 5 broad.

JSON only:
{
  "hashtags": [
    { "tag": "exampletag", "category": "broad", "estimated_reach": "500M+" }
  ]
}`;

  const raw = await askHaiku(system, user);
  return hashtagSchema.parse(JSON.parse(extractJson(raw)));
}

// ---------------------------------------------------------------------------
// Per-clip orchestrator
// ---------------------------------------------------------------------------

interface ClipWithContext {
  id: string;
  startTime: number;
  endTime: number;
  hook: Record<string, unknown> | null;
  projectTitle: string;
  transcriptSegments: Array<{ start: number; end: number; text: string }>;
  /** Per-project output language for AI text generation. */
  outputLang: OutputLang;
}

function getClipTranscript(clip: ClipWithContext): string {
  // Priority 1: excerpt stored by selectSegments
  if (clip.hook?.excerpt && typeof clip.hook.excerpt === "string") {
    return clip.hook.excerpt;
  }

  // Priority 2: filter project transcript segments by clip time window
  const relevant = clip.transcriptSegments.filter(
    (s) => s.start >= clip.startTime - 1 && s.end <= clip.endTime + 1
  );
  if (relevant.length > 0) {
    return relevant.map((s) => s.text).join(" ");
  }

  return "(transcript not available)";
}

function getContentType(clip: ClipWithContext): string {
  return (clip.hook?.content_type as string | undefined) ?? "educational";
}

/**
 * Pre-translate the source transcript into the project's chosen output
 * language before content generation. Forces every downstream LLM call to
 * see in-language input — without this gpt-4o anchors to the source
 * transcript's language and produces output in that language despite
 * instructions. Skips when source already matches target (heuristic).
 *
 * Cheap (~$0.0003 per clip).
 */
async function ensureLanguageContext(text: string, targetLang: OutputLang): Promise<string> {
  if (targetLang === "auto") return text; // match-source mode → no translation

  const looksTurkish = looksLikeTurkish(text);
  const looksEnglish = looksLikeEnglish(text);

  // Skip translation if text already looks like target language
  if (targetLang === "tr" && looksTurkish) return text;
  if (targetLang === "en" && looksEnglish && !looksTurkish) return text;

  const systemMap: Record<"tr" | "en", string> = {
    tr:
      "Sen profesyonel bir Türkçe çevirmensin. Sana verilen metni doğal, akıcı Türkçe'ye çevir. " +
      "Sadece çevirilen metni döndür, başka hiçbir şey yazma. Markaları, oyuncu isimlerini koru.",
    en:
      "You are a professional translator. Translate the given text into natural, fluent English. " +
      "Return ONLY the translated text. Keep brand names and proper nouns intact.",
  };

  const response = await openai().chat.completions.create({
    model: "gpt-4o-mini",
    max_tokens: 400,
    temperature: 0.3,
    messages: [
      { role: "system", content: systemMap[targetLang] },
      { role: "user", content: text },
    ],
  });
  return response.choices[0].message.content?.trim() ?? text;
}

async function processClip(clip: ClipWithContext): Promise<void> {
  const rawTranscript = getClipTranscript(clip);
  // Pre-translate so all downstream prompts work in target-language context.
  // Avoids gpt-4o "anchor to source language" failure mode.
  const transcript = await ensureLanguageContext(rawTranscript, clip.outputLang);
  const contentType = getContentType(clip);
  const title = clip.projectTitle;

  // All 3 generations run in parallel. Each receives the project's output
  // language so the prompts adapt to tr/en/auto consistently.
  const [captionResult, hookResult, hashtagResult] = await Promise.all([
    generateCaption(transcript, contentType, title, clip.outputLang),
    generateHook(transcript, contentType, title, clip.outputLang),
    generateHashtags(transcript, contentType, title, clip.outputLang),
  ]);

  // Merge new hook data with existing metadata (preserve excerpt/viral_reason)
  const mergedHook: Record<string, unknown> = {
    ...(clip.hook ?? {}),
    hooks: hookResult.hooks,
  };

  // Extract tag strings for the String[] field
  const hashtagStrings = hashtagResult.hashtags.map((h) => h.tag);

  await prisma.clip.update({
    where: { id: clip.id },
    data: {
      caption: captionResult as object,
      hook: mergedHook as object,
      hashtags: hashtagStrings,
      // Set title from TikTok caption (most concise)
      title: captionResult.tiktok.replace(/[^\w\s.,!?'-]/g, "").slice(0, 100),
    },
  });
}

// ---------------------------------------------------------------------------
// Simple concurrency limiter
// ---------------------------------------------------------------------------

function createSemaphore(limit: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    await new Promise<void>((resolve) => {
      if (active < limit) { active++; resolve(); }
      else queue.push(() => { active++; resolve(); });
    });
    try { return await fn(); }
    finally { active--; queue.shift()?.(); }
  };
}

// ---------------------------------------------------------------------------
// Main job handler
// ---------------------------------------------------------------------------

export async function runGenerateContentJob(
  job: Job<ContentGenerationJobData>
): Promise<void> {
  const { projectId, userId: _userId, clipIds } = job.data;

  // ── 1. Fetch project + clips ─────────────────────────────────────────
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { title: true, transcript: true, outputLanguage: true, subtitleStyle: true },
  });
  // Normalise output language (DB stores string; cast to enum)
  const outputLang: OutputLang =
    project.outputLanguage === "en" ? "en" :
    project.outputLanguage === "auto" ? "auto" :
    "tr"; // default and fallback

  const transcriptSegments: ClipWithContext["transcriptSegments"] = (() => {
    const t = project.transcript as
      | { segments?: Array<{ start: number; end: number; text: string }> }
      | null;
    return t?.segments ?? [];
  })();

  const whereClause = {
    projectId,
    status: { in: ["READY" as const] },
    ...(clipIds?.length ? { id: { in: clipIds } } : {}),
  };

  const clips = await prisma.clip.findMany({
    where: whereClause,
    select: {
      id: true,
      startTime: true,
      endTime: true,
      hook: true,
    },
    orderBy: { startTime: "asc" },
  });

  if (clips.length === 0) {
    console.warn(`[generateContent] No READY clips found for project ${projectId}`);
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "COMPLETED", progress: 100 },
    });
    return;
  }

  await prisma.project.update({
    where: { id: projectId },
    data: { status: "GENERATING", progress: 72 },
  });
  await job.updateProgress(72);

  // ── 2. Process clips with bounded concurrency ────────────────────────
  const semaphore = createSemaphore(CLIP_CONCURRENCY);

  const clipsWithContext: ClipWithContext[] = clips.map((c) => ({
    id: c.id,
    startTime: c.startTime,
    endTime: c.endTime,
    hook: c.hook as Record<string, unknown> | null,
    projectTitle: project.title ?? "Video",
    outputLang,
    transcriptSegments,
  }));

  let done = 0;
  const total = clipsWithContext.length;

  const results = await Promise.allSettled(
    clipsWithContext.map((clip) =>
      semaphore(async () => {
        await processClip(clip);
        done++;
        // Progress: 72% → 95% spread across clips
        const pct = 72 + Math.round((done / total) * 23);
        await job.updateProgress(pct).catch(() => null);
      })
    )
  );

  // ── 3. Log failures (don't block completion) ─────────────────────────
  let successCount = 0;
  for (let i = 0; i < results.length; i++) {
    if (results[i].status === "fulfilled") {
      successCount++;
    } else {
      const reason = (results[i] as PromiseRejectedResult).reason;
      console.error(
        `[generateContent] Clip ${clipsWithContext[i].id} content generation failed:`,
        reason instanceof Error ? reason.message : reason
      );
    }
  }

  console.log(
    `[generateContent] Project ${projectId}: ${successCount}/${total} clips had content generated`
  );

  // ── 4. Increment credits + finalise project ───────────────────────────
  await Promise.all([
    prisma.user.update({
      where: { id: _userId },
      data: { creditsUsed: { increment: 1 } },
    }),
    prisma.usageLog.create({
      data: {
        userId: _userId,
        action: "generate_content",
        creditsUsed: 1,
        metadata: {
          projectId,
          clipsProcessed: successCount,
          clipsFailed: total - successCount,
        } as object,
      },
    }),
    prisma.project.update({
      where: { id: projectId },
      data: { status: "COMPLETED", progress: 100 },
    }),
  ]);

  await job.updateProgress(100);

  // ── 4b. Embed each ready clip for similar-clip semantic search ────────
  // Fire-and-forget; failure here doesn't break the user-visible pipeline.
  // Worker stays alive long enough on Railway (no Vercel edge timeout) so
  // this is fine to await *inside* but with a Promise.allSettled.
  try {
    const readyClips = await prisma.clip.findMany({
      where: { projectId, status: "READY" },
      select: { id: true },
    });
    const { embedClip } = await import("@/lib/embeddings");
    const results = await Promise.allSettled(
      readyClips.map((c) => embedClip(c.id))
    );
    const okCount = results.filter(
      (r) => r.status === "fulfilled" && r.value === true
    ).length;
    console.log(
      `[generateContent] Embedded ${okCount}/${readyClips.length} clips for project ${projectId}`
    );
  } catch (err) {
    console.warn(
      `[generateContent] Embedding step failed for project ${projectId}:`,
      err instanceof Error ? err.message : err
    );
  }

  // ── 5. Auto-enqueue subtitle burn-in for each clip ───────────────────
  // Subtitles run AFTER the project is COMPLETED so the user sees clips
  // immediately. Each burnSubtitles job produces a `_subtitled.mp4` variant
  // and stores its key on the Clip row. Non-blocking — if a job fails the
  // clip still has its clean version.
  //
  // User can pick the style at upload time (project.subtitleStyle):
  //   "tiktok" | "bold" | "minimal" → burn with that style
  //   "none"   → skip subtitle generation entirely
  const projectSubtitleStyle = (project as { subtitleStyle?: string }).subtitleStyle ?? "tiktok";

  if (projectSubtitleStyle === "none") {
    console.log(`[generateContent] Project ${projectId} → COMPLETED. Subtitle skipped (user opted out).`);
    return;
  }

  // Type guard — only valid SubtitleStyle values reach the queue.
  const validStyle: "tiktok" | "bold" | "minimal" =
    projectSubtitleStyle === "bold" ? "bold" :
    projectSubtitleStyle === "minimal" ? "minimal" :
    "tiktok";

  const completedClips = await prisma.clip.findMany({
    where: { projectId, status: "READY" },
    select: { id: true, hook: true },
  });

  for (const clip of completedClips) {
    // Pull the strongest hook from the generated `hooks` array
    const hookData = clip.hook as { hooks?: Array<{ text: string; strength: number }> } | null;
    const topHook = hookData?.hooks
      ? [...hookData.hooks].sort((a, b) => (b.strength ?? 0) - (a.strength ?? 0))[0]
      : null;

    await burnSubtitlesQueue.add(
      `subtitle-${clip.id}`,
      {
        clipId: clip.id,
        projectId,
        userId: _userId,
        hookText: topHook?.text ?? "",
        subtitleStyle: validStyle,
      },
      {
        attempts: 2,
        backoff: { type: "exponential", delay: 5000 },
        removeOnComplete: true,
        removeOnFail: 100,
      }
    );
  }

  console.log(
    `[generateContent] Project ${projectId} → COMPLETED. ${completedClips.length} subtitle burn jobs enqueued.`
  );
}
