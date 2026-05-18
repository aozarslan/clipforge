/**
 * /api/clips/[id]/analytics
 *
 * GET  — returns latest snapshot per platform + 30-day history series
 * POST — triggers an on-demand sync for this clip (rate-limited)
 *
 * Auth: clip owner only.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { syncAnalytics } from "@/lib/analytics-sync";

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

  // Last 30 days of snapshots
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const rows = await prisma.clipAnalytics.findMany({
    where: { clipId, fetchedAt: { gte: since } },
    orderBy: { fetchedAt: "asc" },
    select: {
      platform: true,
      views: true,
      likes: true,
      comments: true,
      shares: true,
      engagement: true,
      fetchedAt: true,
    },
  });

  // Group: latest per platform + series
  const byPlatform = new Map<string, typeof rows>();
  for (const r of rows) {
    const arr = byPlatform.get(r.platform) ?? [];
    arr.push(r);
    byPlatform.set(r.platform, arr);
  }

  const summary = Array.from(byPlatform.entries()).map(([platform, snaps]) => {
    const latest = snaps[snaps.length - 1];
    const oldest = snaps[0];
    return {
      platform,
      latest,
      delta: {
        views: latest.views - oldest.views,
        likes: latest.likes - oldest.likes,
      },
      seriesCount: snaps.length,
    };
  });

  return NextResponse.json(
    successResponse({
      summary,
      series: rows,
    })
  );
}

export async function POST(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`clip-analytics:${authUser.id}`, 20, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      publishedAt: true,
      scheduledPlatform: true,
      viralScore: true,
      project: { select: { userId: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }
  if (!clip.publishedAt) {
    return NextResponse.json(
      errorResponse("Bu klip henüz yayınlanmadı"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Run a one-clip sync by scoping to the user — `syncAnalytics` syncs all
  // their clips. Could be optimised but the user volume is modest.
  const result = await syncAnalytics({
    userId: authUser.id,
    maxClips: 50,
  });

  return NextResponse.json(successResponse(result), {
    headers: rateLimitHeaders(rl),
  });
}
