/**
 * POST /api/voiceover
 *
 * Synthesise a voice-over for arbitrary text. Used by the AI Script Writer
 * to let users hear their script and the Multi-aspect renderer to attach
 * narration to silent B-roll.
 *
 * Body: { text: string (max 4096), voice?: "tr-female" | "tr-male" | "en-female" | "en-male" }
 *
 * Response: audio/mpeg stream OR JSON error.
 *
 * Auth: signed-in user. Costs 1 credit per 500 characters (rounded up).
 * Rate limit: 30 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { synthesizeVoiceover } from "@/lib/voiceover";

const bodySchema = z.object({
  text: z.string().min(1).max(4096),
  voice: z.enum(["tr-female", "tr-male", "en-female", "en-male"]).optional(),
  language: z.enum(["tr", "en"]).optional(),
});

function creditsFor(text: string): number {
  return Math.max(1, Math.ceil(text.length / 500));
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`voiceover:${authUser.id}`, 30, 3600);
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
    return NextResponse.json(errorResponse("Geçersiz body"), { status: 400 });
  }

  const cost = creditsFor(parsed.data.text);

  // Credits gate
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { creditsUsed: true, creditsLimit: true },
  });
  if (!user || user.creditsUsed + cost > user.creditsLimit) {
    return NextResponse.json(
      errorResponse("Kredi yetersiz. Plan yükselt."),
      { status: 402, headers: rateLimitHeaders(rl) }
    );
  }

  try {
    const result = await synthesizeVoiceover({
      text: parsed.data.text,
      voice: parsed.data.voice,
      language: parsed.data.language,
    });

    if (result.provider === "stub") {
      return NextResponse.json(
        errorResponse(
          "Voice-over sağlayıcı yapılandırılmamış. Yöneticiye danış (ELEVENLABS_API_KEY veya OPENAI_API_KEY eksik)."
        ),
        { status: 503, headers: rateLimitHeaders(rl) }
      );
    }

    // Charge credits + log usage
    await prisma.$transaction([
      prisma.user.update({
        where: { id: authUser.id },
        data: { creditsUsed: { increment: cost } },
      }),
      prisma.usageLog.create({
        data: {
          userId: authUser.id,
          action: "voiceover",
          creditsUsed: cost,
          metadata: {
            chars: parsed.data.text.length,
            voice: parsed.data.voice ?? "tr-female",
            provider: result.provider,
            durationEstimateSec: result.durationEstimateSec,
          } as object,
        },
      }),
    ]);

    log.info("voiceover.synthesized", {
      userId: authUser.id,
      chars: parsed.data.text.length,
      provider: result.provider,
      credits: cost,
    });

    // Stream audio back; ratelimit headers preserved
    // Cast through Uint8Array — NextResponse's BodyInit accepts ArrayBufferView
    // but Node's Buffer<ArrayBufferLike> generic confuses the inference.
    return new NextResponse(new Uint8Array(result.audio), {
      status: 200,
      headers: {
        "Content-Type": result.contentType,
        "Content-Disposition": `inline; filename="clipforge_voiceover.mp3"`,
        "Cache-Control": "no-store",
        "X-ClipForge-Provider": result.provider,
        "X-ClipForge-Duration-Estimate": String(result.durationEstimateSec),
        ...rateLimitHeaders(rl),
      },
    });
  } catch (err) {
    log.error("voiceover.failed", err, { userId: authUser.id });
    return NextResponse.json(
      errorResponse("Voice-over üretilemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }
}
