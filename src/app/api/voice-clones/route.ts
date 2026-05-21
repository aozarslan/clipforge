/**
 * /api/voice-clones
 *
 * GET   — list user's voice clones
 * POST  — submit a new clone (multipart/form-data: label, audio file)
 *
 * Audio must be 30-90 seconds, mono, clear speech. We don't validate length
 * server-side (Eleven Labs will reject if too short), just enforce a size cap.
 *
 * Auth: signed-in user. Rate limit: 5 / day / user (cloning is expensive).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { submitVoiceClone } from "@/lib/voice-clone";
import { log } from "@/lib/logger";

const MAX_AUDIO_BYTES = 20 * 1024 * 1024; // 20 MB

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const clones = await prisma.voiceClone.findMany({
    where: { userId: authUser.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      provider: true,
      status: true,
      durationSec: true,
      errorMessage: true,
      createdAt: true,
    },
  });

  return NextResponse.json(successResponse({ clones }));
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`voice-clone:${authUser.id}`, 5, 86400);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Günde en fazla 5 voice clone gönderebilirsin."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(errorResponse("Multipart bekleniyordu"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const label = String(form.get("label") ?? "").slice(0, 80).trim();
  if (!label) {
    return NextResponse.json(errorResponse("Label gerekli"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const file = form.get("audio");
  if (!(file instanceof File)) {
    return NextResponse.json(errorResponse("Audio file gerekli"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }
  if (file.size > MAX_AUDIO_BYTES) {
    return NextResponse.json(
      errorResponse("Audio çok büyük (max 20 MB)"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  // Create row early so user sees pending state even on slow API
  const row = await prisma.voiceClone.create({
    data: {
      userId: authUser.id,
      provider: "elevenlabs",
      status: "training",
      label,
    },
  });

  const result = await submitVoiceClone({
    label,
    audio: buffer,
    audioFilename: file.name || "voice.mp3",
  });

  await prisma.voiceClone.update({
    where: { id: row.id },
    data: {
      provider: result.provider,
      externalId: result.externalId,
      status: result.status,
      errorMessage: result.errorMessage ?? null,
    },
  });

  log.info("voice_clone.submitted", {
    userId: authUser.id,
    cloneId: row.id,
    provider: result.provider,
    status: result.status,
  });

  return NextResponse.json(
    successResponse({
      clone: {
        id: row.id,
        label,
        provider: result.provider,
        status: result.status,
        errorMessage: result.errorMessage ?? null,
      },
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
