/**
 * GET  /api/clips/[id]/trend-hashtags      — preview suggestions (no DB write)
 * POST /api/clips/[id]/trend-hashtags      — merge suggestions into clip.hashtags
 *
 * Differentiation feature: surfaces curated Turkish trending hashtags by
 * inferring the clip's category from its caption + hook. Competitors like
 * Opus/Vizard return English-centric generic tags — we return the ones that
 * actually trend on TR TikTok / Reels.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { suggestTrendingHashtags } from "@/lib/trendHashtags";

type Params = { params: Promise<{ id: string }> };

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

async function loadClipWithOwnership(clipId: string, userId: string) {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      hashtags: true,
      project: { select: { userId: true } },
    },
  });
  if (!clip || clip.project.userId !== userId) return null;
  return clip;
}

function buildSeedText(clip: { title: string | null; caption: unknown; hook: unknown }): string {
  return [clip.title ?? "", extractText(clip.caption), extractText(clip.hook)]
    .filter(Boolean)
    .join(" ");
}

// ---------------------------------------------------------------------------
// GET — preview only
// ---------------------------------------------------------------------------

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const clip = await loadClipWithOwnership(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const seed = buildSeedText(clip);
  const { hashtags, category } = suggestTrendingHashtags(seed, clip.hashtags, 12);

  return NextResponse.json(successResponse({ category, hashtags, current: clip.hashtags }));
}

// ---------------------------------------------------------------------------
// POST — merge trending suggestions into clip's hashtags array
// Body: { take?: number } — how many of the top suggestions to apply (default 6)
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const clip = await loadClipWithOwnership(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  let take = 6;
  try {
    const body = (await request.json()) as { take?: unknown };
    if (typeof body.take === "number" && body.take >= 1 && body.take <= 20) {
      take = Math.floor(body.take);
    }
  } catch {
    // No body — use default
  }

  const seed = buildSeedText(clip);
  const { hashtags: suggested, category } = suggestTrendingHashtags(seed, clip.hashtags, take);

  // Merge: existing first, suggestions appended (deduped by normalized form).
  const seen = new Set(clip.hashtags.map((h) => h.toLowerCase().replace(/^#/, "")));
  const merged = [...clip.hashtags];
  for (const tag of suggested) {
    const norm = tag.toLowerCase().replace(/^#/, "");
    if (!seen.has(norm)) {
      seen.add(norm);
      merged.push(tag);
    }
  }

  // Cap total at 30 to keep things sane
  const final = merged.slice(0, 30);

  await prisma.clip.update({
    where: { id: clipId },
    data: { hashtags: final },
  });

  return NextResponse.json(successResponse({ category, hashtags: final, added: suggested }));
}
