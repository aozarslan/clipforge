/**
 * GET /api/clips/[id]/calibration
 *
 * Returns the calibrated viral score for a single clip:
 *   { aiScore, outcomePercentile, calibratedScore, samplesUsed }
 *
 * Used by the project page to show a delta between predicted and calibrated.
 * Auth: clip owner.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { calibrateClip } from "@/lib/score-calibration";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } } },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const calibration = await calibrateClip(clipId);
  if (!calibration) {
    return NextResponse.json(successResponse({ calibration: null }));
  }

  return NextResponse.json(successResponse({ calibration }));
}
