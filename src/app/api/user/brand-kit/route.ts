/**
 * Brand Kit endpoints — user'ın brandColor + brandLogoKey + brandName ayarları.
 *
 * GET  /api/user/brand-kit     — current brand kit
 * PATCH /api/user/brand-kit    — update one or more fields
 * POST /api/user/brand-kit/logo — get presigned upload URL for logo
 *
 * Brand kit her şeyde kullanılacak:
 *  - Watermark overlay rengi
 *  - Share page OG card
 *  - 1080×1080 poster generator
 *  - PDF report header (ileride)
 *
 * AGENCY plan'da brand kit zorunlu — beyaz-etiketli teslim.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { getUploadPresignedUrl } from "@/lib/r2";
import { errorResponse, successResponse } from "@/lib/validations";

// Hex color validator: #RGB or #RRGGBB
const HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const patchSchema = z.object({
  brandColor: z
    .string()
    .trim()
    .refine((v) => v === "" || HEX_COLOR.test(v), "Hex renk kodu gerekli (örn: #7c3aed)")
    .nullable()
    .optional(),
  brandLogoKey: z.string().trim().max(200).nullable().optional(),
  brandName: z.string().trim().max(60).nullable().optional(),
});

// ---------------------------------------------------------------------------
// GET
// ---------------------------------------------------------------------------

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: {
      brandColor: true,
      brandLogoKey: true,
      brandName: true,
      plan: true,
    },
  });

  if (!user) {
    return NextResponse.json(errorResponse("Kullanıcı bulunamadı"), { status: 404 });
  }

  return NextResponse.json(
    successResponse({
      brandColor: user.brandColor,
      brandLogoKey: user.brandLogoKey,
      brandName: user.brandName,
      // FREE plan brand kit'i göremez (gating)
      available: user.plan !== "FREE",
      plan: user.plan,
    })
  );
}

// ---------------------------------------------------------------------------
// PATCH
// ---------------------------------------------------------------------------

export async function PATCH(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  let body: z.infer<typeof patchSchema>;
  try {
    body = patchSchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Plan gating: FREE users can't customize brand kit
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  if (!user) {
    return NextResponse.json(errorResponse("Kullanıcı bulunamadı"), { status: 404 });
  }
  if (user.plan === "FREE") {
    return NextResponse.json(
      errorResponse("Brand Kit özelliği STARTER plan ve üzeri için. Planı yükselt."),
      { status: 402 }
    );
  }

  const updated = await prisma.user.update({
    where: { id: authUser.id },
    data: {
      ...(body.brandColor !== undefined && { brandColor: body.brandColor || null }),
      ...(body.brandLogoKey !== undefined && { brandLogoKey: body.brandLogoKey || null }),
      ...(body.brandName !== undefined && { brandName: body.brandName || null }),
    },
    select: { brandColor: true, brandLogoKey: true, brandName: true },
  });

  return NextResponse.json(successResponse(updated));
}

// ---------------------------------------------------------------------------
// POST — presigned URL for logo upload
// ---------------------------------------------------------------------------

const logoUploadSchema = z.object({
  contentType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  // optional client-provided extension override
  ext: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  let body: z.infer<typeof logoUploadSchema>;
  try {
    body = logoUploadSchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Plan gating
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  if (user?.plan === "FREE") {
    return NextResponse.json(
      errorResponse("Brand Kit özelliği STARTER plan ve üzeri için"),
      { status: 402 }
    );
  }

  const ext = body.ext ?? body.contentType.split("/")[1] ?? "png";
  const key = `brand/${authUser.id}/logo-${Date.now()}.${ext}`;

  try {
    const uploadUrl = await getUploadPresignedUrl(key, body.contentType, 900);
    return NextResponse.json(successResponse({ uploadUrl, key }));
  } catch (err) {
    console.error("[brand-kit] presigned URL failed:", err);
    return NextResponse.json(errorResponse("Upload URL üretilemedi"), { status: 500 });
  }
}
