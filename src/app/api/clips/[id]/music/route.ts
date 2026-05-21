/**
 * GET /api/clips/[id]/music
 *
 * Suggest trending music tracks matched to the clip's mood/genre profile.
 * Uses hook + caption + first 1500 chars of transcript as input.
 *
 * Returns: { profile, matches[], source: 'live'|'curated' }
 *
 * Auth: clip owner. Rate limit: 30 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { suggestMusic } from "@/lib/music-suggest";

type Params = { params: Promise<{ id: string }> };

interface Segment {
  text?: string;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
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

  const rl = await rateLimit(`music:${authUser.id}`, 30, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      title: true,
      hook: true,
      caption: true,
      project: { select: { userId: true, transcript: true } },
    },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  const text = [
    clip.title ?? "",
    extractText(clip.hook),
    extractText(clip.caption),
    transcriptText(clip.project.transcript).slice(0, 1500),
  ]
    .filter(Boolean)
    .join(" ");

  const result = await suggestMusic({ text });
  return NextResponse.json(successResponse(result), {
    headers: rateLimitHeaders(rl),
  });
}
