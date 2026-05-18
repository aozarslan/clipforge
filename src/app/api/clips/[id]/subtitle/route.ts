import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { burnSubtitlesQueue } from "@/lib/queue";
import { errorResponse, successResponse } from "@/lib/validations";
import type { BurnSubtitlesJobData } from "@/lib/queue";

const bodySchema = z.object({
  hookText: z.string().min(1).max(200),
  subtitleStyle: z.enum(["tiktok", "minimal", "bold"]).default("tiktok"),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // Validate body
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Verify ownership + clip is ready
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      fileKey: true,
      status: true,
      project: { select: { id: true, userId: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  if (clip.status !== "READY") {
    return NextResponse.json(
      errorResponse("Clip must be in READY status before adding subtitles"),
      { status: 409 }
    );
  }

  if (!clip.fileKey) {
    return NextResponse.json(errorResponse("Clip file not available"), { status: 409 });
  }

  // Dispatch BullMQ job
  const jobData: BurnSubtitlesJobData = {
    clipId,
    projectId: clip.project.id,
    userId: authUser.id,
    hookText: body.hookText,
    subtitleStyle: body.subtitleStyle,
  };

  const job = await burnSubtitlesQueue.add("burn-subtitles", jobData, {
    jobId: `sub-${clipId}-${body.subtitleStyle}`,  // idempotent per style
    attempts: 2,
    backoff: { type: "fixed", delay: 10_000 },
  });

  return NextResponse.json(
    successResponse({ jobId: job.id, clipId, style: body.subtitleStyle }),
    { status: 202 }
  );
}
