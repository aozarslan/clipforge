import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: batchId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const batch = await prisma.batch.findUnique({
    where: { id: batchId, userId: authUser.id },
    select: {
      id: true,
      createdAt: true,
      projects: {
        select: {
          id: true,
          title: true,
          status: true,
          progress: true,
          _count: { select: { clips: true } },
        },
      },
    },
  });

  if (!batch) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const total = batch.projects.length;
  const completed = batch.projects.filter((p) => p.status === "COMPLETED").length;
  const failed = batch.projects.filter((p) => p.status === "FAILED").length;
  const queued = batch.projects.filter((p) => p.status === "QUEUED").length;
  const processing = total - completed - failed - queued;

  return NextResponse.json({
    id: batch.id,
    createdAt: batch.createdAt,
    total,
    completed,
    failed,
    queued,
    processing,
    projects: batch.projects,
  });
}
