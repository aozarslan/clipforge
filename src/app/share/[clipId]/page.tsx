import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getDownloadPresignedUrl } from "@/lib/r2";

// ---------------------------------------------------------------------------
// Data fetcher (shared between page + metadata)
// ---------------------------------------------------------------------------

interface ShareClipData {
  id: string;
  title: string | null;
  caption: unknown; // JSON: { text }
  hook: unknown; // JSON: { text } or { watermarkedFileKey }
  hashtags: string[];
  viralScore: number | null;
  duration: number;
  fileKey: string | null;
  thumbnailKey: string | null;
  status: string;
  project: { id: string; createdAt: Date };
}

async function fetchClip(clipId: string): Promise<ShareClipData | null> {
  try {
    return (await prisma.clip.findUnique({
      where: { id: clipId },
      select: {
        id: true,
        title: true,
        caption: true,
        hook: true,
        hashtags: true,
        viralScore: true,
        duration: true,
        fileKey: true,
        thumbnailKey: true,
        status: true,
        project: { select: { id: true, createdAt: true } },
      },
    })) as ShareClipData | null;
  } catch {
    return null;
  }
}

/** Extract a string from a JSON column that may be either { text } or null. */
function extractText(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : null;
}

// ---------------------------------------------------------------------------
// OG metadata for social sharing previews
// ---------------------------------------------------------------------------

export async function generateMetadata({
  params,
}: {
  params: Promise<{ clipId: string }>;
}): Promise<Metadata> {
  const { clipId } = await params;
  const clip = await fetchClip(clipId);
  if (!clip) return { title: "Klip bulunamadı" };

  const caption = extractText(clip.caption) ?? clip.title ?? "Viral Klip";
  const description = caption.slice(0, 160);

  // OG image needs a public URL. r2-proxy requires auth, so we use a presigned
  // R2 URL with 7-day expiry — long enough for social crawler caches to refresh.
  const ogImage = clip.thumbnailKey
    ? await getDownloadPresignedUrl(clip.thumbnailKey, 60 * 60 * 24 * 7).catch(() => null)
    : null;

  return {
    title: caption.slice(0, 60),
    description,
    openGraph: {
      type: "video.other",
      title: caption.slice(0, 60),
      description,
      images: ogImage
        ? [{ url: ogImage, width: 1080, height: 1920, alt: caption }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: caption.slice(0, 60),
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function ShareClipPage({
  params,
}: {
  params: Promise<{ clipId: string }>;
}) {
  const { clipId } = await params;
  const clip = await fetchClip(clipId);

  if (!clip || clip.status !== "READY" || !clip.fileKey) {
    notFound();
  }

  // Generate signed URLs for video + thumbnail. 1h expiry — fresh on each load.
  const [videoUrl, thumbUrl] = await Promise.all([
    getDownloadPresignedUrl(clip.fileKey, 3600).catch(() => null),
    clip.thumbnailKey
      ? getDownloadPresignedUrl(clip.thumbnailKey, 3600).catch(() => null)
      : Promise.resolve(null),
  ]);

  if (!videoUrl) notFound();

  const caption = extractText(clip.caption) ?? clip.title ?? "Viral Klip";
  const hookText = extractText(clip.hook);
  const score = clip.viralScore != null ? Math.round(clip.viralScore) : null;
  const durationSec = Math.round(clip.duration);

  return (
    <main className="flex min-h-screen flex-col items-center px-4 py-8 sm:py-12">
      {/* Top brand bar */}
      <header className="mb-8 flex w-full max-w-md items-center justify-between sm:max-w-lg">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold text-zinc-200 transition hover:text-white"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-black">
            CF
          </span>
          ClipForge
        </Link>
        <span className="text-[11px] text-zinc-500">paylaşılan klip</span>
      </header>

      {/* Player + meta panel */}
      <div className="w-full max-w-md space-y-5 sm:max-w-lg">
        {/* Video player (9:16) */}
        <div className="relative mx-auto w-full max-w-[360px] overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl shadow-violet-500/10">
          <div className="relative" style={{ aspectRatio: "9/16" }}>
            <video
              src={videoUrl}
              poster={thumbUrl ?? undefined}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          </div>

          {/* Score / duration badges overlay */}
          <div className="pointer-events-none absolute right-3 top-3 flex flex-col items-end gap-1.5">
            {score != null && (
              <span className="rounded-full bg-violet-600/90 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur">
                🔥 {score}
              </span>
            )}
            <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">
              {durationSec}s
            </span>
          </div>
        </div>

        {/* Quick actions (download + open) */}
        <div className="mx-auto flex max-w-[360px] gap-2">
          <a
            href={videoUrl}
            download={`${(caption || "clip").slice(0, 40).replace(/[^\p{L}\p{N} _-]/gu, "_")}.mp4`}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            İndir
          </a>
          <a
            href={videoUrl}
            target="_blank"
            rel="noopener"
            className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            title="Yeni sekmede aç"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
            </svg>
          </a>
        </div>

        {/* Hook (one-liner attention grabber) */}
        {hookText && (
          <div className="rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 to-zinc-900 p-4 text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
              Hook
            </p>
            <p className="mt-2 text-base font-medium leading-snug text-white">
              {hookText}
            </p>
          </div>
        )}

        {/* Caption */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
            Açıklama
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
            {caption}
          </p>
        </div>

        {/* Hashtags */}
        {clip.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {clip.hashtags.slice(0, 12).map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-zinc-800 bg-zinc-900/50 px-2.5 py-1 text-[11px] text-zinc-400"
              >
                #{tag.replace(/^#/, "")}
              </span>
            ))}
          </div>
        )}

        {/* Viral CTA — convert viewers into users */}
        <div className="mt-6 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-600/10 via-zinc-900 to-pink-600/10 p-5 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
            Bu klibi nasıl ürettim?
          </p>
          <h2 className="mb-1 text-lg font-bold text-white">
            ClipForge ile saniyeler içinde
          </h2>
          <p className="mb-4 text-xs text-zinc-400">
            Uzun videolarını AI ile en viral kliplere dönüştür.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500 hover:shadow-violet-500/50"
          >
            Ücretsiz Dene →
          </Link>
        </div>

        {/* Footer */}
        <p className="pt-2 text-center text-[10px] text-zinc-600">
          Bu sayfa herkesle paylaşılabilir. Klibi sahibi gizleyebilir.
        </p>
      </div>
    </main>
  );
}
