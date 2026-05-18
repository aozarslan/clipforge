import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { processVideoQueue, type ProcessVideoJobData } from "@/lib/queue";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";

const bodySchema = z.object({
  batchId: z.string().cuid(),
  items: z
    .array(
      z.object({
        projectId: z.string().cuid(),
        fileKey: z.string().min(1),
      })
    )
    .min(1)
    .max(10),
  outputLanguage: z.enum(["tr", "en", "auto"]).optional().default("tr"),
  subtitleStyle: z.enum(["tiktok", "bold", "minimal", "none"]).optional().default("tiktok"),
});

export async function POST(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const rl = await rateLimit(`upload:batch:complete:${authUser.id}`, 20, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Too many requests."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Verify batch ownership
  const batch = await prisma.batch.findUnique({
    where: { id: body.batchId },
    select: { userId: true },
  });
  if (!batch || batch.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Batch not found"), { status: 404 });
  }

  // Verify all project ownerships in one query
  const projects = await prisma.project.findMany({
    where: {
      id: { in: body.items.map((i) => i.projectId) },
      userId: authUser.id,
      batchId: body.batchId,
    },
    select: { id: true, status: true, sourceFileKey: true },
  });

  if (projects.length !== body.items.length) {
    return NextResponse.json(
      errorResponse("One or more projects not found or do not belong to this batch"),
      { status: 403 }
    );
  }

  const failedJobs: string[] = [];

  await Promise.all(
    body.items.map(async (item) => {
      const project = projects.find((p) => p.id === item.projectId);
      if (!project || project.status !== "UPLOADING") return; // already processed

      if (project.sourceFileKey !== item.fileKey) return; // key mismatch — skip

      // Transition to QUEUED + persist user's chosen output language + subtitle style
      await prisma.project.update({
        where: { id: item.projectId },
        data: {
          status: "QUEUED",
          outputLanguage: body.outputLanguage,
          subtitleStyle: body.subtitleStyle,
        },
      });

      // Dispatch BullMQ job
      try {
        const jobData: ProcessVideoJobData = {
          projectId: item.projectId,
          userId: authUser.id,
          fileKey: item.fileKey,
        };
        await processVideoQueue.add("process-video", jobData, {
          jobId: `proc-${item.projectId}`,
        });
      } catch (err) {
        failedJobs.push(item.projectId);
        // Revert status so client can retry
        await prisma.project
          .update({ where: { id: item.projectId }, data: { status: "UPLOADING" } })
          .catch(() => null);
        console.error(`[batch/complete] Failed to queue project ${item.projectId}:`, err);
      }
    })
  );

  if (failedJobs.length === body.items.length) {
    return NextResponse.json(
      errorResponse("Failed to queue all jobs. Please try again."),
      { status: 500 }
    );
  }

  return NextResponse.json(
    successResponse({ batchId: body.batchId, failedCount: failedJobs.length }),
    { headers: rateLimitHeaders(rl) }
  );
}
