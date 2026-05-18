import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { processVideoQueue, downloadYoutubeQueue } from "@/lib/queue";
import { successResponse, errorResponse } from "@/lib/validations";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      userId: true,
      status: true,
      sourceFileKey: true,
      sourceUrl: true,
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  if (project.status !== "FAILED") {
    return NextResponse.json(
      errorResponse("Project is not in a failed state"),
      { status: 409 }
    );
  }

  if (!project.sourceFileKey && !project.sourceUrl) {
    return NextResponse.json(
      errorResponse("No source found. Please create a new project."),
      { status: 422 }
    );
  }

  // Reset status
  await prisma.project.update({
    where: { id: projectId },
    data: { status: "QUEUED", progress: 0, errorMessage: null },
  });

  const jobSuffix = `${projectId}-${Date.now()}`;

  if (project.sourceUrl) {
    await downloadYoutubeQueue.add(
      "download-youtube",
      { projectId, userId: authUser.id, url: project.sourceUrl },
      { jobId: `retry-yt-${jobSuffix}` }
    );
  } else {
    await processVideoQueue.add(
      "process-video",
      { projectId, userId: authUser.id, fileKey: project.sourceFileKey! },
      { jobId: `retry-${jobSuffix}` }
    );
  }

  return NextResponse.json(successResponse({ retried: true }));
}
