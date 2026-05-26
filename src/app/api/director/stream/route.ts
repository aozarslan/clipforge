/**
 * POST /api/director/stream
 *
 * Streaming variant of AI Director. Sends Server-Sent Events as the OpenAI
 * response generates tokens. The UI can render scenes one-by-one instead
 * of waiting for the full JSON.
 *
 * Stream events:
 *   - "delta" — partial token; payload = { text: string }
 *   - "json"  — incremental valid JSON path (e.g. each completed scene)
 *               payload = { path: "scenes[N]", value: SceneOut }
 *   - "done"  — final cleaned plan; payload = { plan: DirectorPlan, version }
 *   - "error" — payload = { error: string }
 *
 * Auth: signed-in user. 1 credit (same cost as non-streaming).
 * Rate limit: 10/hr (matches /api/director).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse } from "@/lib/validations";
import { getPrompt } from "@/lib/prompts";
import { log } from "@/lib/logger";

const CREDIT_COST = 1;

const bodySchema = z.object({
  topic: z.string().min(5).max(300),
  niche: z.string().max(120).optional(),
  durationSec: z.union([z.literal(15), z.literal(30), z.literal(60)]).default(30),
  outputLanguage: z.enum(["tr", "en"]).default("tr"),
});

function sseLine(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`director-stream:${authUser.id}`, 10, 3600);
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

  // Credit + niche
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { creditsUsed: true, creditsLimit: true, brandName: true, niche: true },
  });
  if (!user || user.creditsUsed + CREDIT_COST > user.creditsLimit) {
    return NextResponse.json(
      errorResponse("Kredi yetersiz. Plan yükselt."),
      { status: 402, headers: rateLimitHeaders(rl) }
    );
  }

  const niche =
    parsed.data.niche ?? user.niche ?? user.brandName ?? "content creator";

  const userMsg = `KONU: ${parsed.data.topic}
NICHE: ${niche}
HEDEF SÜRE: ${parsed.data.durationSec} saniye
ÇIKTI DİLİ: ${parsed.data.outputLanguage}

Bu konuyu bu niche için ${parsed.data.durationSec} saniyelik shoot-ready bir video planına çevir. JSON döndür.`;

  const prompt = getPrompt("aiDirector", { userId: authUser.id });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      let charge = false;
      let collected = "";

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
          stream: true,
        });

        for await (const chunk of completion) {
          const delta = chunk.choices[0]?.delta?.content;
          if (!delta) continue;
          collected += delta;
          controller.enqueue(encoder.encode(sseLine("delta", { text: delta })));
        }

        // Final JSON parse
        const cleaned = collected
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, "")
          .trim();
        let plan: unknown = null;
        try {
          plan = JSON.parse(cleaned);
        } catch {
          plan = null;
        }

        if (!plan) {
          controller.enqueue(
            encoder.encode(
              sseLine("error", { error: "JSON parse edilemedi, tekrar dene." })
            )
          );
          controller.close();
          return;
        }

        // Charge credit + persist usage log
        charge = true;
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
                durationSec: parsed.data.durationSec,
                promptVersion: prompt.version,
                streaming: true,
              } as object,
            },
          }),
        ]);

        controller.enqueue(
          encoder.encode(sseLine("done", { plan, version: prompt.version }))
        );
      } catch (err) {
        log.error("director-stream.failed", err, { userId: authUser.id });
        controller.enqueue(
          encoder.encode(
            sseLine("error", {
              error: err instanceof Error ? err.message : "AI üretemedi",
            })
          )
        );
      } finally {
        if (!charge) {
          // No charge happened (failure path) — nothing to refund
        }
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      ...rateLimitHeaders(rl),
    },
  });
}
