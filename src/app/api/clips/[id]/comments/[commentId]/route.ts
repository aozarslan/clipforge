/**
 * DELETE /api/clips/[id]/comments/[commentId]
 *
 * Soft-delete (sets deletedAt). Only the author may delete their own comment.
 * Clip owner can delete any comment on their clip.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

type Params = { params: Promise<{ id: string; commentId: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id: clipId, commentId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const comment = await prisma.clipComment.findUnique({
    where: { id: commentId },
    select: {
      authorId: true,
      clipId: true,
      deletedAt: true,
    },
  });
  if (!comment || comment.clipId !== clipId) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }
  if (comment.deletedAt) {
    return NextResponse.json(successResponse({ deleted: true }));
  }

  // Resolve clip owner
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } } },
  });
  const isOwner = clip?.project.userId === authUser.id;
  const isAuthor = comment.authorId === authUser.id;

  if (!isOwner && !isAuthor) {
    return NextResponse.json(errorResponse("Yetki yok"), { status: 403 });
  }

  await prisma.clipComment.update({
    where: { id: commentId },
    data: { deletedAt: new Date() },
  });

  log.info("clip_comment.deleted", {
    userId: authUser.id,
    commentId,
    clipId,
    by: isOwner ? "owner" : "author",
  });

  return NextResponse.json(successResponse({ deleted: true }));
}
