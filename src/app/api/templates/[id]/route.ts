/**
 * /api/templates/[id]
 *
 * PATCH — update
 * DELETE — remove
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  outputLanguage: z.enum(["tr", "en", "auto"]).optional(),
  subtitleStyle: z.enum(["tiktok", "bold", "minimal", "none"]).optional(),
  targetDuration: z.number().int().min(10).max(120).optional(),
  hashtagSeed: z.array(z.string().min(1).max(48)).max(15).optional(),
  promptOverrides: z.record(z.string(), z.unknown()).optional().nullable(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const template = await prisma.projectTemplate.findUnique({
    where: { id },
    select: { userId: true },
  });
  if (!template || template.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz veri"), { status: 400 });
  }
  const data = parsed.data;

  const updated = await prisma.$transaction(async (tx) => {
    if (data.isDefault === true) {
      await tx.projectTemplate.updateMany({
        where: { userId: authUser.id, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }
    const updateData: Prisma.ProjectTemplateUpdateInput = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.outputLanguage) updateData.outputLanguage = data.outputLanguage;
    if (data.subtitleStyle) updateData.subtitleStyle = data.subtitleStyle;
    if (data.targetDuration !== undefined)
      updateData.targetDuration = data.targetDuration;
    if (data.hashtagSeed !== undefined) updateData.hashtagSeed = data.hashtagSeed;
    if (data.promptOverrides !== undefined) {
      updateData.promptOverrides =
        data.promptOverrides == null
          ? Prisma.JsonNull
          : (data.promptOverrides as Prisma.InputJsonValue);
    }
    if (data.isDefault !== undefined) updateData.isDefault = data.isDefault;

    return tx.projectTemplate.update({
      where: { id },
      data: updateData,
    });
  });

  log.info("template.updated", { userId: authUser.id, templateId: id });

  return NextResponse.json(successResponse({ template: updated }));
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const template = await prisma.projectTemplate.findUnique({
    where: { id },
    select: { userId: true },
  });
  if (!template || template.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  await prisma.projectTemplate.delete({ where: { id } });
  log.info("template.deleted", { userId: authUser.id, templateId: id });

  return NextResponse.json(successResponse({ deleted: true }));
}
