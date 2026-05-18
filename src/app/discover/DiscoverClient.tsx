"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface DiscoverClip {
  id: string;
  title: string | null;
  caption: string;
  hook: string;
  viralScore: number | null;
  duration: number;
  thumbnailKey: string | null;
  shareCount: number;
  createdAt: string;
}

interface DiscoverResponse {
  clips: DiscoverClip[];
  nextCursor: string | null;
  isFallback: boolean;
}

const CATEGORIES = [
  { id: "all", label: "Tümü", icon: "🔥" },
  { id: "podcast", label: "Podcast", icon: "🎙️" },
  { id: "comedy", label: "Komedi", icon: "😂" },
  { id: "fitness", label: "Fitness", icon: "💪" },
  { id: "education", label: "Eğitim", icon: "📚" },
  { id: "business", label: "İş", icon: "💼" },
] as const;

type CategoryId = (typeof CATEGORIES)[number]["id"];

export default function DiscoverClient() {
  const [category, setCategory] = useState<CategoryId>("all");
  const [clips, setClips] = useState<DiscoverClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFallback, setIsFallback] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/discover?category=${category}&limit=24`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (!data.success) throw new Error(data.error ?? "Yüklenemedi");
        const payload = data.data as DiscoverResponse;
        setClips(payload.clips);
        setIsFallback(payload.isFallback);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Hata");
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [category]);

  return (
    <div className="space-y-6">
      {/* Category chips — sticky on scroll */}
      <div className="sticky top-[60px] z-20 -mx-4 bg-zinc-950/70 px-4 py-3 backdrop-blur-lg sm:-mx-6 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition-all",
                category === c.id
                  ? "border-violet-500/60 bg-violet-500/20 text-white shadow-lg shadow-violet-500/20"
                  : "border-zinc-800 bg-zinc-900/80 text-zinc-400 hover:border-zinc-700 hover:bg-zinc-900 hover:text-zinc-100"
              )}
            >
              <span>{c.icon}</span>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Status notes */}
      {isFallback && !loading && clips.length > 0 && (
        <div className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-2.5">
          <span className="text-lg">💡</span>
          <p className="text-xs text-amber-200/90">
            Henüz paylaşılan klip yok. En yüksek viral skorlu örnekler gösteriliyor.
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/[0.06] p-4 text-center">
          <p className="text-sm text-red-300">{error}</p>
        </div>
      )}

      {/* Grid / loading / empty */}
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[9/16] animate-pulse rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-900/40"
            />
          ))}
        </div>
      ) : clips.length === 0 ? (
        <EmptyState category={category} />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
          {clips.map((clip, i) => (
            <ClipTile key={clip.id} clip={clip} delay={i * 0.03} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state — compact, illustrated, action-oriented
// ---------------------------------------------------------------------------

function EmptyState({ category }: { category: CategoryId }) {
  const isFiltered = category !== "all";
  const categoryInfo = CATEGORIES.find((c) => c.id === category);

  return (
    <div className="relative mx-auto max-w-md overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 px-6 py-10 text-center">
      {/* Background orb */}
      <div className="pointer-events-none absolute -top-20 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-violet-500/20 blur-3xl" />

      <div className="relative">
        {/* Stacked phone mockups illustration */}
        <div className="mx-auto mb-6 flex h-24 items-end justify-center gap-2">
          <div className="h-16 w-10 rounded-lg border border-zinc-700 bg-zinc-800/60" />
          <div className="h-20 w-12 rounded-lg border border-violet-500/40 bg-gradient-to-b from-violet-500/20 to-zinc-900 shadow-lg shadow-violet-500/20">
            <div className="m-1 flex h-2 w-2 items-center justify-center rounded-full bg-violet-500" />
          </div>
          <div className="h-16 w-10 rounded-lg border border-zinc-700 bg-zinc-800/60" />
        </div>

        <h3 className="mb-2 text-lg font-bold text-white">
          {isFiltered
            ? `${categoryInfo?.icon} ${categoryInfo?.label} için henüz klip yok`
            : "Burası boş kalmasın"}
        </h3>
        <p className="mx-auto mb-6 max-w-xs text-sm leading-relaxed text-zinc-400">
          {isFiltered
            ? "Bu kategoride henüz paylaşım yok. Sen paylaşırsan ilk olursun."
            : "Henüz hiçbir klip paylaşılmamış. İlk paylaşan sen ol — keşfet duvarına çık."}
        </p>

        <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-center">
          <a
            href="/signup"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:shadow-violet-500/50"
          >
            🎬 İlk klibini üret
          </a>
          {isFiltered && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
            >
              Tüm kliplere bak
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tile component — animated, with hover preview
// ---------------------------------------------------------------------------

function ClipTile({ clip, delay }: { clip: DiscoverClip; delay: number }) {
  const headline = clip.hook || clip.title || clip.caption || "Viral Klip";
  const truncated = headline.length > 80 ? headline.slice(0, 77) + "…" : headline;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
    >
      <Link
        href={`/share/${clip.id}`}
        className="group relative block overflow-hidden rounded-2xl bg-zinc-900 ring-1 ring-zinc-800 transition-all duration-300 hover:ring-2 hover:ring-violet-500/60 hover:shadow-2xl hover:shadow-violet-500/20"
      >
        {/* Thumbnail */}
        <div className="relative" style={{ aspectRatio: "9/16" }}>
          {clip.thumbnailKey ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/clips/${clip.id}/poster`}
              alt={truncated}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 text-3xl text-zinc-700">
              🎬
            </div>
          )}

          {/* Permanent gradient — bottom half */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />

          {/* Top badges */}
          <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5">
            {clip.viralScore != null && (
              <span className="rounded-full bg-violet-600/95 px-2 py-1 text-[10px] font-extrabold text-white shadow-lg backdrop-blur">
                🔥 {Math.round(clip.viralScore)}
              </span>
            )}
            {clip.shareCount > 0 && (
              <span className="rounded-full bg-black/70 px-2 py-1 text-[10px] font-bold text-white shadow-lg backdrop-blur ring-1 ring-white/10">
                🔗 {clip.shareCount}
              </span>
            )}
          </div>

          {/* Duration — bottom left */}
          <span className="absolute bottom-2.5 left-2.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur ring-1 ring-white/10">
            {Math.round(clip.duration)}s
          </span>

          {/* Always-visible mini headline */}
          <div className="absolute inset-x-0 bottom-0 p-3">
            <p className="line-clamp-2 text-xs font-bold leading-tight text-white drop-shadow-lg">
              {truncated}
            </p>
          </div>

          {/* Hover play indicator */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-300 group-hover:opacity-100">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 shadow-2xl backdrop-blur-xl ring-1 ring-white/30">
              <svg className="h-6 w-6 translate-x-0.5 text-white" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
