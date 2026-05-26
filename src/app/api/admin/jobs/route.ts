/**
 * /api/admin/jobs
 *
 * GET — live BullMQ queue snapshot. Per-queue counts (waiting / active /
 *       delayed / failed) + sample of last 20 failed jobs with error stack.
 *
 * Auth: admin email OR AGENCY.
 * Rate: 30/5min (live-polling friendly).
 */

import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { QUEUE_NAMES } from "@/lib/constants";
import { Queue } from "bullmq";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

interface QueueSnapshot {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
  failedSample: Array<{
    id: string;
    name: string;
    failedReason: string;
    attemptsMade: number;
    timestamp: number;
  }>;
}

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { email: true, plan: true },
  });
  if (
    !dbUser ||
    (!ADMIN_EMAILS.has(dbUser.email.toLowerCase()) && dbUser.plan !== "AGENCY")
  ) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }

  const rl = await rateLimit(`admin-jobs:${authUser.id}`, 30, 300);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const queueNames = Object.values(QUEUE_NAMES);
  const snapshots: QueueSnapshot[] = await Promise.all(
    queueNames.map(async (name) => {
      const q = new Queue(name, { connection: redis });
      try {
        const [waiting, active, delayed, failed, completed, failedJobs] =
          await Promise.all([
            q.getWaitingCount(),
            q.getActiveCount(),
            q.getDelayedCount(),
            q.getFailedCount(),
            q.getCompletedCount(),
            q.getFailed(0, 19),
          ]);
        return {
          name,
          waiting,
          active,
          delayed,
          failed,
          completed,
          failedSample: failedJobs.map((j) => ({
            id: j.id ?? "—",
            name: j.name,
            failedReason: (j.failedReason ?? "").slice(0, 240),
            attemptsMade: j.attemptsMade,
            timestamp: j.timestamp,
          })),
        };
      } finally {
        await q.close().catch(() => null);
      }
    })
  );

  // Aggregate totals
  const totals = snapshots.reduce(
    (acc, s) => ({
      waiting: acc.waiting + s.waiting,
      active: acc.active + s.active,
      delayed: acc.delayed + s.delayed,
      failed: acc.failed + s.failed,
      completed: acc.completed + s.completed,
    }),
    { waiting: 0, active: 0, delayed: 0, failed: 0, completed: 0 }
  );

  return NextResponse.json(
    successResponse({ queues: snapshots, totals }),
    { headers: rateLimitHeaders(rl) }
  );
}
