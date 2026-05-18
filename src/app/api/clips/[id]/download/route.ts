import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { getDownloadPresignedUrl } from "@/lib/r2";
import { errorResponse } from "@/lib/validations";

const querySchema = z.object({
  platform: z.enum(["tiktok", "reels", "shorts"]).default("tiktok"),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // Parse + validate query params
  const query = querySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams)
  );
  if (!query.success) {
    return NextResponse.json(errorResponse(query.error), { status: 400 });
  }

  const { platform } = query.data;

  // Verify ownership
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      fileKey: true,
      hook: true,
      title: true,
      duration: true,
      project: { select: { userId: true, title: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  if (!clip.fileKey) {
    return NextResponse.json(errorResponse("Clip is not ready yet"), { status: 409 });
  }

  // FREE plan users receive the watermarked version when available
  const dbUser = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: { plan: true },
  });
  const hook = clip.hook as Record<string, unknown> | null;
  const watermarkedKey =
    dbUser?.plan === "FREE" && typeof hook?.watermarkedFileKey === "string"
      ? (hook.watermarkedFileKey as string)
      : null;

  // Generate presigned URL (1 hour)
  const downloadUrl = await getDownloadPresignedUrl(watermarkedKey ?? clip.fileKey, 3600);

  // Build a descriptive filename
  const safeTitle = (clip.title ?? clip.project.title ?? "clip")
    .slice(0, 40)
    .replace(/[^a-zA-Z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

  const fileName = `clipforge-${platform}-${safeTitle}-${clipId.slice(0, 6)}.mp4`;

  return NextResponse.json({ success: true, data: { downloadUrl, fileName } });
}
