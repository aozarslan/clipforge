/**
 * /api/clips/[id]/comments
 *
 * GET   — list comments on a clip (auth required, clip owner or team member)
 * POST  — add a comment
 *
 * Comment access: the clip's project owner OR any user in their team.
 * Comments are NOT visible to the public /share viewer.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

type Params = { params: Promise<{ id: string }> };

const createSchema = z.object({
  body: z.string().min(1).max(2000),
  parentId: z.string().optional().nullable(),
});

/** Returns true if the user can access this clip — owner or team member. */
async function canAccessClip(userId: string, clipId: string): Promise<boolean> {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } } },
  });
  if (!clip) return false;
  if (clip.project.userId === userId) return true;

  // Allow if the user is in the owner's team
  const ownerTeam = await prisma.team.findFirst({
    where: { ownerId: clip.project.userId },
    select: { id: true },
  });
  if (!ownerTeam) return false;
  const membership = await prisma.teamMembership.findFirst({
    where: { teamId: ownerTeam.id, userId },
    select: { id: true },
  });
  return !!membership;
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }
  if (!(await canAccessClip(authUser.id, clipId))) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const comments = await prisma.clipComment.findMany({
    where: { clipId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      body: true,
      authorId: true,
      parentId: true,
      deletedAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  // Resolve authors
  const authorIds = Array.from(new Set(comments.map((c) => c.authorId)));
  const authors = authorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: { id: true, name: true, email: true, avatarUrl: true },
      })
    : [];
  const map = new Map(authors.map((a) => [a.id, a]));

  return NextResponse.json(
    successResponse({
      comments: comments.map((c) => ({
        id: c.id,
        body: c.deletedAt ? "[silindi]" : c.body,
        parentId: c.parentId,
        deleted: c.deletedAt != null,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        author: {
          id: c.authorId,
          name: map.get(c.authorId)?.name ?? null,
          email: map.get(c.authorId)?.email ?? null,
          avatarUrl: map.get(c.authorId)?.avatarUrl ?? null,
        },
      })),
    })
  );
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`clip-comment:${authUser.id}`, 60, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  if (!(await canAccessClip(authUser.id, clipId))) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz yorum"), { status: 400 });
  }

  // If parentId given, verify it belongs to this clip
  if (parsed.data.parentId) {
    const parent = await prisma.clipComment.findUnique({
      where: { id: parsed.data.parentId },
      select: { clipId: true },
    });
    if (!parent || parent.clipId !== clipId) {
      return NextResponse.json(errorResponse("Parent yorum geçersiz"), {
        status: 400,
      });
    }
  }

  const created = await prisma.clipComment.create({
    data: {
      clipId,
      authorId: authUser.id,
      body: parsed.data.body.trim(),
      parentId: parsed.data.parentId ?? null,
    },
  });

  log.info("clip_comment.created", {
    userId: authUser.id,
    clipId,
    commentId: created.id,
  });

  return NextResponse.json(
    successResponse({ comment: created }),
    { headers: rateLimitHeaders(rl) }
  );
}
