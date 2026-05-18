/**
 * /api/templates
 *
 * GET   — list user's project templates
 * POST  — create a new template
 *
 * Templates are reusable playbooks: outputLanguage, subtitleStyle,
 * targetDuration, hashtagSeed, promptOverrides. Applied at project creation
 * so every new upload follows the same brand voice without re-config.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  outputLanguage: z.enum(["tr", "en", "auto"]).default("tr"),
  subtitleStyle: z
    .enum(["tiktok", "bold", "minimal", "none"])
    .default("tiktok"),
  targetDuration: z.number().int().min(10).max(120).default(30),
  hashtagSeed: z.array(z.string().min(1).max(48)).max(15).default([]),
  promptOverrides: z.record(z.string(), z.unknown()).optional().nullable(),
  isDefault: z.boolean().default(false),
});

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const templates = await prisma.projectTemplate.findMany({
    where: { userId: authUser.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      outputLanguage: true,
      subtitleStyle: true,
      targetDuration: true,
      hashtagSeed: true,
      promptOverrides: true,
      isDefault: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return NextResponse.json(successResponse({ templates }));
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`templates:create:${authUser.id}`, 30, 3600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek."),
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

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      errorResponse("Geçersiz form verisi"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  const data = parsed.data;

  // Soft cap: a user can have at most 20 templates
  const count = await prisma.projectTemplate.count({
    where: { userId: authUser.id },
  });
  if (count >= 20) {
    return NextResponse.json(
      errorResponse("En fazla 20 şablon kaydedebilirsin. Önce eski bir tane sil."),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // If user wants this as default, clear other defaults atomically
  const created = await prisma.$transaction(async (tx) => {
    if (data.isDefault) {
      await tx.projectTemplate.updateMany({
        where: { userId: authUser.id, isDefault: true },
        data: { isDefault: false },
      });
    }
    return tx.projectTemplate.create({
      data: {
        userId: authUser.id,
        name: data.name,
        outputLanguage: data.outputLanguage,
        subtitleStyle: data.subtitleStyle,
        targetDuration: data.targetDuration,
        hashtagSeed: data.hashtagSeed,
        promptOverrides:
          data.promptOverrides == null
            ? Prisma.JsonNull
            : (data.promptOverrides as Prisma.InputJsonValue),
        isDefault: data.isDefault,
      },
    });
  });

  log.info("template.created", {
    userId: authUser.id,
    templateId: created.id,
    isDefault: created.isDefault,
  });

  return NextResponse.json(successResponse({ template: created }), {
    headers: rateLimitHeaders(rl),
  });
}
