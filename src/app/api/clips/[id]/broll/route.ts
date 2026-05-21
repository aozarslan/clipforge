/**
 * GET /api/clips/[id]/broll
 *
 * Returns B-roll keyword suggestions + Pexels video candidates for a clip.
 * Worker can then download and overlay during silent gaps.
 *
 * Auth: clip owner. Rate limit: 20 / hr / user (Pexels has its own RL, plus
 * we don't want one user to burn the Pexels quota for everyone).
 *
 * Without PEXELS_API_KEY the endpoint still returns AI-extracted keywords,
 * just with empty `videos[]` per keyword — UI shows keywords for manual search.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { suggestBRoll } from "@/lib/broll";

type Params = { params: Promise<{ id: string }> };

interface Segment {
  text?: string;
}

function transcriptText(json: unknown): string {
  if (!json) return "";
  if (typeof json === "string") return json;
  if (Array.isArray(json)) {
    return (json as Segment[]).map((s) => s.text ?? "").join(" ");
  }
  if (typeof json === "object") {
    const obj = json as { segments?: Segment[]; text?: string };
    if (Array.isArray(obj.segments)) {
      return obj.segments.map((s) => s.text ?? "").join(" ");
    }
    if (typeof obj.text === "string") return obj.text;
  }
  return "";
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`broll:${authUser.id}`, 20, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      project: { select: { userId: true, transcript: true } },
    },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  const transcript = transcriptText(clip.project.transcript);
  if (transcript.length < 20) {
    return NextResponse.json(
      successResponse({
        keywords: [],
        videos: [],
        note: "Transcript yetersiz, B-roll önerisi üretilemedi.",
      }),
      { headers: rateLimitHeaders(rl) }
    );
  }

  const result = await suggestBRoll(transcript);
  return NextResponse.json(
    successResponse({
      keywords: result.keywords,
      videos: result.videos,
      pexelsConfigured: !!process.env.PEXELS_API_KEY,
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
