/**
 * /api/clips/[id]/approvals
 *
 * POST — create an approval request for a clip
 * GET  — list approval requests on this clip
 *
 * Body (POST):
 *   { note?: string, expiresInDays?: number (1-30, default 7) }
 *
 * Generates a tokenized public URL /approve/[token] that the reviewer opens
 * to approve/reject without needing a ClipForge account.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";
import { randomBytes } from "node:crypto";

type Params = { params: Promise<{ id: string }> };

const createSchema = z.object({
  note: z.string().max(400).optional(),
  expiresInDays: z.number().int().min(1).max(30).optional().default(7),
  /** If provided, sends an email to this address with the accept link. */
  reviewerEmail: z.email().optional(),
});

function makeToken(): string {
  return randomBytes(24).toString("base64url");
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  // Only clip owner can list (privacy)
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } } },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const requests = await prisma.approvalRequest.findMany({
    where: { clipId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      token: true,
      status: true,
      note: true,
      reviewerNote: true,
      reviewedAt: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json(successResponse({ requests }));
}

export async function POST(req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`approval:${authUser.id}`, 30, 3600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: { project: { select: { userId: true } }, status: true },
  });
  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }
  if (clip.status !== "READY") {
    return NextResponse.json(
      errorResponse("Sadece hazır klipler için onay isteği oluşturulabilir"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    // empty body is fine
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz body"), {
      status: 400,
      headers: rateLimitHeaders(rl),
    });
  }

  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000
  );

  const created = await prisma.approvalRequest.create({
    data: {
      clipId,
      requestedBy: authUser.id,
      token: makeToken(),
      note: parsed.data.note ?? null,
      expiresAt,
    },
  });

  log.info("approval.created", {
    userId: authUser.id,
    clipId,
    approvalId: created.id,
    emailRequested: !!parsed.data.reviewerEmail,
  });

  // Optional reviewer email — fire-and-forget
  if (parsed.data.reviewerEmail) {
    const requester = await prisma.user.findUnique({
      where: { id: authUser.id },
      select: { name: true, email: true },
    });
    const clipInfo = await prisma.clip.findUnique({
      where: { id: clipId },
      select: { title: true },
    });
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ?? "https://clipforge.app";
    void (async () => {
      const { approvalRequestEmail, sendEmail } = await import("@/lib/email");
      const tpl = approvalRequestEmail({
        requesterName:
          requester?.name ?? requester?.email?.split("@")[0] ?? "Bir kullanıcı",
        clipTitle: clipInfo?.title ?? "Klip",
        note: parsed.data.note ?? null,
        reviewUrl: `${baseUrl}/approve/${created.token}`,
        expiresAt,
      });
      await sendEmail({
        to: parsed.data.reviewerEmail!,
        subject: tpl.subject,
        html: tpl.html,
        text: tpl.text,
      });
    })();
  }

  return NextResponse.json(
    successResponse({
      approval: {
        id: created.id,
        token: created.token,
        status: created.status,
        note: created.note,
        expiresAt: created.expiresAt,
        approveUrl: `/approve/${created.token}`,
      },
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
