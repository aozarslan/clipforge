/**
 * POST /api/clips/[id]/title-variants
 *
 * Title Optimizer — 5 farklı stratejiyle başlık varyantı üretir.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { getPrompt } from "@/lib/prompts";

type Params = { params: Promise<{ id: string }> };

type Strategy = "curiosity" | "list" | "bold_claim" | "personal" | "keyword";
const VALID: Strategy[] = ["curiosity", "list", "bold_claim", "personal", "keyword"];

interface Variant {
  strategy: Strategy;
  text: string;
  ctrScore: number;
  reasoning: string;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

function parseJson(raw: string) {
  try {
    return JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim());
  } catch {
    return null;
  }
}

function sanitize(raw: unknown[]): Variant[] {
  const out: Variant[] = [];
  for (const item of raw.slice(0, 5)) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const strategy = typeof r.strategy === "string" ? r.strategy.toLowerCase() : "";
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 100) : "";
    const ctrScore = typeof r.ctrScore === "number" ? Math.max(0, Math.min(100, Math.round(r.ctrScore))) : 50;
    const reasoning = typeof r.reasoning === "string" ? r.reasoning.trim().slice(0, 200) : "";
    if (!text) continue;
    out.push({
      strategy: (VALID as readonly string[]).includes(strategy) ? strategy as Strategy : "curiosity",
      text, ctrScore, reasoning,
    });
  }
  return out;
}

export async function POST(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });

  const rl = await rateLimit(`title-variants:${authUser.id}`, 30, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek"), { status: 429, headers: rateLimitHeaders(rl) });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      title: true, caption: true, hook: true, viralScore: true, duration: true,
      hashtags: true,
      project: { select: { userId: true, id: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const userMsg = `Klip:
- Mevcut başlık: ${clip.title ?? "(yok)"}
- Hook: ${extractText(clip.hook) || "(yok)"}
- Caption: ${extractText(clip.caption).slice(0, 200) || "(yok)"}
- Süre: ${Math.round(clip.duration)}s
- Hashtag'ler: ${clip.hashtags.slice(0, 5).join(", ")}

5 başlık varyantı üret, JSON döndür.`;

  const prompt = getPrompt("titleOptimizer", { userId: authUser.id, clipId, projectId: clip.project.id });

  let result: Variant[] = [];
  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [{ role: "system", content: prompt.system }, { role: "user", content: userMsg }],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: prompt.responseFormat === "json_object" ? { type: "json_object" } : undefined,
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseJson(raw);
    if (parsed?.variants && Array.isArray(parsed.variants)) result = sanitize(parsed.variants);
  } catch (err) {
    log.error("title-variants.failed", err, { userId: authUser.id, clipId });
    return NextResponse.json(errorResponse("AI üretemedi"), { status: 502, headers: rateLimitHeaders(rl) });
  }

  if (result.length < 3) {
    return NextResponse.json(errorResponse("Yeterli variant yok"), { status: 502, headers: rateLimitHeaders(rl) });
  }

  result.sort((a, b) => b.ctrScore - a.ctrScore);

  return NextResponse.json(
    successResponse({ variants: result, promptVersion: prompt.version }),
    { headers: rateLimitHeaders(rl) }
  );
}
