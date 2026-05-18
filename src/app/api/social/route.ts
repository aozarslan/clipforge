/**
 * GET    /api/social         — list connected accounts
 * DELETE /api/social?platform=tiktok&externalId=...
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const accounts = await prisma.socialAccount.findMany({
    where: { userId: authUser.id },
    select: {
      id: true,
      platform: true,
      externalId: true,
      username: true,
      avatarUrl: true,
      status: true,
      expiresAt: true,
      lastSyncedAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(successResponse({ accounts }));
}

export async function DELETE(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json(errorResponse("id parametresi gerekli"), { status: 400 });
  }

  // Verify ownership
  const account = await prisma.socialAccount.findUnique({
    where: { id },
    select: { userId: true },
  });
  if (!account || account.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Hesap bulunamadı"), { status: 404 });
  }

  await prisma.socialAccount.delete({ where: { id } });

  return NextResponse.json(successResponse({ disconnected: true }));
}
