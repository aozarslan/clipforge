import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/prisma";
import { getDownloadPresignedUrl } from "@/lib/r2";

// ---------------------------------------------------------------------------
// Data fetcher (shared between page + metadata)
// ---------------------------------------------------------------------------

interface ShareProjectData {
  id: string;
  title: string | null;
  duration: number | null;
  createdAt: Date;
  status: string;
  clips: Array<{
    id: string;
    title: string | null;
    caption: unknown;
    hook: unknown;
    hashtags: string[];
    viralScore: number | null;
    duration: number;
    fileKey: string | null;
    thumbnailKey: string | null;
    status: string;
  }>;
}

async function fetchProject(projectId: string): Promise<ShareProjectData | null> {
  try {
    return (await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        title: true,
        duration: true,
        createdAt: true,
        status: true,
        clips: {
          where: { status: "READY", fileKey: { not: null } },
          orderBy: { viralScore: "desc" },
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
          },
        },
      },
    })) as ShareProjectData | null;
  } catch {
    return null;
  }
}

function extractText(json: unknown): string | null {
  if (!json || typeof json !== "object") return null;
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : null;
}

// ---------------------------------------------------------------------------
// OG metadata
// ---------------------------------------------------------------------------

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const project = await fetchProject(id);
  if (!project) return { title: "Proje bulunamadı" };

  const title = project.title ?? "Viral Klipler";
  const description = `${project.clips.length} viral klip — ClipForge ile üretildi.`;
  // Use the top-scoring clip's thumbnail as OG image. 7-day expiry for crawler caches.
  const topThumb = project.clips[0]?.thumbnailKey;
  const ogImage = topThumb
    ? await getDownloadPresignedUrl(topThumb, 60 * 60 * 24 * 7).catch(() => null)
    : null;

  return {
    title: title.slice(0, 60),
    description,
    openGraph: {
      type: "website",
      title: title.slice(0, 60),
      description,
      images: ogImage
        ? [{ url: ogImage, width: 1080, height: 1920, alt: title }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: title.slice(0, 60),
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function ShareProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await fetchProject(id);

  if (!project || project.status !== "COMPLETED" || project.clips.length === 0) {
    notFound();
  }

  // Signed thumbnail URLs for the grid (1h expiry — fresh per visit)
  const clipsWithThumbs = await Promise.all(
    project.clips.map(async (clip) => ({
      ...clip,
      thumbUrl: clip.thumbnailKey
        ? await getDownloadPresignedUrl(clip.thumbnailKey, 3600).catch(() => null)
        : null,
    }))
  );

  return (
    <main className="min-h-screen px-4 py-8 sm:py-12">
      {/* Brand header */}
      <header className="mx-auto mb-8 flex max-w-5xl items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold text-zinc-200 transition hover:text-white"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-black">
            CF
          </span>
          ClipForge
        </Link>
        <span className="text-[11px] text-zinc-500">paylaşılan proje</span>
      </header>

      <div className="mx-auto max-w-5xl space-y-8">
        {/* Title + meta */}
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            {project.title ?? "Viral Klipler"}
          </h1>
          <p className="mt-2 text-sm text-zinc-500">
            {project.clips.length} klip · ClipForge AI ile üretildi
          </p>
        </div>

        {/* Clip grid — 2 col mobile, 3 col tablet, 4 col desktop */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {clipsWithThumbs.map((clip) => {
            const caption = extractText(clip.caption) ?? clip.title ?? "Viral Klip";
            const hookText = extractText(clip.hook);
            const score = clip.viralScore != null ? Math.round(clip.viralScore) : null;

            return (
              <Link
                key={clip.id}
                href={`/share/${clip.id}`}
                className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 transition hover:border-violet-500/40 hover:bg-zinc-900"
              >
                {/* Thumbnail */}
                <div className="relative" style={{ aspectRatio: "9/16" }}>
                  {clip.thumbUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={clip.thumbUrl}
                      alt={caption}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-4xl text-zinc-700">
                      🎬
                    </div>
                  )}

                  {/* Score badge */}
                  {score != null && (
                    <span className="absolute right-2 top-2 rounded-full bg-violet-600/90 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">
                      🔥 {score}
                    </span>
                  )}

                  {/* Duration badge */}
                  <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] tabular-nums text-white">
                    {Math.round(clip.duration)}s
                  </span>

                  {/* Hover play indicator */}
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20 backdrop-blur ring-1 ring-white/30">
                      <svg className="h-5 w-5 translate-x-0.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                        <path d="M8 5v14l11-7z" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Caption/hook preview */}
                <div className="flex flex-1 flex-col gap-1.5 p-3">
                  {hookText && (
                    <p className="line-clamp-2 text-xs font-medium leading-snug text-violet-300">
                      {hookText}
                    </p>
                  )}
                  <p className="line-clamp-3 text-[11px] leading-relaxed text-zinc-400">
                    {caption}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Viral CTA */}
        <div className="mt-10 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-600/10 via-zinc-900 to-pink-600/10 p-6 text-center sm:p-8">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
            Bu klipleri nasıl ürettim?
          </p>
          <h2 className="mb-2 text-2xl font-bold text-white sm:text-3xl">
            ClipForge ile saniyeler içinde
          </h2>
          <p className="mx-auto mb-5 max-w-md text-sm text-zinc-400">
            Uzun videolarını AI ile en viral kliplere dönüştür. Türkçe caption, hook,
            hashtag dahil — hepsi otomatik.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500 hover:shadow-violet-500/50"
          >
            Ücretsiz Dene →
          </Link>
        </div>

        <p className="pb-4 text-center text-[10px] text-zinc-600">
          Bu sayfa herkesle paylaşılabilir. Klipleri sahibi gizleyebilir.
        </p>
      </div>
    </main>
  );
}
