/**
 * POST /api/clips/[id]/distribute
 *
 * Cross-platform 1-click distribution. From the existing 9:16 master clip,
 * we orchestrate everything needed to publish across N platforms in one call:
 *
 *   • For each non-9:16 aspect target → enqueue `render-aspect:queue`
 *   • For each non-source language → POST internal /localize
 *   • Schedule them on consecutive prime-time slots (Wed/Thu/Sun 19:00)
 *
 * Body:
 *   {
 *     platforms: ("tiktok"|"shorts"|"reels"|"x"|"instagram")[],
 *     locales?: ("en"|"es"|"de"|"fr"|"pt"|"ar"|"ru"|"ja")[],
 *     startDate?: "YYYY-MM-DD"  // first prime slot to use, default = next Wed
 *   }
 *
 * Returns: { scheduled: number, queued: { aspect[], localize[] } }
 *
 * Auth: clip owner. Rate limit: 10 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import {
  SUPPORTED_TARGETS,
  translateContent,
  type TargetLocale,
} from "@/lib/translate";

type Params = { params: Promise<{ id: string }> };

const PLATFORMS = ["tiktok", "shorts", "reels", "x", "instagram"] as const;
type Platform = (typeof PLATFORMS)[number];

const bodySchema = z.object({
  platforms: z.array(z.enum(PLATFORMS)).min(1).max(5),
  locales: z.array(z.enum(SUPPORTED_TARGETS)).max(4).optional(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

/** Maps platforms → the aspect ratio they prefer. */
const PLATFORM_ASPECT: Record<Platform, "9:16" | "1:1" | "16:9"> = {
  tiktok: "9:16",
  shorts: "9:16",
  reels: "9:16",
  x: "16:9",
  instagram: "1:1",
};

/** Returns the next Wed/Thu/Sun at 19:00 local time from a given start. */
function nextPrimeSlot(after: Date): Date {
  const d = new Date(after);
  d.setHours(19, 0, 0, 0);
  while (true) {
    const dow = d.getDay(); // 0 Sun, 3 Wed, 4 Thu
    if (dow === 0 || dow === 3 || dow === 4) {
      if (d.getTime() > after.getTime()) return d;
    }
    d.setDate(d.getDate() + 1);
    d.setHours(19, 0, 0, 0);
  }
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`distribute:${authUser.id}`, 10, 3600);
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

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      status: true,
      fileKey: true,
      title: true,
      hook: true,
      caption: true,
      hashtags: true,
      project: { select: { userId: true, outputLanguage: true } },
    },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }
  if (clip.status !== "READY" || !clip.fileKey) {
    return NextResponse.json(
      errorResponse("Klip henüz hazır değil"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // ── 1. Aspect renders ────────────────────────────────────────────────────
  const aspectsNeeded = new Set<"1:1" | "16:9">();
  for (const p of parsed.data.platforms) {
    const aspect = PLATFORM_ASPECT[p];
    if (aspect === "1:1" || aspect === "16:9") aspectsNeeded.add(aspect);
  }

  const aspectJobs: Array<{ aspect: string; jobId: string | null }> = [];
  for (const aspect of aspectsNeeded) {
    try {
      const jobId = await redis.xadd(
        "render-aspect:queue",
        "*",
        "clipId",
        clip.id,
        "aspect",
        aspect,
        "userId",
        authUser.id,
        "sourceKey",
        clip.fileKey,
        "enqueuedAt",
        String(Date.now())
      );
      aspectJobs.push({ aspect, jobId: jobId ?? null });
    } catch (err) {
      log.warn("distribute.aspect_enqueue_failed", {
        aspect,
        error: err instanceof Error ? err.message : String(err),
      });
      aspectJobs.push({ aspect, jobId: null });
    }
  }

  // ── 2. Localizations (if requested) ──────────────────────────────────────
  const locales = parsed.data.locales ?? [];
  const localizedCount = await (async () => {
    if (locales.length === 0) return 0;
    const translations = await translateContent({
      sourceLanguage: clip.project.outputLanguage,
      text: {
        title: clip.title,
        hook: extractText(clip.hook),
        caption: extractText(clip.caption),
        hashtags: clip.hashtags,
      },
      targets: locales as TargetLocale[],
    });
    if (translations.length === 0) return 0;
    await Promise.all(
      translations.map((t) =>
        prisma.clipLocalization.upsert({
          where: { clipId_locale: { clipId, locale: t.locale } },
          create: {
            clipId,
            locale: t.locale,
            title: t.title,
            hook: t.hook,
            caption: t.caption,
            hashtags: t.hashtags,
            subtitle: t.subtitle,
          },
          update: {
            title: t.title,
            hook: t.hook,
            caption: t.caption,
            hashtags: t.hashtags,
            subtitle: t.subtitle,
          },
        })
      )
    );
    return translations.length;
  })();

  // ── 3. Schedule each platform on consecutive prime slots ────────────────
  // For v1 the underlying Clip row only has ONE scheduledFor field, so we
  // can't simultaneously schedule the master clip to 5 platforms. The clean
  // model is: schedule the platform with the LOWEST friction first
  // (the source platform — tiktok if requested), and the rest go into a
  // "queued for distribution" UsageLog the user can pick up later.
  const startBase = parsed.data.startDate
    ? new Date(parsed.data.startDate + "T19:00:00")
    : new Date();
  let cursor = startBase;
  const distributionPlan: Array<{
    platform: Platform;
    scheduledFor: string;
  }> = [];

  for (const p of parsed.data.platforms) {
    const slot = nextPrimeSlot(cursor);
    distributionPlan.push({
      platform: p,
      scheduledFor: slot.toISOString(),
    });
    cursor = new Date(slot.getTime() + 60 * 60 * 1000); // next slot must be later
  }

  // Set the master clip's schedule to the first platform's slot
  const firstSlot = distributionPlan[0];
  if (firstSlot) {
    await prisma.clip.update({
      where: { id: clipId },
      data: {
        scheduledFor: new Date(firstSlot.scheduledFor),
        scheduledPlatform: firstSlot.platform,
      },
    });
  }

  // Log full plan so we can pick up the rest in the UI
  await prisma.usageLog.create({
    data: {
      userId: authUser.id,
      action: "cross_platform_distribute",
      creditsUsed: 0,
      metadata: {
        clipId,
        platforms: parsed.data.platforms,
        locales,
        distributionPlan,
        aspectJobs,
        localizedCount,
      } as object,
    },
  });

  log.info("distribute.completed", {
    userId: authUser.id,
    clipId,
    platforms: parsed.data.platforms.length,
    locales: locales.length,
    aspects: aspectJobs.length,
  });

  return NextResponse.json(
    successResponse({
      scheduled: distributionPlan.length,
      queued: {
        aspect: aspectJobs,
        localizedCount,
      },
      distributionPlan,
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
