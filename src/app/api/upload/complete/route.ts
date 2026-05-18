import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { processVideoQueue, type ProcessVideoJobData } from "@/lib/queue";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";

const bodySchema = z.object({
  projectId: z.string().cuid({ message: "Invalid project ID" }),
  fileKey: z.string().min(1),
});

export async function POST(request: NextRequest) {
  // 1. Auth
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // 2. Rate limit — 20 complete calls per 10 minutes (retry-friendly)
  const rl = await rateLimit(`upload:complete:${authUser.id}`, 20, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Too many requests."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  // 3. Parse & validate body
  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // 4. Verify project ownership & current status
  const project = await prisma.project.findUnique({
    where: { id: body.projectId },
    select: { id: true, userId: true, status: true, sourceFileKey: true },
  });

  if (!project) {
    return NextResponse.json(errorResponse("Project not found"), { status: 404 });
  }

  if (project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Forbidden"), { status: 403 });
  }

  if (project.status !== "UPLOADING") {
    // Idempotent: already progressed, not an error
    return NextResponse.json(successResponse({ projectId: project.id }));
  }

  // 5. Verify the fileKey matches what we issued
  if (project.sourceFileKey !== body.fileKey) {
    return NextResponse.json(errorResponse("File key mismatch"), { status: 400 });
  }

  // 6. Transition project to QUEUED
  await prisma.project.update({
    where: { id: project.id },
    data: { status: "QUEUED" },
  });

  // 7. Dispatch BullMQ job
  try {
    const jobData: ProcessVideoJobData = {
      projectId: project.id,
      userId: authUser.id,
      fileKey: body.fileKey,
    };

    await processVideoQueue.add("process-video", jobData, {
      jobId: `proc-${project.id}`, // idempotent
    });
  } catch (err) {
    // Revert status so client can retry
    await prisma.project
      .update({ where: { id: project.id }, data: { status: "UPLOADING" } })
      .catch(() => null);

    console.error("[upload/complete] Queue dispatch error:", err);
    return NextResponse.json(
      errorResponse("Failed to queue processing. Please try again."),
      { status: 500 }
    );
  }

  return NextResponse.json(
    successResponse({ projectId: project.id }),
    { headers: rateLimitHeaders(rl) }
  );
}
