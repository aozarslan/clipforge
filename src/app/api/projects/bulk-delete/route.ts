/**
 * POST /api/projects/bulk-delete
 *
 * Body: { ids: string[] }
 * Deletes multiple projects (and their clips + R2 objects) in a single request.
 * Used by the /projects page bulk-action bar.
 *
 * Returns:
 *   { deleted: string[], failed: string[] }
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/r2";
import { successResponse, errorResponse } from "@/lib/validations";

const bodySchema = z.object({
  ids: z.array(z.string().cuid()).min(1).max(50),
});

export async function POST(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Fetch all candidates with R2 keys in one query. Filter by ownership.
  const projects = await prisma.project.findMany({
    where: { id: { in: body.ids }, userId: authUser.id },
    select: {
      id: true,
      sourceFileKey: true,
      clips: {
        select: {
          fileKey: true,
          thumbnailKey: true,
          subtitleFileKey: true,
          hook: true,
        },
      },
    },
  });

  const ownedIds = new Set(projects.map((p) => p.id));
  const failed = body.ids.filter((id) => !ownedIds.has(id));

  // Best-effort R2 cleanup. Don't block the DB delete on R2 failures.
  const r2Keys: string[] = [];
  for (const project of projects) {
    if (project.sourceFileKey) r2Keys.push(project.sourceFileKey);
    for (const clip of project.clips) {
      if (clip.fileKey) r2Keys.push(clip.fileKey);
      if (clip.thumbnailKey) r2Keys.push(clip.thumbnailKey);
      if (clip.subtitleFileKey) r2Keys.push(clip.subtitleFileKey);
      const hook = clip.hook as Record<string, unknown> | null;
      if (typeof hook?.watermarkedFileKey === "string") {
        r2Keys.push(hook.watermarkedFileKey);
      }
    }
  }
  await Promise.allSettled(r2Keys.map((key) => deleteObject(key)));

  // Cascading delete handles clips via Prisma's onDelete: Cascade.
  const deleteResult = await prisma.project.deleteMany({
    where: { id: { in: Array.from(ownedIds) }, userId: authUser.id },
  });

  await prisma.usageLog.create({
    data: {
      userId: authUser.id,
      action: "bulk_delete_projects",
      creditsUsed: 0,
      metadata: {
        requested: body.ids.length,
        deleted: deleteResult.count,
        r2KeysDeleted: r2Keys.length,
      } as object,
    },
  });

  return NextResponse.json(
    successResponse({
      deleted: Array.from(ownedIds),
      failed,
      r2KeysDeleted: r2Keys.length,
    })
  );
}
