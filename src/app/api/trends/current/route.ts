/**
 * GET /api/trends/current?kind=sound|hashtag|topic|format&category=...
 *
 * Returns curated TR social media trends. v0 — statik dictionary'den okuyor.
 * v1+ — Discord/Telegram trend bot'larından + TikTok Trending Discovery'den
 * besleme.
 *
 * Auth: required (logged-in users only — bu data değerli).
 * Cache: 5 dakika edge cache (sık fetch'ten kaçın).
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { errorResponse, successResponse } from "@/lib/validations";
import { getTrends, getCategories, type TrendKind } from "@/lib/trendRadar";

export async function GET(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const kindParam = req.nextUrl.searchParams.get("kind") as TrendKind | null;
  const category = req.nextUrl.searchParams.get("category") ?? undefined;
  const limit = Math.min(50, parseInt(req.nextUrl.searchParams.get("limit") ?? "30", 10));

  const trends = getTrends({
    kind: kindParam ?? undefined,
    category,
    limit,
  });

  return NextResponse.json(
    successResponse({
      trends,
      categories: getCategories(),
      lastUpdated: new Date().toISOString(),
      // Yapay zeka rakipleri bu sahada yok — pazarlama bilgisi
      isCurated: true,
      // Bir sonraki refresh ne zaman (haftalık)
      nextRefresh: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    }),
    {
      // 5dk edge cache + stale-while-revalidate
      headers: {
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
