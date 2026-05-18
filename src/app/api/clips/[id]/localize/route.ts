/**
 * /api/clips/[id]/localize
 *
 * POST — translate this clip's title/hook/caption/hashtags into N target
 *        locales and persist as ClipLocalization rows.
 * GET  — list existing localizations for this clip.
 *
 * Body (POST): { targets: TargetLocale[] }  // max 4 at a time
 *
 * Cost: ~1 OpenAI call per target locale, gpt-4o-mini. No credit deduction
 * yet (Phase 1 feature) — will charge per locale when we wire pricing.
 *
 * Auth: clip owner. Rate limit: 20 / hr / user.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import {
  SUPPORTED_TARGETS,
  translateContent,
  type TargetLocale,
} from "@/lib/translate";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  targets: z.array(z.enum(SUPPORTED_TARGETS)).min(1).max(4),
});

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

async function getClipForOwner(clipId: string, userId: string) {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      hashtags: true,
      project: {
        select: { userId: true, outputLanguage: true },
      },
    },
  });
  if (!clip || clip.project.userId !== userId) return null;
  return clip;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const clip = await getClipForOwner(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const localizations = await prisma.clipLocalization.findMany({
    where: { clipId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      locale: true,
      title: true,
      hook: true,
      caption: true,
      hashtags: true,
      renderedFileKey: true,
      createdAt: true,
    },
  });

  return NextResponse.json(successResponse({ localizations }));
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`localize:${authUser.id}`, 20, 3600);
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
    return NextResponse.json(
      errorResponse("Geçersiz hedef diller (max 4, desteklenenler arasından)"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  const clip = await getClipForOwner(clipId, authUser.id);
  if (!clip) {
    return NextResponse.json(errorResponse("Not found"), {
      status: 404,
      headers: rateLimitHeaders(rl),
    });
  }

  const translations = await translateContent({
    sourceLanguage: clip.project.outputLanguage,
    text: {
      title: clip.title,
      hook: extractText(clip.hook),
      caption: extractText(clip.caption),
      hashtags: clip.hashtags,
    },
    targets: parsed.data.targets as TargetLocale[],
  });

  if (translations.length === 0) {
    return NextResponse.json(
      errorResponse("Çeviri üretilemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  // Upsert each locale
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

  log.info("localize.completed", {
    userId: authUser.id,
    clipId,
    locales: translations.map((t) => t.locale),
  });

  return NextResponse.json(
    successResponse({ localizations: translations }),
    { headers: rateLimitHeaders(rl) }
  );
}
