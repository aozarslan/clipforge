/**
 * POST /api/trends/instant-clip
 *
 * Takes a trend topic + the user's niche and returns a 30-second
 * shoot-ready clip plan: 3 hook variants, scene-by-scene script, caption,
 * hashtags, and a recommended primary hook.
 *
 * Body:
 *   {
 *     trendTopic: string,        // "audio name", "challenge name", "topic"
 *     trendDescription?: string, // optional 1-2 sentence context
 *     userNiche?: string,        // "B2B SaaS founder", "yemek vloggeri" — defaults to user's brandName
 *     outputLanguage?: "tr"|"en" // defaults to "tr"
 *   }
 *
 * Auth: signed-in user. Rate limit: 20 / hr (this is a creative endpoint,
 * users will explore multiple trends per session).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { getPrompt } from "@/lib/prompts";
import { log } from "@/lib/logger";

const bodySchema = z.object({
  trendTopic: z.string().min(2).max(200),
  trendDescription: z.string().max(500).optional(),
  userNiche: z.string().max(120).optional(),
  outputLanguage: z.enum(["tr", "en"]).default("tr"),
});

interface SceneOut {
  timeRange: string;
  action: string;
  vo: string;
}

interface HookOut {
  text: string;
  pattern: string;
}

interface InstantClipResponse {
  bridge: string;
  hooks: HookOut[];
  scenes: SceneOut[];
  caption: string;
  hashtags: string[];
  primaryHookIndex: number;
  primaryHookReason: string;
}

function parseJson(raw: string): InstantClipResponse | null {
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

function sanitize(parsed: unknown): InstantClipResponse | null {
  if (!parsed || typeof parsed !== "object") return null;
  const r = parsed as Record<string, unknown>;

  const hooksRaw = Array.isArray(r.hooks) ? (r.hooks as unknown[]) : [];
  const hooks: HookOut[] = hooksRaw
    .filter((h): h is Record<string, unknown> => !!h && typeof h === "object")
    .map((h) => ({
      text: typeof h.text === "string" ? h.text.slice(0, 240) : "",
      pattern: typeof h.pattern === "string" ? h.pattern : "personal",
    }))
    .filter((h) => h.text.length > 0)
    .slice(0, 5);

  const scenesRaw = Array.isArray(r.scenes) ? (r.scenes as unknown[]) : [];
  const scenes: SceneOut[] = scenesRaw
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => ({
      timeRange: typeof s.timeRange === "string" ? s.timeRange.slice(0, 24) : "",
      action: typeof s.action === "string" ? s.action.slice(0, 300) : "",
      vo: typeof s.vo === "string" ? s.vo.slice(0, 400) : "",
    }))
    .filter((s) => s.action.length > 0 || s.vo.length > 0)
    .slice(0, 6);

  if (hooks.length < 2 || scenes.length < 2) return null;

  const hashtagsRaw = Array.isArray(r.hashtags) ? (r.hashtags as unknown[]) : [];
  const hashtags = hashtagsRaw
    .filter((h): h is string => typeof h === "string")
    .map((h) => h.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 10);

  return {
    bridge: typeof r.bridge === "string" ? r.bridge.slice(0, 300) : "",
    hooks,
    scenes,
    caption: typeof r.caption === "string" ? r.caption.slice(0, 600) : "",
    hashtags,
    primaryHookIndex:
      typeof r.primaryHookIndex === "number"
        ? Math.max(0, Math.min(hooks.length - 1, Math.round(r.primaryHookIndex)))
        : 0,
    primaryHookReason:
      typeof r.primaryHookReason === "string"
        ? r.primaryHookReason.slice(0, 240)
        : "",
  };
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`instant-clip:${authUser.id}`, 20, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz veri"), { status: 400 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { brandName: true },
  });

  const niche =
    parsed.data.userNiche ?? dbUser?.brandName ?? "content creator";

  const userMsg = `Trend konusu: ${parsed.data.trendTopic}
${parsed.data.trendDescription ? `Detay: ${parsed.data.trendDescription}\n` : ""}Kullanıcı niche'i: ${niche}
Çıktı dili: ${parsed.data.outputLanguage}

Yukarıdaki trend'i bu niche'e bağlayan, 30 saniyelik shoot-ready bir klip planı JSON olarak üret.`;

  const prompt = getPrompt("instantClipFromTrend", {
    userId: authUser.id,
  });

  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: userMsg },
      ],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format:
        prompt.responseFormat === "json_object"
          ? { type: "json_object" }
          : undefined,
    });

    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsedJson = parseJson(raw);
    const sanitized = parsedJson ? sanitize(parsedJson) : null;

    if (!sanitized) {
      log.warn("instant-clip.invalid_output", { userId: authUser.id });
      return NextResponse.json(
        errorResponse("AI çıktısı geçersiz, tekrar dene."),
        { status: 502, headers: rateLimitHeaders(rl) }
      );
    }

    log.info("instant-clip.success", {
      userId: authUser.id,
      promptVersion: prompt.version,
      trendTopic: parsed.data.trendTopic.slice(0, 40),
    });

    return NextResponse.json(
      successResponse({
        plan: sanitized,
        promptVersion: prompt.version,
      }),
      { headers: rateLimitHeaders(rl) }
    );
  } catch (err) {
    log.error("instant-clip.openai_failed", err, { userId: authUser.id });
    return NextResponse.json(
      errorResponse("AI üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }
}
