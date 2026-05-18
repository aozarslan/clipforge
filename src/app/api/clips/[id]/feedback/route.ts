/**
 * POST /api/clips/[id]/feedback
 *
 * Reinforcement v0 — kullanıcı feedback'i Memetic Engine'i besler.
 *
 * Body: {
 *   rating: 1 | -1 | 0,           // 👍 / 👎 / nötr (eski rating'i geri al)
 *   reason?: string,              // (opsiyonel) niye böyle değerlendirdi
 *   target?: "clip" | "hook" | "caption" | "hashtags" | "crop", // hangi bölüm
 * }
 *
 * Sistem mantığı:
 *   - Her clip için kullanıcı başına TEK rating tutulur (idempotent; aynı user
 *     tekrar oy verirse eskisi güncellenir)
 *   - Feedback hem UsageLog'a yazılır (Memetic Engine) hem de
 *     ileride dedicated `feedback` tablosu için izleme
 *   - Negative feedback → AI model'ine "bu pattern yanlış" sinyali
 *   - Positive feedback → benzer pattern'leri amplify et
 *
 * Auth: clip sahibi olmak zorunda.
 *
 * GET /api/clips/[id]/feedback — current user'ın bu clip için verdiği rating'i döner
 * (idempotent UI için — clip kart açılınca state pre-fill)
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { track } from "@/lib/telemetry";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  rating: z
    .union([z.literal(1), z.literal(-1), z.literal(0)])
    .describe("1 = beğendi, -1 = beğenmedi, 0 = nötr (oyu geri al)"),
  reason: z.string().trim().max(200).optional(),
  target: z.enum(["clip", "hook", "caption", "hashtags", "crop"]).optional().default("clip"),
});

// ---------------------------------------------------------------------------
// GET — current rating for this clip by the logged-in user
// ---------------------------------------------------------------------------

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  // Verify ownership minimally
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { id: true, project: { select: { userId: true } } },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // Find latest feedback action for this clip/user pair
  const latest = await prisma.usageLog.findFirst({
    where: {
      userId: authUser.id,
      action: "clip_feedback",
      metadata: {
        path: ["clipId"],
        equals: clipId,
      },
    },
    orderBy: { createdAt: "desc" },
    select: { metadata: true, createdAt: true },
  });

  if (!latest) {
    return NextResponse.json(successResponse({ rating: 0, reason: null, target: null }));
  }

  const meta = (latest.metadata ?? {}) as Record<string, unknown>;
  return NextResponse.json(
    successResponse({
      rating: typeof meta.rating === "number" ? meta.rating : 0,
      reason: typeof meta.reason === "string" ? meta.reason : null,
      target: typeof meta.target === "string" ? meta.target : "clip",
      createdAt: latest.createdAt.toISOString(),
    })
  );
}

// ---------------------------------------------------------------------------
// POST — submit / update feedback
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Verify ownership
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      viralScore: true,
      project: { select: { userId: true, id: true } },
    },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // Write the feedback as a UsageLog entry. Feedback table can come later;
  // for v0 UsageLog is sufficient and queryable.
  try {
    await prisma.usageLog.create({
      data: {
        userId: authUser.id,
        action: "clip_feedback",
        creditsUsed: 0,
        metadata: {
          clipId,
          projectId: clip.project.id,
          rating: body.rating,
          reason: body.reason,
          target: body.target,
          // Snapshot the AI's viral score at feedback time — lets us correlate
          // "AI said 85, user said 👎" patterns for model fine-tuning
          aiViralScore: clip.viralScore,
          clipTitle: clip.title,
        } as object,
      },
    });
  } catch (err) {
    log.error("feedback.write_failed", err, { userId: authUser.id, clipId });
    return NextResponse.json(
      errorResponse("Geri bildirim kaydedilemedi. Tekrar dene."),
      { status: 500 }
    );
  }

  // Fire-and-forget telemetry signal (Memetic Engine v0)
  void track("clip_feedback", {
    userId: authUser.id,
    clipId,
    projectId: clip.project.id,
    metadata: {
      rating: body.rating,
      target: body.target,
      hasReason: !!body.reason,
    },
  });

  return NextResponse.json(
    successResponse({
      rating: body.rating,
      reason: body.reason ?? null,
      target: body.target,
      thanks:
        body.rating === 1
          ? "Teşekkürler! Bu sinyal AI'ı geliştirir."
          : body.rating === -1
          ? "Anladım. Bu pattern'i not aldık, modeli buna göre eğiteceğiz."
          : "Oy geri alındı.",
    })
  );
}
