/**
 * POST /api/director
 *
 * AI Director — given a topic + niche + target duration, return a complete
 * shoot-ready video plan: script, shot list, VO, B-roll keywords, music mood.
 *
 * Body:
 *   {
 *     topic: string (5-300),
 *     niche?: string (max 120),
 *     durationSec?: 15 | 30 | 60   // default 30
 *     outputLanguage?: "tr" | "en" // default "tr"
 *   }
 *
 * Auth: signed-in user. Costs 1 credit per call (this is heavy — gpt-4o + long
 * output). Rate limit: 10 / hr / user.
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

const CREDIT_COST = 1;

const bodySchema = z.object({
  topic: z.string().min(5).max(300),
  niche: z.string().max(120).optional(),
  durationSec: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
  outputLanguage: z.enum(["tr", "en"]).default("tr"),
});

interface SceneOut {
  timeRange: string;
  shot: string;
  vo: string;
  subtitle: string;
  brollKeywords: string[];
}

export interface DirectorPlan {
  title: string;
  logline: string;
  hook: string;
  scenes: SceneOut[];
  musicMood: string;
  musicBpmRange: [number, number];
  caption: string;
  hashtags: string[];
  cta: string;
  durationSec: number;
}

const VALID_MOODS = [
  "energetic",
  "reflective",
  "comedic",
  "dramatic",
  "educational",
  "lifestyle",
];

function parseJson(raw: string): unknown {
  try {
    return JSON.parse(
      raw
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim()
    );
  } catch {
    return null;
  }
}

function sanitize(parsed: unknown, fallbackDuration: number): DirectorPlan | null {
  if (!parsed || typeof parsed !== "object") return null;
  const r = parsed as Record<string, unknown>;

  const scenesRaw = Array.isArray(r.scenes) ? (r.scenes as unknown[]) : [];
  const scenes: SceneOut[] = scenesRaw
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => ({
      timeRange: typeof s.timeRange === "string" ? s.timeRange.slice(0, 24) : "",
      shot: typeof s.shot === "string" ? s.shot.slice(0, 240) : "",
      vo: typeof s.vo === "string" ? s.vo.slice(0, 400) : "",
      subtitle: typeof s.subtitle === "string" ? s.subtitle.slice(0, 120) : "",
      brollKeywords: Array.isArray(s.brollKeywords)
        ? (s.brollKeywords as unknown[])
            .filter((k): k is string => typeof k === "string")
            .slice(0, 4)
        : [],
    }))
    .filter((s) => s.shot.length > 0 || s.vo.length > 0)
    .slice(0, 8);

  if (scenes.length < 3) return null;

  const hashtagsRaw = Array.isArray(r.hashtags) ? (r.hashtags as unknown[]) : [];
  const hashtags = hashtagsRaw
    .filter((h): h is string => typeof h === "string")
    .map((h) => h.replace(/^#+/, "").trim())
    .filter(Boolean)
    .slice(0, 10);

  const bpmRaw = r.musicBpmRange;
  const bpm: [number, number] =
    Array.isArray(bpmRaw) &&
    bpmRaw.length === 2 &&
    typeof bpmRaw[0] === "number" &&
    typeof bpmRaw[1] === "number"
      ? [bpmRaw[0], bpmRaw[1]]
      : [90, 120];

  const moodRaw = typeof r.musicMood === "string" ? r.musicMood.toLowerCase() : "";
  const mood = VALID_MOODS.includes(moodRaw) ? moodRaw : "lifestyle";

  return {
    title: typeof r.title === "string" ? r.title.slice(0, 100) : "",
    logline: typeof r.logline === "string" ? r.logline.slice(0, 200) : "",
    hook: typeof r.hook === "string" ? r.hook.slice(0, 300) : "",
    scenes,
    musicMood: mood,
    musicBpmRange: bpm,
    caption: typeof r.caption === "string" ? r.caption.slice(0, 600) : "",
    hashtags,
    cta: typeof r.cta === "string" ? r.cta.slice(0, 120) : "",
    durationSec:
      typeof r.durationSec === "number"
        ? Math.max(10, Math.min(90, Math.round(r.durationSec)))
        : fallbackDuration,
  };
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`director:${authUser.id}`, 10, 3600);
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

  // Credit gate
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { creditsUsed: true, creditsLimit: true, brandName: true },
  });
  if (!user || user.creditsUsed + CREDIT_COST > user.creditsLimit) {
    return NextResponse.json(
      errorResponse("Kredi yetersiz. Plan yükselt."),
      { status: 402, headers: rateLimitHeaders(rl) }
    );
  }

  const niche =
    parsed.data.niche ?? user.brandName ?? "content creator";

  const userMsg = `KONU: ${parsed.data.topic}
NICHE: ${niche}
HEDEF SÜRE: ${parsed.data.durationSec} saniye
ÇIKTI DİLİ: ${parsed.data.outputLanguage}

Bu konuyu bu niche için ${parsed.data.durationSec} saniyelik shoot-ready bir video planına çevir. JSON döndür.`;

  const prompt = getPrompt("aiDirector", { userId: authUser.id });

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
    const plan = sanitize(parsedJson, parsed.data.durationSec);

    if (!plan) {
      log.warn("director.invalid_output", { userId: authUser.id });
      return NextResponse.json(
        errorResponse("AI çıktısı geçersiz, tekrar dene."),
        { status: 502, headers: rateLimitHeaders(rl) }
      );
    }

    // Charge credit + log
    await prisma.$transaction([
      prisma.user.update({
        where: { id: authUser.id },
        data: { creditsUsed: { increment: CREDIT_COST } },
      }),
      prisma.usageLog.create({
        data: {
          userId: authUser.id,
          action: "ai_director",
          creditsUsed: CREDIT_COST,
          metadata: {
            topic: parsed.data.topic.slice(0, 60),
            durationSec: plan.durationSec,
            promptVersion: prompt.version,
          } as object,
        },
      }),
    ]);

    log.info("director.success", {
      userId: authUser.id,
      promptVersion: prompt.version,
      durationSec: plan.durationSec,
      scenes: plan.scenes.length,
    });

    return NextResponse.json(
      successResponse({ plan, promptVersion: prompt.version }),
      { headers: rateLimitHeaders(rl) }
    );
  } catch (err) {
    log.error("director.openai_failed", err, { userId: authUser.id });
    return NextResponse.json(
      errorResponse("AI üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }
}
