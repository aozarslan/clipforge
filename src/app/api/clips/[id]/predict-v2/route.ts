/**
 * GET /api/clips/[id]/predict-v2
 *
 * Returns the v2 engagement prediction breakdown for a clip:
 *   { aiScore, outcomeScore, signalBonus, finalScore, signals[], recommendations[] }
 *
 * Used by the project detail page and the Memetic dashboard.
 * Auth: clip owner.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { predictV2 } from "@/lib/predictor-v2";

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

  const prediction = await predictV2(clipId);
  if (!prediction) {
    return NextResponse.json(
      successResponse({ prediction: null, note: "Henüz viral skor yok" })
    );
  }

  return NextResponse.json(successResponse({ prediction }));
}
