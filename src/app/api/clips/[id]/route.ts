import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse } from "@/lib/validations";

type Params = { params: Promise<{ id: string }> };

// Only expose fields the user is allowed to edit
const patchSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  caption: z
    .object({
      tiktok: z.string().max(300).optional(),
      instagram: z.string().max(300).optional(),
      youtube_shorts: z.string().max(300).optional(),
    })
    .optional(),
  hook: z
    .object({
      text: z.string().max(200).optional(),
    })
    .passthrough() // allow other hook metadata to flow through untouched
    .optional(),
  hashtags: z.array(z.string().max(100).regex(/^[^#\s]+$/)).max(30).optional(),
});

// ---------------------------------------------------------------------------
// GET /api/clips/[id]
// ---------------------------------------------------------------------------

export async function GET(_request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      status: true,
      startTime: true,
      endTime: true,
      duration: true,
      viralScore: true,
      fileKey: true,
      thumbnailKey: true,
      subtitleFileKey: true,
      caption: true,
      hook: true,
      hashtags: true,
      tiktokReady: true,
      reelsReady: true,
      shortsReady: true,
      createdAt: true,
      updatedAt: true,
      project: {
        select: { userId: true, title: true, id: true },
      },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  return NextResponse.json(successResponse(clip));
}

// ---------------------------------------------------------------------------
// PATCH /api/clips/[id]
// Update user-editable fields (caption, hook text, hashtags, title)
// ---------------------------------------------------------------------------

export async function PATCH(request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  if (Object.keys(body).length === 0) {
    return NextResponse.json(errorResponse("No fields to update"), { status: 400 });
  }

  // Ownership check
  const existing = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      hook: true,
      project: { select: { userId: true } },
    },
  });

  if (!existing || existing.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // For hook: merge with existing to preserve system fields (excerpt, content_type, etc.)
  let hookUpdate: object | undefined;
  if (body.hook !== undefined) {
    const existingHook = (existing.hook ?? {}) as Record<string, unknown>;
    hookUpdate = { ...existingHook, ...body.hook };
  }

  const updated = await prisma.clip.update({
    where: { id: clipId },
    data: {
      ...(body.title !== undefined && { title: body.title }),
      ...(body.caption !== undefined && { caption: body.caption as object }),
      ...(hookUpdate !== undefined && { hook: hookUpdate }),
      ...(body.hashtags !== undefined && { hashtags: body.hashtags }),
    },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      hashtags: true,
      updatedAt: true,
    },
  });

  return NextResponse.json(successResponse(updated));
}
