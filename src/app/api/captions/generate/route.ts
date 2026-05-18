/**
 * POST /api/captions/generate
 *
 * Caption Studio — tek konu için 6 farklı tonda caption variant'ı.
 * Rate limit: 20/10dk/user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { getPrompt } from "@/lib/prompts";

const bodySchema = z.object({
  topic: z.string().trim().min(5).max(500),
});

type Tone = "viral" | "storytelling" | "educational" | "provocative" | "humor" | "business";
const VALID_TONES: Tone[] = [
  "viral", "storytelling", "educational", "provocative", "humor", "business",
];

interface CaptionVariant {
  tone: Tone;
  text: string;
  viralScore: number;
  audience: string;
}

function parseJson(raw: string): Record<string, unknown> | null {
  try {
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

function sanitize(raw: unknown[]): CaptionVariant[] {
  const out: CaptionVariant[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const tone = typeof r.tone === "string" ? r.tone.toLowerCase() : "";
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 500) : "";
    const viralScore = typeof r.viralScore === "number"
      ? Math.max(0, Math.min(100, Math.round(r.viralScore)))
      : 50;
    const audience = typeof r.audience === "string" ? r.audience.trim().slice(0, 80) : "";
    if (!text) continue;
    out.push({
      tone: (VALID_TONES as readonly string[]).includes(tone) ? tone as Tone : "viral",
      text,
      viralScore,
      audience,
    });
  }
  return out;
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`captions:gen:${authUser.id}`, 20, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Birkaç dakika bekle."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  const prompt = getPrompt("captionStudio", { userId: authUser.id });
  let result: CaptionVariant[] = [];

  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: `Konu: ${body.topic}` },
      ],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: prompt.responseFormat === "json_object" ? { type: "json_object" } : undefined,
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseJson(raw);
    if (parsed && Array.isArray(parsed.variants)) {
      result = sanitize(parsed.variants);
    }
  } catch (err) {
    log.error("captions.openai_failed", err, { userId: authUser.id });
    return NextResponse.json(
      errorResponse("AI caption üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  if (result.length < 3) {
    return NextResponse.json(
      errorResponse("Yeterli variant üretilemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  result.sort((a, b) => b.viralScore - a.viralScore);

  return NextResponse.json(
    successResponse({ variants: result, promptVersion: prompt.version }),
    { headers: rateLimitHeaders(rl) }
  );
}
