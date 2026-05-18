/**
 * POST /api/projects/bulk-schedule
 *
 * Spread the clips from the selected projects across consecutive days starting
 * from a chosen start date. Used by the Bulk Operations panel — agencies plan
 * a 2-week posting cadence in one click.
 *
 * Body:
 *   {
 *     projectIds: cuid[],
 *     startDate: "YYYY-MM-DD",
 *     hour: 0-23                   // local hour of day for every clip
 *     intervalDays: 1-7,           // gap between clips (1 = daily)
 *     platform?: "tiktok" | …
 *   }
 *
 * Algorithm: collect every READY clip across the user's projects, sort by
 * viralScore desc (publish the strongest hooks first), then assign dates
 * starting from startDate with the specified gap.
 *
 * Auth: clip owner.
 * Rate limit: 12 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const VALID_PLATFORMS = [
  "tiktok",
  "shorts",
  "reels",
  "x",
  "instagram",
] as const;

const bodySchema = z.object({
  projectIds: z.array(z.string().regex(/^c[a-z0-9]{20,}$/i)).min(1).max(20),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hour: z.number().int().min(0).max(23),
  intervalDays: z.number().int().min(1).max(7),
  platform: z.enum(VALID_PLATFORMS).optional(),
});

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`bulk-schedule:${authUser.id}`, 12, 3600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Bir saat içinde tekrar dene."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      errorResponse("Geçersiz body"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  const { projectIds, startDate, hour, intervalDays, platform } = parsed.data;

  // Validate start date
  const [yStr, mStr, dStr] = startDate.split("-");
  const start = new Date(
    Number(yStr),
    Number(mStr) - 1,
    Number(dStr),
    hour,
    0,
    0,
    0
  );
  if (Number.isNaN(start.getTime())) {
    return NextResponse.json(
      errorResponse("Geçersiz başlangıç tarihi"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Fetch clips owned by user across selected projects
  const clips = await prisma.clip.findMany({
    where: {
      project: { userId: authUser.id, id: { in: projectIds } },
      status: "READY",
    },
    orderBy: [{ viralScore: "desc" }, { createdAt: "desc" }],
    select: { id: true, viralScore: true },
  });

  if (clips.length === 0) {
    return NextResponse.json(
      errorResponse("Planlanacak hazır klip bulunamadı"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Spread across days
  const updates = clips.map((c, idx) => {
    const target = new Date(start);
    target.setDate(target.getDate() + idx * intervalDays);
    return { id: c.id, scheduledFor: target };
  });

  // Batch update — use a transaction to keep it atomic (rolls back if any one fails)
  try {
    await prisma.$transaction(
      updates.map((u) =>
        prisma.clip.update({
          where: { id: u.id },
          data: {
            scheduledFor: u.scheduledFor,
            ...(platform && { scheduledPlatform: platform }),
          },
        })
      )
    );
  } catch (err) {
    log.error("bulk-schedule.write_failed", err, {
      userId: authUser.id,
      count: updates.length,
    });
    return NextResponse.json(
      errorResponse("Planlama kaydedilemedi"),
      { status: 500, headers: rateLimitHeaders(rl) }
    );
  }

  log.info("bulk-schedule.success", {
    userId: authUser.id,
    count: updates.length,
    intervalDays,
    platform: platform ?? null,
  });

  return NextResponse.json(
    successResponse({
      scheduled: updates.length,
      firstDate: updates[0]?.scheduledFor.toISOString() ?? null,
      lastDate: updates[updates.length - 1]?.scheduledFor.toISOString() ?? null,
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
