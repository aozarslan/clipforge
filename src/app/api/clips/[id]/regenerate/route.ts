import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { contentGenerationQueue } from "@/lib/queue";
import { errorResponse, successResponse } from "@/lib/validations";
import type { PlanType } from "@prisma/client";

// ---------------------------------------------------------------------------
// Plan regeneration limits (per clip, rolling 30 days)
// ---------------------------------------------------------------------------

const REGEN_LIMIT: Record<PlanType, number> = {
  FREE: 1,
  STARTER: 3,
  PRO: 10,
  AGENCY: -1, // unlimited
};

const REGEN_LIMIT_LABEL: Record<PlanType, string> = {
  FREE: "1 regeneration",
  STARTER: "3 regenerations",
  PRO: "10 regenerations",
  AGENCY: "unlimited regenerations",
};

const bodySchema = z.object({
  type: z.enum(["captions", "hashtags", "hooks", "all"]).default("all"),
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

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json().catch(() => ({})));
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Fetch clip + project for ownership + context
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      status: true,
      project: {
        select: {
          id: true,
          userId: true,
          title: true,
        },
      },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  if (clip.status === "PROCESSING") {
    return NextResponse.json(
      errorResponse("Clip is still processing. Please wait before regenerating."),
      { status: 409 }
    );
  }

  // Fetch user plan for limit check
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  if (!user) {
    return NextResponse.json(errorResponse("User not found"), { status: 404 });
  }

  // Check regeneration count for this clip in the last 30 days
  const limit = REGEN_LIMIT[user.plan];

  if (limit !== -1) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const regenCount = await prisma.usageLog.count({
      where: {
        userId: authUser.id,
        action: "regenerate_content",
        createdAt: { gte: thirtyDaysAgo },
        metadata: {
          path: ["clipId"],
          equals: clipId,
        },
      },
    });

    if (regenCount >= limit) {
      return NextResponse.json(
        errorResponse(
          `Regeneration limit reached. Your ${user.plan} plan allows ${REGEN_LIMIT_LABEL[user.plan]} per clip per 30 days.`
        ),
        { status: 402 }
      );
    }
  }

  // Enqueue content-generation job (handles captions + hooks + hashtags)
  const jobId = `regen-${clipId}-${Date.now()}`;
  await contentGenerationQueue.add(
    "content-generation",
    {
      projectId: clip.project.id,
      userId: authUser.id,
      clipIds: [clipId],
    },
    { jobId }
  );

  // Log the regeneration attempt
  await prisma.usageLog.create({
    data: {
      userId: authUser.id,
      action: "regenerate_content",
      creditsUsed: 0,
      metadata: {
        clipId,
        projectId: clip.project.id,
        type: body.type,
        jobId,
      } as object,
    },
  });

  return NextResponse.json(
    successResponse({
      message: "Regenerating content…",
      jobId,
    })
  );
}
