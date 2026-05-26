/**
 * GET /api/projects/[id]/health
 *
 * Returns the composite Project Health Score (0-100) + breakdown.
 * Auth: project owner.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { computeProjectHealth } from "@/lib/project-health";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: projectId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }
  const health = await computeProjectHealth(projectId);
  return NextResponse.json(successResponse({ health }));
}
