/**
 * GET /api/clips/[id]/similar
 *
 * Returns up to 8 of the user's OWN clips that are semantically nearest
 * (cosine distance via pgvector HNSW). Used by the project detail page to
 * surface "your similar past clips" + analytics for those.
 *
 * Auth: clip owner. Rate limit: 60/10min.
 *
 * Response: { similar: [{ id, title, viralScore, projectId, distance, similarity }] }
 *   similarity = 1 - distance (0..1, closer to 1 = more similar)
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { findSimilarClips } from "@/lib/embeddings";

type Params = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`similar:${authUser.id}`, 60, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } } },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "8");
  const limit = Math.max(1, Math.min(20, limitParam));

  const rows = await findSimilarClips(clipId, authUser.id, limit);

  // Attach latest analytics view count + project title for richer UI
  const ids = rows.map((r) => r.id);
  const enriched =
    ids.length === 0
      ? []
      : await prisma.clip.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            duration: true,
            publishedAt: true,
            project: { select: { title: true } },
            analytics: {
              orderBy: { fetchedAt: "desc" },
              take: 1,
              select: { views: true, engagement: true },
            },
          },
        });
  const enrichMap = new Map(enriched.map((c) => [c.id, c]));

  const similar = rows.map((r) => {
    const extra = enrichMap.get(r.id);
    return {
      id: r.id,
      title: r.title,
      viralScore: r.viralScore,
      projectId: r.projectId,
      projectTitle: extra?.project.title ?? null,
      thumbnailKey: r.thumbnailKey,
      duration: extra ? Math.round(extra.duration) : null,
      published: extra?.publishedAt != null,
      latestViews: extra?.analytics[0]?.views ?? null,
      latestEngagement: extra?.analytics[0]?.engagement ?? null,
      distance: Number(r.distance.toFixed(4)),
      similarity: Number((1 - r.distance).toFixed(4)),
    };
  });

  return NextResponse.json(successResponse({ similar }), {
    headers: rateLimitHeaders(rl),
  });
}
