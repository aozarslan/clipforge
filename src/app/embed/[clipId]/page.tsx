/**
 * Embed widget — third-party sites embed a ClipForge clip via iframe.
 *
 * Usage:
 *   <iframe src="https://clipforge.app/embed/[clipId]" width="360" height="640" frameborder="0" allowfullscreen></iframe>
 *
 * Minimal chrome: just video + ClipForge watermark in corner.
 * No auth, public access, served with permissive iframe headers.
 */

import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDownloadPresignedUrl } from "@/lib/r2";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ clipId: string }>;
}

export default async function EmbedPage({ params }: Props) {
  const { clipId } = await params;

  const clip = await prisma.clip
    .findUnique({
      where: { id: clipId },
      select: {
        status: true,
        fileKey: true,
        thumbnailKey: true,
        viralScore: true,
        duration: true,
      },
    })
    .catch(() => null);

  if (!clip || clip.status !== "READY" || !clip.fileKey) {
    notFound();
  }

  const [videoUrl, thumbUrl] = await Promise.all([
    getDownloadPresignedUrl(clip.fileKey, 3600).catch(() => null),
    clip.thumbnailKey ? getDownloadPresignedUrl(clip.thumbnailKey, 3600).catch(() => null) : Promise.resolve(null),
  ]);

  if (!videoUrl) notFound();

  return (
    <main className="flex h-screen w-screen items-center justify-center bg-black p-0 m-0">
      <div className="relative h-full w-full overflow-hidden bg-black">
        <video
          src={videoUrl}
          poster={thumbUrl ?? undefined}
          controls
          playsInline
          preload="metadata"
          className="h-full w-full object-contain"
        />

        {/* Top-right viral score */}
        {clip.viralScore != null && (
          <div className="absolute right-3 top-3 rounded-full bg-violet-600/90 px-2.5 py-1 text-[11px] font-extrabold text-white backdrop-blur">
            🔥 {Math.round(clip.viralScore)}
          </div>
        )}

        {/* Bottom-left ClipForge watermark */}
        <Link
          href={`/share/${clipId}`}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-black/80"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded bg-gradient-to-br from-violet-500 to-pink-500 text-[8px] font-black">
            CF
          </span>
          ClipForge
        </Link>
      </div>
    </main>
  );
}
