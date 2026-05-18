/**
 * /api/clips/[id]/smart-trim
 *
 * GET  — preview a smart-trim suggestion (no DB write)
 * POST — apply the suggestion (updates startTime/endTime, enqueues re-cut)
 *
 * Auth: clip owner.
 * Rate limit: 30 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { smartTrim } from "@/lib/smart-trim";

type Params = { params: Promise<{ id: string }> };

async function getClipForOwner(clipId: string, userId: string) {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      startTime: true,
      endTime: true,
      project: {
        select: {
          userId: true,
          transcript: true,
        },
      },
    },
  });
  if (!clip || clip.project.userId !== userId) return null;
  return clip;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const clip = await getClipForOwner(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const suggestion = smartTrim(
    clip.project.transcript,
    clip.startTime,
    clip.endTime
  );

  return NextResponse.json(successResponse({ suggestion }));
}

export async function POST(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`smart-trim:${authUser.id}`, 30, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await getClipForOwner(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  const suggestion = smartTrim(
    clip.project.transcript,
    clip.startTime,
    clip.endTime
  );

  if (!suggestion.improved) {
    return NextResponse.json(
      successResponse({
        applied: false,
        reason: "Pause bulunamadı, mevcut kesimde değişiklik gerekmiyor.",
      }),
      { headers: rateLimitHeaders(rl) }
    );
  }

  await prisma.clip.update({
    where: { id: clipId },
    data: {
      startTime: suggestion.suggestedStart,
      endTime: suggestion.suggestedEnd,
    },
  });

  log.info("smart-trim.applied", {
    userId: authUser.id,
    clipId,
    before: { start: suggestion.originalStart, end: suggestion.originalEnd },
    after: {
      start: suggestion.suggestedStart,
      end: suggestion.suggestedEnd,
    },
  });

  return NextResponse.json(
    successResponse({
      applied: true,
      suggestion,
      note: "Klip yeniden render için kuyruğa alınmalı (recut-clip işi).",
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
