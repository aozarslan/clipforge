/**
 * POST /api/comments/draft
 *
 * Gelen yorum metnine 3 farklı tarzda yanıt taslağı + duygu analizi.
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
  comment: z.string().trim().min(2).max(800),
  context: z.string().trim().max(400).optional(),
});

type Style = "friendly" | "professional" | "witty";
type Sentiment = "positive" | "neutral" | "negative" | "spam";

interface Reply {
  style: Style;
  text: string;
}

function parseJson(raw: string) {
  try {
    return JSON.parse(raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim());
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });

  const rl = await rateLimit(`comments:draft:${authUser.id}`, 60, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek"), { status: 429, headers: rateLimitHeaders(rl) });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  const prompt = getPrompt("commentDrafter", { userId: authUser.id });
  let sentiment: Sentiment = "neutral";
  let replies: Reply[] = [];

  const userMsg = `Yorum: "${body.comment}"
${body.context ? `\nKlip bağlamı: ${body.context}` : ""}

3 farklı tarzda yanıt taslağı + duygu analizi üret. JSON.`;

  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [{ role: "system", content: prompt.system }, { role: "user", content: userMsg }],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseJson(raw);
    if (parsed) {
      const s = typeof parsed.sentiment === "string" ? parsed.sentiment.toLowerCase() : "";
      if (["positive", "neutral", "negative", "spam"].includes(s)) sentiment = s as Sentiment;
      if (Array.isArray(parsed.replies)) {
        for (const r of parsed.replies.slice(0, 3)) {
          if (!r || typeof r !== "object") continue;
          const o = r as Record<string, unknown>;
          const style = typeof o.style === "string" ? o.style.toLowerCase() : "";
          const text = typeof o.text === "string" ? o.text.trim().slice(0, 500) : "";
          if (!text) continue;
          replies.push({
            style: (["friendly", "professional", "witty"].includes(style) ? style : "friendly") as Style,
            text,
          });
        }
      }
    }
  } catch (err) {
    log.error("comments.draft.failed", err, { userId: authUser.id });
    return NextResponse.json(errorResponse("AI üretemedi"), { status: 502, headers: rateLimitHeaders(rl) });
  }

  if (replies.length === 0) {
    return NextResponse.json(errorResponse("Yanıt üretilemedi"), { status: 502, headers: rateLimitHeaders(rl) });
  }

  return NextResponse.json(
    successResponse({ sentiment, replies, promptVersion: prompt.version }),
    { headers: rateLimitHeaders(rl) }
  );
}
