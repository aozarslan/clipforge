"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

type TrendKind = "sound" | "hashtag" | "topic" | "format";

interface Trend {
  id: string;
  kind: TrendKind;
  title: string;
  description?: string;
  momentum: number;
  growth: "rising" | "peak" | "stable" | "declining";
  category: string;
  age?: string;
  contentSuggestion: string;
}

interface TrendsResponse {
  trends: Trend[];
  categories: string[];
  lastUpdated: string;
  isCurated: boolean;
  nextRefresh: string;
}

const KIND_FILTERS = [
  { id: null, label: "Tümü", icon: "📡" },
  { id: "sound" as const, label: "Sound", icon: "🎵" },
  { id: "hashtag" as const, label: "Hashtag", icon: "#️⃣" },
  { id: "topic" as const, label: "Konu", icon: "💡" },
  { id: "format" as const, label: "Format", icon: "🎨" },
];

const GROWTH_LABELS: Record<Trend["growth"], { label: string; color: string; icon: string }> = {
  rising: { label: "Yükseliyor", color: "text-emerald-400", icon: "📈" },
  peak: { label: "Zirvede", color: "text-amber-400", icon: "🏔️" },
  stable: { label: "Stabil", color: "text-blue-400", icon: "➡️" },
  declining: { label: "Düşüşte", color: "text-zinc-500", icon: "📉" },
};

export default function TrendsClient() {
  const toast = useToast();
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [kind, setKind] = useState<TrendKind | null>(null);
  const [category, setCategory] = useState<string>("Tümü");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    if (category !== "Tümü") params.set("category", category);
    fetch(`/api/trends/current?${params.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return;
        if (!res.success) throw new Error(res.error ?? "Yüklenemedi");
        setData(res.data as TrendsResponse);
      })
      .catch(() => {
        if (cancelled) return;
        toast.error("Trendler yüklenemedi");
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, category]);

  const lastUpdatedLabel = useMemo(() => {
    if (!data) return "";
    const d = new Date(data.lastUpdated);
    return d.toLocaleString("tr-TR", {
      hour: "2-digit",
      minute: "2-digit",
      day: "numeric",
      month: "short",
    });
  }, [data]);

  return (
    <div className="relative mx-auto max-w-5xl space-y-6 p-6">
      {/* Background mesh */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 right-10 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute -bottom-20 left-10 h-72 w-72 rounded-full bg-pink-500/8 blur-3xl" />
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex-1 min-w-0">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
            </span>
            Yeni Teknoloji · Canlı
          </div>
          <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
            Trend{" "}
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
              Radar
            </span>
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
            Türk sosyal medyasında bugün viral olan sound, hashtag, konu ve format'lar — kürate edilmiş, AI scraping değil. <strong className="text-zinc-200">Rakipte yok.</strong>
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/80 px-4 py-2.5 shadow-lg shadow-black/30 backdrop-blur">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Son güncelleme
          </p>
          <p className="mt-0.5 text-sm font-bold text-white">{lastUpdatedLabel}</p>
        </div>
      </div>

      {/* Kind tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {KIND_FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => setKind(f.id)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium transition",
              kind === f.id
                ? "border-violet-500 bg-violet-500/15 text-white"
                : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            )}
          >
            <span>{f.icon}</span>
            {f.label}
          </button>
        ))}
      </div>

      {/* Category filter */}
      {data && data.categories.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {data.categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                "rounded-full border px-3 py-1 text-[11px] font-medium transition",
                category === cat
                  ? "border-pink-500/40 bg-pink-500/10 text-pink-200"
                  : "border-zinc-800/80 bg-zinc-900/50 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Trend list */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-xl bg-zinc-900/50"
            />
          ))}
        </div>
      ) : !data || data.trends.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/60 text-xl">
            📡
          </div>
          <p className="text-sm text-zinc-400">Bu filtrede henüz trend yok</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <AnimatePresence>
            {data.trends.map((trend, i) => (
              <TrendCard key={trend.id} trend={trend} delay={i * 0.03} />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Help block */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-5">
        <h3 className="mb-2 text-sm font-semibold text-zinc-200">💡 Nasıl kullanılır?</h3>
        <ol className="space-y-1.5 text-xs leading-relaxed text-zinc-400">
          <li>
            <strong className="text-zinc-300">1.</strong> Trendi seç, "İçerik öneri"sini oku
          </li>
          <li>
            <strong className="text-zinc-300">2.</strong> AI Senaryo Yazarı'na konu olarak ver →
            otomatik viral senaryo
          </li>
          <li>
            <strong className="text-zinc-300">3.</strong> Çek/yükle → ClipForge klipler
          </li>
        </ol>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// TrendCard
// ---------------------------------------------------------------------------

function TrendCard({ trend, delay }: { trend: Trend; delay: number }) {
  const [expanded, setExpanded] = useState(false);
  const growth = GROWTH_LABELS[trend.growth];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22, delay }}
      className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 transition hover:border-zinc-700"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
              {trend.category}
            </span>
            <span className={cn("text-[10px] font-bold", growth.color)}>
              {growth.icon} {growth.label}
            </span>
          </div>
          <h3 className="text-sm font-semibold leading-snug text-white">{trend.title}</h3>
          {trend.description && (
            <p className="mt-1 text-xs leading-relaxed text-zinc-400">{trend.description}</p>
          )}
        </div>
        <MomentumBadge score={trend.momentum} />
      </div>

      {/* Age */}
      {trend.age && (
        <div className="mb-3 flex items-center gap-2 text-[10px] text-zinc-600">
          <span>⏱</span>
          <span>{trend.age}</span>
        </div>
      )}

      {/* Suggestion (expandable) */}
      <div className="rounded-lg border border-violet-500/20 bg-violet-500/[0.04] p-3">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-violet-400">
          💡 İçerik Önerisi
        </p>
        <p className={cn("text-xs leading-relaxed text-zinc-200", !expanded && "line-clamp-2")}>
          {trend.contentSuggestion}
        </p>
        {trend.contentSuggestion.length > 100 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 text-[10px] text-violet-400 underline-offset-2 hover:underline"
          >
            {expanded ? "Daha az" : "Devamı"}
          </button>
        )}
      </div>

      {/* Actions */}
      <div className="mt-3 flex gap-1.5">
        <Link
          href={`/scripts?topic=${encodeURIComponent(trend.contentSuggestion)}`}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-violet-500"
        >
          ✍️ AI Senaryo Yaz
        </Link>
        <Link
          href="/new"
          className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
        >
          📤 Yükle
        </Link>
      </div>
    </motion.div>
  );
}

function MomentumBadge({ score }: { score: number }) {
  const color =
    score >= 85
      ? "from-pink-500 to-violet-500"
      : score >= 70
      ? "from-violet-500 to-blue-500"
      : "from-zinc-700 to-zinc-600";

  return (
    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg">
      <div
        className={cn(
          "absolute inset-0 rounded-lg bg-gradient-to-br opacity-80",
          color
        )}
      />
      <div className="relative">
        <p className="text-center text-[8px] font-semibold uppercase tracking-tight text-white/80">
          Hız
        </p>
        <p className="text-center text-base font-bold leading-none text-white">{score}</p>
      </div>
    </div>
  );
}
