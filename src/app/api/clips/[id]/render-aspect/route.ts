/**
 * POST /api/clips/[id]/render-aspect
 *
 * Triggers a render-job for a clip at a non-default aspect ratio. ClipForge
 * defaults to 9:16 (TikTok); this endpoint produces a sibling 1:1 (Instagram
 * feed / LinkedIn) or 16:9 (YouTube horizontal / Twitter video) export from
 * the same source clip — letterboxed or smart-cropped depending on subject.
 *
 * Body: { aspect: "1:1" | "16:9" }
 *
 * Returns: { jobId } — the worker writes the rendered fileKey to
 * `Clip.renderedAspects` JSON (we store key per aspect).
 *
 * Auth: clip owner.
 * Rate limit: 10 / hr / user — CPU-heavy ffmpeg job.
 *
 * Implementation note: the actual ffmpeg work is enqueued via BullMQ. The
 * worker code lives in worker/jobs/renderAspect.ts (to be wired by the user
 * during deploy). This route validates inputs and produces the job entry.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { redis } from "@/lib/redis";

type Params = { params: Promise<{ id: string }> };

const VALID_ASPECTS = ["1:1", "16:9"] as const;

const bodySchema = z.object({
  aspect: z.enum(VALID_ASPECTS),
});

export async function POST(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`render-aspect:${authUser.id}`, 10, 3600);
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
    return NextResponse.json(errorResponse("Geçersiz aspect"), { status: 400 });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      status: true,
      fileKey: true,
      project: { select: { userId: true } },
    },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }
  if (clip.status !== "READY" || !clip.fileKey) {
    return NextResponse.json(
      errorResponse("Klip henüz hazır değil"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Enqueue render job — worker picks up
  // For dev environments without worker access, we mark the request and
  // store metadata; user can retry later when worker is up.
  let jobId: string | null = null;
  try {
    const job = await redis.xadd(
      "render-aspect:queue",
      "*",
      "clipId",
      clip.id,
      "aspect",
      parsed.data.aspect,
      "userId",
      authUser.id,
      "sourceKey",
      clip.fileKey,
      "enqueuedAt",
      String(Date.now())
    );
    jobId = job ?? null;
  } catch (err) {
    log.warn("render-aspect.enqueue_redis_failed", {
      error: err instanceof Error ? err.message : String(err),
    });
  }

  // Always log so user gets visibility even if Redis is down
  await prisma.usageLog.create({
    data: {
      userId: authUser.id,
      action: "render_aspect_requested",
      creditsUsed: 0,
      metadata: {
        clipId,
        aspect: parsed.data.aspect,
        jobId,
      } as object,
    },
  });

  log.info("render-aspect.requested", {
    userId: authUser.id,
    clipId,
    aspect: parsed.data.aspect,
    jobId,
  });

  return NextResponse.json(
    successResponse({
      queued: true,
      jobId,
      aspect: parsed.data.aspect,
      note: jobId
        ? "Render kuyruğa alındı. 1-3 dakika içinde hazır olur."
        : "Render isteği alındı ama kuyruk yanıt vermedi — birkaç dakika sonra tekrar dene.",
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
