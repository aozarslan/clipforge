/**
 * POST /api/clips/[id]/hook-variants
 *
 * Hook A/B Lab — clip için 5 farklı hook variant'ı üretir, her birine viral
 * skor + viral pattern etiketi ekler.
 *
 * Kullanıcı en sevdiğini "Bunu birincil yap" butonu ile primary hook olarak
 * kaydeder. Hangi variant'ı seçtiği telemetry'ye yazılır → prompt versioning
 * sistemi hangi variant pattern'inin gerçek kullanıcı tercihi olduğunu öğrenir.
 *
 * Auth: clip sahibi.
 * Rate limit: 30 / 10dk / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { getPrompt } from "@/lib/prompts";

type Params = { params: Promise<{ id: string }> };

type HookPattern =
  | "curiosity_gap"
  | "loss_aversion"
  | "pattern_interrupt"
  | "iddia_test"
  | "personal_revelation";

interface HookVariant {
  text: string;
  pattern: HookPattern;
  viralScore: number;
  reasoning: string;
}

interface AIResponse {
  variants?: unknown[];
}

const VALID_PATTERNS: HookPattern[] = [
  "curiosity_gap",
  "loss_aversion",
  "pattern_interrupt",
  "iddia_test",
  "personal_revelation",
];

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

function sanitizeVariants(raw: unknown[]): HookVariant[] {
  const out: HookVariant[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 240) : "";
    const pattern = typeof r.pattern === "string" ? r.pattern.toLowerCase() : "";
    const viralScore =
      typeof r.viralScore === "number" ? Math.max(0, Math.min(100, Math.round(r.viralScore))) : 50;
    const reasoning =
      typeof r.reasoning === "string" ? r.reasoning.trim().slice(0, 200) : "";

    if (!text) continue;
    out.push({
      text,
      pattern: (VALID_PATTERNS as readonly string[]).includes(pattern)
        ? (pattern as HookPattern)
        : "personal_revelation",
      viralScore,
      reasoning,
    });
  }
  return out;
}

function parseJson(raw: string): AIResponse | null {
  try {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

export async function POST(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  // Rate limit
  const rl = await rateLimit(`hook-variants:${authUser.id}`, 30, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Birkaç dakika bekle."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  // Fetch clip + verify ownership
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      viralScore: true,
      duration: true,
      hashtags: true,
      project: { select: { userId: true, id: true, outputLanguage: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const captionText = extractText(clip.caption);
  const currentHook = extractText(clip.hook);
  const lang = clip.project.outputLanguage ?? "tr";

  // Build user-facing context message
  const userMsg = `Klip bilgisi:
- Başlık: ${clip.title ?? "(yok)"}
- Mevcut hook: ${currentHook || "(yok)"}
- Caption: ${captionText.slice(0, 300) || "(yok)"}
- AI viral skor: ${clip.viralScore ?? "?"}/100
- Süre: ${Math.round(clip.duration)}s
- Hashtag'ler: ${clip.hashtags.slice(0, 5).join(", ") || "(yok)"}
- Dil: ${lang}

Yukarıdaki klibe yönelik 5 farklı HOOK varyantı üret, JSON döndür.`;

  // Get versioned prompt (registry + A/B bucketing)
  const prompt = getPrompt("hookVariants", {
    userId: authUser.id,
    clipId,
    projectId: clip.project.id,
  });

  let result: HookVariant[] = [];
  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: userMsg },
      ],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: prompt.responseFormat === "json_object" ? { type: "json_object" } : undefined,
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseJson(raw);
    if (parsed?.variants && Array.isArray(parsed.variants)) {
      result = sanitizeVariants(parsed.variants);
    }
  } catch (err) {
    log.error("hook-variants.openai_failed", err, {
      userId: authUser.id,
      clipId,
      promptVersion: prompt.version,
    });
    return NextResponse.json(
      errorResponse("AI variant üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  if (result.length < 3) {
    log.warn("hook-variants.invalid_output", {
      userId: authUser.id,
      clipId,
      count: result.length,
    });
    return NextResponse.json(
      errorResponse("AI yeterli variant üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  // Sort by AI's score descending
  result.sort((a, b) => b.viralScore - a.viralScore);

  log.info("hook-variants.success", {
    userId: authUser.id,
    clipId,
    promptVersion: prompt.version,
    count: result.length,
  });

  return NextResponse.json(
    successResponse({
      variants: result,
      currentHook,
      promptVersion: prompt.version,
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
