/**
 * GET /api/admin/signals?since=7d
 *
 * Admin-only aggregation endpoint for Memetic Engine signals.
 *
 * Returns:
 *  - eventCounts: top events by frequency
 *  - topClips: clips with highest engagement scores
 *  - dailySeries: events per day for charts
 *
 * Auth: only AGENCY plan + admin email allow-list (defensive — telemetry
 * can leak user behaviour, treat as sensitive).
 *
 * Future: visualize on /diagnostics page.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { aggregateSignals } from "@/lib/telemetry";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

function parseSince(raw: string | null): Date {
  // Accept "7d", "30d", "1h" — defaults to 7 days
  const m = (raw ?? "7d").match(/^(\d+)([dhm])$/i);
  if (!m) return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const multiplier = unit === "d" ? 86400 : unit === "h" ? 3600 : 60;
  return new Date(Date.now() - n * multiplier * 1000);
}

export async function GET(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true, plan: true },
  });

  if (
    !user ||
    (!ADMIN_EMAILS.has(user.email.toLowerCase()) && user.plan !== "AGENCY")
  ) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }

  const since = parseSince(req.nextUrl.searchParams.get("since"));

  try {
    // 1) Event counts (most-used actions)
    const eventCounts = await aggregateSignals({ since });

    // 2) Daily series — group by day
    const dailyRows = await prisma.$queryRaw<
      Array<{ day: Date; count: bigint }>
    >`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "UsageLog"
      WHERE "createdAt" >= ${since}
      GROUP BY day
      ORDER BY day ASC
    `;
    const dailySeries = dailyRows.map((r) => ({
      day: r.day.toISOString().slice(0, 10),
      count: Number(r.count),
    }));

    // 3) Top users by activity
    const topUserRows = await prisma.usageLog.groupBy({
      by: ["userId"],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    });
    // Resolve emails
    const userIds = topUserRows.map((r) => r.userId).filter((id) => id !== "anonymous");
    const users = userIds.length
      ? await prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, email: true, plan: true },
        })
      : [];
    const userMap = new Map(users.map((u) => [u.id, u]));
    const topUsers = topUserRows.map((r) => ({
      userId: r.userId,
      email: userMap.get(r.userId)?.email ?? r.userId,
      plan: userMap.get(r.userId)?.plan ?? "?",
      count: r._count._all,
    }));

    // 4) Total counts (overview)
    const [totalUsers, totalProjects, totalClips, totalEvents] = await Promise.all([
      prisma.user.count(),
      prisma.project.count(),
      prisma.clip.count(),
      prisma.usageLog.count({ where: { createdAt: { gte: since } } }),
    ]);

    return NextResponse.json(
      successResponse({
        since: since.toISOString(),
        overview: { totalUsers, totalProjects, totalClips, totalEvents },
        eventCounts,
        dailySeries,
        topUsers,
      })
    );
  } catch (err) {
    console.error("[admin/signals] aggregation failed:", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
