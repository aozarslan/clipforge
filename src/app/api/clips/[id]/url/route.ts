import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { getDownloadPresignedUrl } from "@/lib/r2";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      fileKey: true,
      hook: true,
      project: { select: { userId: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (!clip.fileKey) {
    return NextResponse.json({ error: "Clip not ready" }, { status: 409 });
  }

  // FREE plan users receive the watermarked version when available
  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  const hook = clip.hook as Record<string, unknown> | null;
  const serveKey =
    dbUser?.plan === "FREE" && typeof hook?.watermarkedFileKey === "string"
      ? (hook.watermarkedFileKey as string)
      : clip.fileKey;

  const url = await getDownloadPresignedUrl(serveKey, 3600);

  return NextResponse.json({ url }, {
    headers: {
      // Allow client to cache the presigned URL for 50 min
      "Cache-Control": "private, max-age=3000",
    },
  });
}
