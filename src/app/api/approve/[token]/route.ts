/**
 * /api/approve/[token]
 *
 * GET   — fetch the clip preview behind the approval token (no auth — public)
 * POST  — record approve/reject decision
 *
 * Body (POST):
 *   { decision: "approved" | "rejected", reviewerNote?: string }
 *
 * Once recorded, the token can no longer change status.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { getDownloadPresignedUrl } from "@/lib/r2";
import { log } from "@/lib/logger";

type Params = { params: Promise<{ token: string }> };

const decisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewerNote: z.string().max(800).optional(),
});

export async function GET(_req: NextRequest, { params }: Params) {
  const { token } = await params;

  const approval = await prisma.approvalRequest.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      note: true,
      reviewerNote: true,
      reviewedAt: true,
      expiresAt: true,
      createdAt: true,
      clip: {
        select: {
          id: true,
          title: true,
          fileKey: true,
          thumbnailKey: true,
          viralScore: true,
          duration: true,
          hashtags: true,
          project: { select: { title: true } },
        },
      },
    },
  });

  if (!approval || !approval.clip) {
    return NextResponse.json(errorResponse("Onay isteği bulunamadı"), {
      status: 404,
    });
  }

  // Sign URLs (1 hour)
  const [videoUrl, thumbUrl] = await Promise.all([
    approval.clip.fileKey
      ? getDownloadPresignedUrl(approval.clip.fileKey, 3600).catch(() => null)
      : Promise.resolve(null),
    approval.clip.thumbnailKey
      ? getDownloadPresignedUrl(approval.clip.thumbnailKey, 3600).catch(() => null)
      : Promise.resolve(null),
  ]);

  return NextResponse.json(
    successResponse({
      approval: {
        id: approval.id,
        status: approval.status,
        note: approval.note,
        reviewerNote: approval.reviewerNote,
        reviewedAt: approval.reviewedAt,
        expiresAt: approval.expiresAt,
        createdAt: approval.createdAt,
        expired: approval.expiresAt < new Date(),
      },
      clip: {
        id: approval.clip.id,
        title: approval.clip.title,
        viralScore: approval.clip.viralScore,
        duration: Math.round(approval.clip.duration),
        hashtags: approval.clip.hashtags,
        projectTitle: approval.clip.project.title,
        videoUrl,
        thumbUrl,
      },
    })
  );
}

export async function POST(req: NextRequest, { params }: Params) {
  const { token } = await params;

  // Rate limit per token + IP — anonymous reviewers
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rl = await rateLimit(`approve:${token}:${ip}`, 10, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla deneme."), {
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
  const parsed = decisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz karar"), { status: 400 });
  }

  const approval = await prisma.approvalRequest.findUnique({
    where: { token },
    select: {
      id: true,
      status: true,
      expiresAt: true,
      clipId: true,
      requestedBy: true,
    },
  });

  if (!approval) {
    return NextResponse.json(errorResponse("Onay isteği bulunamadı"), {
      status: 404,
    });
  }
  if (approval.status !== "pending") {
    return NextResponse.json(
      errorResponse("Karar zaten verilmiş, değiştirilemez"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }
  if (approval.expiresAt < new Date()) {
    await prisma.approvalRequest.update({
      where: { id: approval.id },
      data: { status: "expired" },
    });
    return NextResponse.json(errorResponse("Süre dolmuş"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const updated = await prisma.approvalRequest.update({
    where: { id: approval.id },
    data: {
      status: parsed.data.decision,
      reviewerNote: parsed.data.reviewerNote ?? null,
      reviewedAt: new Date(),
    },
    select: { id: true, status: true, reviewedAt: true, reviewerNote: true },
  });

  log.info("approval.decided", {
    approvalId: approval.id,
    clipId: approval.clipId,
    requestedBy: approval.requestedBy,
    decision: parsed.data.decision,
  });

  // Email the clip owner about the decision. Fire-and-forget so we don't
  // block the reviewer's response.
  void (async () => {
    const [owner, clip] = await Promise.all([
      prisma.user.findUnique({
        where: { id: approval.requestedBy },
        select: { name: true, email: true },
      }),
      prisma.clip.findUnique({
        where: { id: approval.clipId },
        select: { title: true },
      }),
    ]);
    if (!owner?.email) return;
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? "https://clipforge.app";
    const { approvalDecisionEmail, sendEmail } = await import("@/lib/email");
    const tpl = approvalDecisionEmail({
      ownerName: owner.name ?? owner.email.split("@")[0],
      clipTitle: clip?.title ?? "Klip",
      decision: parsed.data.decision,
      reviewerNote: parsed.data.reviewerNote ?? null,
      clipUrl: `${baseUrl}/share/${approval.clipId}`,
    });
    await sendEmail({
      to: owner.email,
      subject: tpl.subject,
      html: tpl.html,
      text: tpl.text,
    });
  })();

  return NextResponse.json(successResponse({ approval: updated }), {
    headers: rateLimitHeaders(rl),
  });
}
