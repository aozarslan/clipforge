/**
 * /api/avatar-renders
 *
 * GET   — list user's avatar render jobs
 * POST  — submit a new render (body: faceImageUrl, scriptText, voiceCloneId?)
 *
 * Auth: signed-in user. Rate limit: 5 / hr (HeyGen credits are expensive).
 * Charges 2 credits per render submission.
 *
 * Status flow:
 *   queued → rendering → ready
 *   (or)  failed
 * Worker polls `external_id` from provider on a separate schedule.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { submitAvatarRender } from "@/lib/avatar";
import { log } from "@/lib/logger";

const CREDIT_COST = 2;

const bodySchema = z.object({
  faceImageUrl: z.url(),
  scriptText: z.string().min(5).max(1500),
  voiceCloneId: z.string().optional(),
  language: z.enum(["tr", "en"]).default("tr"),
});

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const renders = await prisma.avatarRender.findMany({
    where: { userId: authUser.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: {
      id: true,
      provider: true,
      status: true,
      scriptText: true,
      outputKey: true,
      durationSec: true,
      errorMessage: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json(successResponse({ renders }));
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`avatar-render:${authUser.id}`, 5, 3600);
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

  // Credit gate
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { creditsUsed: true, creditsLimit: true },
  });
  if (!user || user.creditsUsed + CREDIT_COST > user.creditsLimit) {
    return NextResponse.json(
      errorResponse("Kredi yetersiz. Plan yükselt."),
      { status: 402, headers: rateLimitHeaders(rl) }
    );
  }

  // Resolve provider voice_id if voiceCloneId given
  let providerVoiceId: string | undefined;
  if (parsed.data.voiceCloneId) {
    const clone = await prisma.voiceClone.findUnique({
      where: { id: parsed.data.voiceCloneId },
      select: { userId: true, externalId: true, status: true },
    });
    if (!clone || clone.userId !== authUser.id) {
      return NextResponse.json(errorResponse("Voice clone bulunamadı"), {
        status: 404,
        headers: rateLimitHeaders(rl),
      });
    }
    if (clone.status !== "ready" || !clone.externalId) {
      return NextResponse.json(
        errorResponse("Voice clone hazır değil"),
        { status: 400, headers: rateLimitHeaders(rl) }
      );
    }
    providerVoiceId = clone.externalId;
  }

  const result = await submitAvatarRender({
    faceImageUrl: parsed.data.faceImageUrl,
    scriptText: parsed.data.scriptText,
    voiceId: providerVoiceId,
    language: parsed.data.language,
  });

  const render = await prisma.avatarRender.create({
    data: {
      userId: authUser.id,
      provider: result.provider,
      externalId: result.externalId,
      status: result.status,
      scriptText: parsed.data.scriptText,
      voiceCloneId: parsed.data.voiceCloneId ?? null,
      errorMessage: result.errorMessage ?? null,
    },
  });

  // Charge credits only when the provider actually accepted the job
  if (result.status !== "failed") {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: authUser.id },
        data: { creditsUsed: { increment: CREDIT_COST } },
      }),
      prisma.usageLog.create({
        data: {
          userId: authUser.id,
          action: "avatar_render",
          creditsUsed: CREDIT_COST,
          metadata: {
            renderId: render.id,
            provider: result.provider,
            voiceCloneId: parsed.data.voiceCloneId ?? null,
          } as object,
        },
      }),
    ]);
  }

  log.info("avatar_render.submitted", {
    userId: authUser.id,
    renderId: render.id,
    provider: result.provider,
    status: result.status,
  });

  return NextResponse.json(
    successResponse({
      render: {
        id: render.id,
        provider: result.provider,
        status: result.status,
        errorMessage: result.errorMessage ?? null,
      },
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
