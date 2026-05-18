import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/r2";
import { successResponse, errorResponse } from "@/lib/validations";

type Params = { params: Promise<{ id: string }> };

const patchBodySchema = z.object({
  title: z.string().trim().min(1, "Başlık boş olamaz").max(120, "Başlık en fazla 120 karakter"),
});

// ---------------------------------------------------------------------------
// GET /api/projects/[id]
// Full project detail with clips sorted by viralScore desc
// ---------------------------------------------------------------------------

export async function GET(_request: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      title: true,
      status: true,
      progress: true,
      duration: true,
      language: true,
      sourceUrl: true,
      sourceFileKey: true,
      errorMessage: true,
      createdAt: true,
      updatedAt: true,
      userId: true,
      clips: {
        orderBy: { viralScore: "desc" },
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
          caption: true,
          hook: true,
          hashtags: true,
          tiktokReady: true,
          reelsReady: true,
          shortsReady: true,
          createdAt: true,
        },
      },
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { userId: _uid, ...safeProject } = project;
  return NextResponse.json(successResponse(safeProject));
}

// ---------------------------------------------------------------------------
// PATCH /api/projects/[id]
// Rename a project (title only for now — other mutable fields can be added later).
// ---------------------------------------------------------------------------

export async function PATCH(request: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: z.infer<typeof patchBodySchema>;
  try {
    body = patchBodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Verify ownership in a single query
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const updated = await prisma.project.update({
    where: { id: projectId },
    data: { title: body.title },
    select: { id: true, title: true },
  });

  return NextResponse.json(successResponse(updated));
}

// ---------------------------------------------------------------------------
// DELETE /api/projects/[id]
// Delete project, clips, and all R2 objects
// ---------------------------------------------------------------------------

export async function DELETE(_request: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      userId: true,
      sourceFileKey: true,
      clips: {
        select: {
          id: true,
          fileKey: true,
          thumbnailKey: true,
          subtitleFileKey: true,
          hook: true,
        },
      },
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // Collect all R2 keys to delete
  const r2Keys: string[] = [];

  if (project.sourceFileKey) r2Keys.push(project.sourceFileKey);

  for (const clip of project.clips) {
    if (clip.fileKey) r2Keys.push(clip.fileKey);
    if (clip.thumbnailKey) r2Keys.push(clip.thumbnailKey);
    if (clip.subtitleFileKey) r2Keys.push(clip.subtitleFileKey);

    // Watermarked copy stored in hook JSON
    const hook = clip.hook as Record<string, unknown> | null;
    if (typeof hook?.watermarkedFileKey === "string") {
      r2Keys.push(hook.watermarkedFileKey);
    }
  }

  // Delete R2 objects concurrently (best-effort — don't fail if some are missing)
  await Promise.allSettled(r2Keys.map((key) => deleteObject(key)));

  // Cascade delete: clips are deleted via Prisma's onDelete: Cascade
  await prisma.project.delete({ where: { id: projectId } });

  // Log deletion
  await prisma.usageLog.create({
    data: {
      userId: authUser.id,
      action: "delete_project",
      creditsUsed: 0,
      metadata: {
        projectId,
        clipsDeleted: project.clips.length,
        r2KeysDeleted: r2Keys.length,
      } as object,
    },
  });

  return NextResponse.json(successResponse({ deleted: true }));
}
