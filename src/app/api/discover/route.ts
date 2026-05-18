/**
 * GET /api/discover
 *
 * Public "Discover" feed — returns the top recently-shared READY clips for
 * the viral wall. Network-effect feature: the more users share, the richer
 * the wall, the more new sign-ups it attracts.
 *
 * Privacy model:
 *   - A clip becomes "discoverable" once its owner has shared it via any
 *     channel (link / poster / X / WhatsApp). We detect this from the
 *     UsageLog `clip_shared_*` entries.
 *   - Owners can opt out (future) via a settings toggle.
 *   - Until they do, sharing == implicit opt-in (matches how
 *     /share/[clipId] is already public).
 *
 * Auth: none — this endpoint feeds a public marketing surface.
 * Rate limit: 60 / 5min / IP (generous for legitimate browsing).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";

const querySchema = z.object({
  category: z.enum(["all", "podcast", "comedy", "fitness", "education", "business"]).optional().default("all"),
  limit: z.coerce.number().min(1).max(40).optional().default(24),
  cursor: z.string().optional(), // clip id for pagination
});

interface DiscoverClip {
  id: string;
  title: string | null;
  caption: string;
  hook: string;
  viralScore: number | null;
  duration: number;
  thumbnailKey: string | null;
  shareCount: number;
  createdAt: string;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

export async function GET(req: NextRequest) {
  // Rate limit by IP
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "anonymous";
  const rl = await rateLimit(`discover:${ip}`, 60, 300);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Biraz bekle."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let params: z.infer<typeof querySchema>;
  try {
    const searchParams = Object.fromEntries(req.nextUrl.searchParams);
    params = querySchema.parse(searchParams);
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  try {
    // Step 1: find clip IDs that have been shared, with share counts.
    // Group by clipId from usageLog metadata.
    const sharedClipsRaw = await prisma.$queryRaw<
      Array<{ clipId: string; share_count: bigint }>
    >`
      SELECT metadata->>'clipId' AS "clipId", COUNT(*)::bigint AS share_count
      FROM "UsageLog"
      WHERE action LIKE 'clip_shared_%'
        AND metadata->>'clipId' IS NOT NULL
        AND "createdAt" >= NOW() - INTERVAL '60 days'
      GROUP BY metadata->>'clipId'
      ORDER BY share_count DESC, MAX("createdAt") DESC
      LIMIT 200
    `;

    if (sharedClipsRaw.length === 0) {
      // No shares yet — fall back to top viral clips (seed data for early days)
      const fallback = await prisma.clip.findMany({
        where: {
          status: "READY",
          fileKey: { not: null },
          viralScore: { gte: 70 },
        },
        orderBy: [{ viralScore: "desc" }, { createdAt: "desc" }],
        take: params.limit,
        select: {
          id: true,
          title: true,
          caption: true,
          hook: true,
          viralScore: true,
          duration: true,
          thumbnailKey: true,
          createdAt: true,
        },
      });

      const results: DiscoverClip[] = fallback.map((c) => ({
        id: c.id,
        title: c.title,
        caption: extractText(c.caption),
        hook: extractText(c.hook),
        viralScore: c.viralScore,
        duration: c.duration,
        thumbnailKey: c.thumbnailKey,
        shareCount: 0,
        createdAt: c.createdAt.toISOString(),
      }));

      return NextResponse.json(
        successResponse({ clips: results, nextCursor: null, isFallback: true }),
        { headers: rateLimitHeaders(rl) }
      );
    }

    // Step 2: fetch the actual clips by ID.
    const ids = sharedClipsRaw.map((r) => r.clipId);
    const clips = await prisma.clip.findMany({
      where: {
        id: { in: ids },
        status: "READY",
        fileKey: { not: null },
      },
      select: {
        id: true,
        title: true,
        caption: true,
        hook: true,
        viralScore: true,
        duration: true,
        thumbnailKey: true,
        createdAt: true,
      },
    });

    // Step 3: zip with share counts and preserve sort order from raw query.
    const shareMap = new Map(sharedClipsRaw.map((r) => [r.clipId, Number(r.share_count)]));
    const clipMap = new Map(clips.map((c) => [c.id, c]));

    const ordered: DiscoverClip[] = [];
    for (const { clipId } of sharedClipsRaw) {
      const clip = clipMap.get(clipId);
      if (!clip) continue;
      ordered.push({
        id: clip.id,
        title: clip.title,
        caption: extractText(clip.caption),
        hook: extractText(clip.hook),
        viralScore: clip.viralScore,
        duration: clip.duration,
        thumbnailKey: clip.thumbnailKey,
        shareCount: shareMap.get(clipId) ?? 0,
        createdAt: clip.createdAt.toISOString(),
      });
      if (ordered.length >= params.limit) break;
    }

    const nextCursor = ordered.length === params.limit ? ordered[ordered.length - 1].id : null;

    return NextResponse.json(
      successResponse({ clips: ordered, nextCursor, isFallback: false }),
      { headers: rateLimitHeaders(rl) }
    );
  } catch (err) {
    console.error("[discover] aggregation failed:", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
