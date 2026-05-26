/**
 * POST /api/admin/jobs/[queue]/retry
 *
 * Body: { jobId: string } — retries a single failed job.
 *       { jobId: "*" }    — retries ALL failed jobs in the queue (use with care).
 *
 * Auth: admin email OR AGENCY.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { QUEUE_NAMES } from "@/lib/constants";
import { Queue } from "bullmq";
import { log } from "@/lib/logger";

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS ?? "aliozarslanse@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
);

const VALID_QUEUES: Set<string> = new Set<string>(Object.values(QUEUE_NAMES));

const bodySchema = z.object({
  jobId: z.string().min(1).max(120),
});

type Params = { params: Promise<{ queue: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const { queue: queueName } = await params;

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

  if (!VALID_QUEUES.has(queueName)) {
    return NextResponse.json(errorResponse("Bilinmeyen queue"), { status: 400 });
  }

  const rl = await rateLimit(`admin-retry:${authUser.id}`, 30, 300);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz body"), { status: 400 });
  }

  const q = new Queue(queueName, { connection: redis });

  try {
    if (parsed.data.jobId === "*") {
      const failed = await q.getFailed();
      let count = 0;
      for (const j of failed) {
        try {
          await j.retry();
          count++;
        } catch {
          // skip stuck jobs
        }
      }
      log.info("admin.bulk_retry", {
        adminId: authUser.id,
        queue: queueName,
        count,
      });
      return NextResponse.json(
        successResponse({ retried: count, queue: queueName }),
        { headers: rateLimitHeaders(rl) }
      );
    }

    const job = await q.getJob(parsed.data.jobId);
    if (!job) {
      return NextResponse.json(errorResponse("Job bulunamadı"), {
        status: 404,
        headers: rateLimitHeaders(rl),
      });
    }
    await job.retry();
    log.info("admin.retry", {
      adminId: authUser.id,
      queue: queueName,
      jobId: job.id,
    });
    return NextResponse.json(
      successResponse({ retried: 1, jobId: job.id }),
      { headers: rateLimitHeaders(rl) }
    );
  } finally {
    await q.close().catch(() => null);
  }
}
