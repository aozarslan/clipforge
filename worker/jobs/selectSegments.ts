// TEMPORARY: OpenAI fallback for testing without Anthropic credits
// TODO: Restore Anthropic Claude when ANTHROPIC_API_KEY is configured
// Original Claude implementation is preserved in git history (commit before this change)
// Production should use Claude Sonnet for better viral segment reasoning

import type { Job } from "bullmq";
// import Anthropic from "@anthropic-ai/sdk"; // TEMPORARILY DISABLED — restore when ANTHROPIC_API_KEY is available
import OpenAI from "openai";
import { z } from "zod";
import type { PlanType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { SelectSegmentsJobData } from "@/lib/queue";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

// const MODEL = "claude-sonnet-4-6"; // TEMPORARILY DISABLED
const MODEL = "gpt-4o"; // TEMPORARY: swap back to claude-sonnet-4-6

/** How many clips to request from Claude, per plan. */
const CLIP_COUNT_BY_PLAN: Record<PlanType, number> = {
  FREE: 3,
  STARTER: 8,
  PRO: 15,
  AGENCY: 15,
};

const CONTENT_TYPES = [
  "shocking_fact",
  "funny",
  "motivational",
  "educational",
  "controversial",
  "life_hack",
] as const;

type ContentType = (typeof CONTENT_TYPES)[number];

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

interface StoredTranscriptSegment {
  start: number;
  end: number;
  text: string;
}

interface StoredTranscript {
  segments: StoredTranscriptSegment[];
  fullText: string;
}

interface ValidatedSegment {
  start_time: number;
  end_time: number;
  transcript_excerpt: string;
  viral_reason: string;
  viral_score: number;
  content_type: ContentType;
}

// ---------------------------------------------------------------------------
// Zod schema for Claude's JSON response
// ---------------------------------------------------------------------------

const segmentSchema = z.object({
  start_time: z.number().min(0),
  end_time: z.number().min(0),
  transcript_excerpt: z.string().max(500),
  viral_reason: z.string().max(300),
  viral_score: z.number().int().min(1).max(100),
  content_type: z.enum(CONTENT_TYPES),
});

const claudeResponseSchema = z.object({
  segments: z.array(segmentSchema).min(1),
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Format transcript segments into a readable block for the Claude prompt. */
function formatTranscript(segments: StoredTranscriptSegment[]): string {
  return segments
    .map((s) => `[${s.start.toFixed(1)}s – ${s.end.toFixed(1)}s] ${s.text}`)
    .join("\n");
}

/**
 * Validates and sanitises segments returned by the AI:
 * - Duration must be 15–60 s
 * - Must fall within video duration
 * - No duplicates (remove if start_time is within 5 s of a prior segment)
 * - Cap to `maxCount` (plan-based) — keep highest viral_score
 * - Apply context buffer: expand segment by 2s before / 2s after to catch
 *   build-up and reaction around the peak moment. Clamped to video bounds
 *   and respects the 60s ceiling.
 */
function validateSegments(
  raw: ValidatedSegment[],
  videoDurationSec: number,
  maxCount: number
): ValidatedSegment[] {
  const MIN_DURATION = 15;
  const MAX_DURATION = 60;
  const BUFFER_BEFORE = 2; // seconds of build-up to keep
  const BUFFER_AFTER = 2;  // seconds of reaction to keep

  // Step 1: basic validity — duration + in-bounds
  const valid = raw.filter((seg) => {
    const dur = seg.end_time - seg.start_time;
    if (dur < MIN_DURATION || dur > MAX_DURATION) return false;
    if (seg.start_time < 0 || seg.end_time > videoDurationSec) return false;
    return true;
  });

  // Step 2: deduplicate — keep higher-scoring segment when starts overlap within 5 s
  const deduped: ValidatedSegment[] = [];
  for (const seg of valid.sort((a, b) => b.viral_score - a.viral_score)) {
    const overlaps = deduped.some(
      (kept) => Math.abs(kept.start_time - seg.start_time) < 5
    );
    if (!overlaps) deduped.push(seg);
  }

  // Step 3: ENFORCE max count by plan (keep top viral_score)
  const capped = deduped.slice(0, maxCount);

  // Step 4: apply safety buffer so peak moments aren't clipped at the boundary
  const buffered = capped.map((seg) => {
    const newStart = Math.max(0, seg.start_time - BUFFER_BEFORE);
    const newEnd = Math.min(videoDurationSec, seg.end_time + BUFFER_AFTER);
    // Respect the 60s ceiling — if buffer pushed us over, trim from the END
    // (we prefer keeping build-up over reaction, as build-up retains viewers)
    const cappedEnd = newEnd - newStart > MAX_DURATION ? newStart + MAX_DURATION : newEnd;
    return {
      ...seg,
      start_time: newStart,
      end_time: cappedEnd,
    };
  });

  return buffered.sort((a, b) => a.start_time - b.start_time);
}

/**
 * Extract JSON from the AI response — handles cases where the model adds
 * explanation text before or after the JSON block.
 */
function extractJson(raw: string): string {
  // Try a ```json … ``` code block first
  const codeBlock = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlock) return codeBlock[1].trim();

  // Fall back to the outermost { … }
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) return jsonMatch[0];

  throw new Error("AI response contained no parseable JSON");
}

// ---------------------------------------------------------------------------
// Main job handler
// ---------------------------------------------------------------------------

export async function runSelectSegmentsJob(
  job: Job<SelectSegmentsJobData>
): Promise<ValidatedSegment[]> {
  const { projectId, userId } = job.data;

  // ── 1. Fetch project + user ──────────────────────────────────────────────
  const [project, user] = await Promise.all([
    prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      select: {
        id: true,
        title: true,
        duration: true,
        language: true,
        transcript: true,
      },
    }),
    prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { plan: true },
    }),
  ]);

  if (!project.transcript) {
    throw new Error(`Project ${projectId} has no transcript — run transcription first.`);
  }

  if (!project.duration || project.duration < 1) {
    throw new Error(`Project ${projectId} has no valid duration.`);
  }

  const transcript = project.transcript as unknown as StoredTranscript;

  if (!transcript.segments || transcript.segments.length === 0) {
    throw new Error("Transcript segments array is empty.");
  }

  await job.updateProgress(35);

  // ── 2. Build prompts ─────────────────────────────────────────────────────
  const clipCount = CLIP_COUNT_BY_PLAN[user.plan];
  const formattedTranscript = formatTranscript(transcript.segments);

  const systemPrompt = `Sen elit bir viral content stratejistisin. TikTok, Reels, Shorts'ta milyonlarca \
view yapan kısa içerikleri analiz ettin ve hangi anların viral olduğunu biliyorsun.

GÖREVİN: Bir video transkriptinden viralleşme potansiyeli en yüksek anları (PEAK MOMENTS) seçmek.

PEAK MOMENT NEDİR? Aşağıdakilerden BİRİ veya DAHA FAZLASI:
- Gol, sayı, kazanma, kaybetme anı (spor)
- Şok edici açıklama, dramatik dönüş (talk show, röportaj)
- Komik punchline, beklenmedik espri (komedi, podcast)
- Güçlü duygu patlaması (ağlama, kahkaha, öfke)
- Net "öğreten" yumruk cümle (eğitim, life hack)
- Tartışmalı görüş veya cesur iddia (controversial take)
- "İşte bu yüzden..." gibi açıklama anları (insight reveal)

KRİTİK KURALLAR:

1. SEGMENT SÜRESİ: 15-45 saniye arası. İdeal: 20-30s.

2. BAĞLAM TAMPONUKLAMA (ÇOK ÖNEMLİ):
   - Peak moment'ten ÖNCE 2-4 saniye build-up bırak (anticipation, setup cümlesi)
   - Peak moment'ten SONRA 3-5 saniye reaction bırak (tepki, sonuç, "wow" anı)
   - Peak moment'ı segment'in DAKİKA OLARAK ORTASINA gelecek şekilde konumlandır
   - Asla peak'in HEMEN ÖNCESİNDE veya SONRASINDA kesme

3. KENDİ KENDİNE ANLAMLI: Segment, videonun başını izlemeyen biri için anlaşılır olmalı.

4. HOOK İLK 3 SANİYE: Segment'in ilk 3 saniyesi izleyiciyi "swipe" etmekten alıkoymalı (soru, çarpıcı cümle, görsel ipucu).

5. ÇAKIŞMA YOK: İki segment 5 saniyeden yakın başlamamalı.

YANIT FORMATI: SADECE JSON, başka hiçbir şey yok. Kod bloğu kullanma.`;

  const userPrompt = `VIDEO BAĞLAMI
- Başlık: ${project.title ?? "(başlıksız)"}
- Toplam süre: ${project.duration}s (${Math.floor(project.duration / 60)} dk)
- Dil: ${project.language ?? "tr"}

İSTENEN ÇIKTI: Tam olarak ${clipCount} adet en iyi segment. Daha fazla veya daha az değil.

TRANSKRİPT (zaman damgalı):
${formattedTranscript}

JSON ŞEMA:
{
  "segments": [
    {
      "start_time": number,    // Peak moment'in 2-4 sn ÖNCESİ
      "end_time": number,      // Peak moment'in 3-5 sn SONRASI
      "transcript_excerpt": "segment içindeki en çarpıcı 1-2 cümle (max 200 karakter)",
      "viral_reason": "neden bu an viral — peak moment tipini ve duygusunu açıkla (max 200 karakter)",
      "viral_score": number,   // 1-100, sadece gerçekten viral potansiyeli olanlara 80+ ver
      "content_type": "shocking_fact" | "funny" | "motivational" | "educational" | "controversial" | "life_hack"
    }
  ]
}

UYARI: viral_score'da seçici ol. Eğer transkriptte gerçekten ${clipCount} adet peak moment yoksa, daha az segment dön — boş skor şişirme yapma.`;

  // ── 3. Call GPT-4o (TEMPORARY — swap back to Claude Sonnet) ────────────
  await prisma.project.update({
    where: { id: projectId },
    data: { status: "ANALYZING", progress: 40 },
  });

  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

  let rawContent: string;
  try {
    const response = await client.chat.completions.create({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.7,
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error("OpenAI returned an empty response");
    }
    rawContent = content;
  } catch (err) {
    throw new Error(
      `OpenAI API call failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  await job.updateProgress(45);

  // ── 4. Parse + validate response ────────────────────────────────────────
  let parsed: z.infer<typeof claudeResponseSchema>;
  try {
    const jsonStr = extractJson(rawContent);
    parsed = claudeResponseSchema.parse(JSON.parse(jsonStr));
  } catch (err) {
    console.error("[selectSegments] Raw AI response:\n", rawContent);
    throw new Error(
      `Failed to parse AI segment selection: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const validSegments = validateSegments(parsed.segments, project.duration, clipCount);

  if (validSegments.length === 0) {
    throw new Error(
      `AI returned ${parsed.segments.length} segments but none passed validation ` +
        `(duration 15–60 s, within ${project.duration}s). Try a longer or more speech-dense video.`
    );
  }

  console.log(
    `[selectSegments] Project ${projectId}: ${parsed.segments.length} raw → ${validSegments.length} valid (plan cap: ${clipCount})`
  );

  // ── 5. Create Clip records in DB ─────────────────────────────────────────
  await prisma.clip.createMany({
    data: validSegments.map((seg) => ({
      projectId,
      startTime: seg.start_time,
      endTime: seg.end_time,
      duration: seg.end_time - seg.start_time,
      viralScore: seg.viral_score,
      status: "PENDING" as const,
      // Store rich metadata in hook field until content generation runs
      hook: {
        excerpt: seg.transcript_excerpt,
        viral_reason: seg.viral_reason,
        content_type: seg.content_type,
      } as object,
    })),
    skipDuplicates: true,
  });

  // ── 6. Update project progress ───────────────────────────────────────────
  await prisma.project.update({
    where: { id: projectId },
    data: { status: "CLIPPING", progress: 50 },
  });

  await job.updateProgress(50);

  return validSegments;
}
