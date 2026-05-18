import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";

/**
 * Lightweight polling endpoint — used by clients that prefer simple
 * HTTP polling over SSE (mobile, low-bandwidth, background tabs).
 *
 * Returns only the fields needed to render a progress indicator.
 * Pairs well with SWR / React Query with a 3s refetch interval.
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      userId: true,
      status: true,
      progress: true,
      errorMessage: true,
      _count: { select: { clips: true } },
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(
    {
      status: project.status,
      progress: project.progress,
      errorMessage: project.errorMessage ?? null,
      clipCount: project._count.clips,
    },
    {
      headers: {
        // Allow short-lived caching since this is polled
        "Cache-Control": "no-store",
      },
    }
  );
}
