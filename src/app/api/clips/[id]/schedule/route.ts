/**
 * PATCH /api/clips/[id]/schedule
 *
 * Set or clear the schedule for a clip. Used by the Content Calendar UI to
 * drag clips onto calendar cells.
 *
 * Body:
 *   { scheduledFor: ISO string | null, scheduledPlatform?: string | null }
 *
 * Auth: clip owner.
 * Rate limit: 120 / 10dk / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

type Params = { params: Promise<{ id: string }> };

const VALID_PLATFORMS = [
  "tiktok",
  "shorts",
  "reels",
  "x",
  "instagram",
] as const;

const scheduleSchema = z.object({
  scheduledFor: z.union([z.string().min(1).max(40), z.null()]),
  scheduledPlatform: z
    .union([z.enum(VALID_PLATFORMS), z.null()])
    .optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`clip-schedule:${authUser.id}`, 120, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Birkaç dakika bekle."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const parsed = scheduleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      errorResponse("Geçersiz schedule verisi"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Verify ownership via project
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { id: true, project: { select: { userId: true } } },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  // Update — defensive Date parse
  let scheduledFor: Date | null = null;
  if (parsed.data.scheduledFor) {
    const d = new Date(parsed.data.scheduledFor);
    if (Number.isNaN(d.getTime())) {
      return NextResponse.json(
        errorResponse("Geçersiz tarih formatı"),
        { status: 400, headers: rateLimitHeaders(rl) }
      );
    }
    scheduledFor = d;
  }
  const scheduledPlatform =
    parsed.data.scheduledPlatform === undefined
      ? undefined
      : parsed.data.scheduledPlatform;

  const updated = await prisma.clip.update({
    where: { id: clipId },
    data: {
      scheduledFor,
      ...(scheduledPlatform !== undefined && { scheduledPlatform }),
    },
    select: {
      id: true,
      scheduledFor: true,
      scheduledPlatform: true,
    },
  });

  log.info("clip.schedule_updated", {
    userId: authUser.id,
    clipId,
    scheduledFor: scheduledFor?.toISOString() ?? null,
    platform: scheduledPlatform ?? null,
  });

  return NextResponse.json(successResponse(updated), {
    headers: rateLimitHeaders(rl),
  });
}
