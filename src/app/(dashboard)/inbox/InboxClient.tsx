"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface InboxItem {
  id: string;
  type: "project_ready" | "project_failed" | "clip_shared" | "clip_recut" | "ai_action";
  title: string;
  body: string;
  href?: string;
  timestamp: string;
  icon: string;
  tone: "success" | "error" | "info" | "neutral";
}

interface InboxResponse {
  items: InboxItem[];
  unreadCount: number;
  total: number;
}

const FILTERS = [
  { id: "all", label: "Tümü", icon: "📥" },
  { id: "project_ready", label: "Hazır", icon: "✨" },
  { id: "project_failed", label: "Hata", icon: "⚠️" },
  { id: "clip_shared", label: "Paylaşım", icon: "🔗" },
  { id: "ai_action", label: "AI", icon: "🤖" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "Az önce";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} dk önce`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} sa önce`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} g önce`;
  return new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

export default function InboxClient() {
  const [data, setData] = useState<InboxResponse | null>(null);
  const [filter, setFilter] = useState<FilterId>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch("/api/inbox", { cache: "no-store" })
      .then((r) => r.json())
      .then((res) => {
        if (!res.success) throw new Error(res.error ?? "Yüklenemedi");
        setData(res.data as InboxResponse);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Hata"))
      .finally(() => setLoading(false));
  }, []);

  const filtered =
    !data || filter === "all"
      ? data?.items ?? []
      : data.items.filter((i) => i.type === filter);

  return (
    <div className="relative mx-auto max-w-3xl space-y-6 p-6">
      {/* Background mesh */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 left-1/3 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
      </div>

      {/* Header */}
      <div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
          <span>📥</span>
          Bildirimler
          {data && data.unreadCount > 0 && (
            <span className="ml-1 rounded-full bg-violet-500 px-1.5 py-0.5 text-[9px] font-extrabold text-white">
              {data.unreadCount}
            </span>
          )}
        </div>
        <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
          Gelen{" "}
          <span className="bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
            Kutusu
          </span>
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          {data?.total ?? 0} olay
          {data && data.unreadCount > 0 && (
            <span className="ml-2 text-zinc-300">· {data.unreadCount} yeni 🔥</span>
          )}
        </p>
      </div>

      {/* Filter chips */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map((f) => {
          const count =
            f.id === "all"
              ? data?.total ?? 0
              : data?.items.filter((i) => i.type === f.id).length ?? 0;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                filter === f.id
                  ? "border-violet-500 bg-violet-500/15 text-white"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
              )}
            >
              <span>{f.icon}</span>
              {f.label}
              {count > 0 && (
                <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] tabular-nums text-zinc-400">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* List */}
      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400">
          {error}
        </div>
      ) : loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl bg-zinc-900/40"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState filter={filter} />
      ) : (
        <ol className="space-y-2">
          <AnimatePresence initial={false}>
            {filtered.map((item, i) => (
              <InboxRow key={item.id} item={item} delay={i * 0.04} />
            ))}
          </AnimatePresence>
        </ol>
      )}
    </div>
  );
}

function InboxRow({ item, delay }: { item: InboxItem; delay: number }) {
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const isFresh = new Date(item.timestamp).getTime() > dayAgo;

  const toneRing = {
    success: "ring-emerald-500/30",
    error: "ring-red-500/30",
    info: "ring-violet-500/30",
    neutral: "ring-zinc-700",
  }[item.tone];

  const toneBg = {
    success: "bg-emerald-500/10",
    error: "bg-red-500/10",
    info: "bg-violet-500/10",
    neutral: "bg-zinc-800/60",
  }[item.tone];

  const inner = (
    <motion.li
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 8 }}
      transition={{ duration: 0.22, delay }}
      className={cn(
        "flex items-start gap-3 rounded-xl border bg-zinc-900/40 p-3.5 transition",
        item.href ? "border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/70" : "border-zinc-800/60"
      )}
    >
      <div
        className={cn(
          "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1",
          toneBg,
          toneRing
        )}
      >
        <span className="text-base">{item.icon}</span>
        {isFresh && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-500" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="truncate text-sm font-semibold text-white">{item.title}</p>
          <span className="shrink-0 text-[10px] text-zinc-500">
            {relativeTime(item.timestamp)}
          </span>
        </div>
        <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-zinc-400">
          {item.body}
        </p>
      </div>
      {item.href && (
        <svg
          className="mt-1 h-4 w-4 shrink-0 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:text-zinc-300"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      )}
    </motion.li>
  );

  if (item.href) {
    return (
      <Link href={item.href} className="group block">
        {inner}
      </Link>
    );
  }
  return inner;
}

function EmptyState({ filter }: { filter: FilterId }) {
  const labels: Record<FilterId, string> = {
    all: "Henüz bildirim yok",
    project_ready: "Henüz hazırlanan proje yok",
    project_failed: "Hata yok — sistem temiz ✓",
    clip_shared: "Henüz paylaşım yapılmadı",
    ai_action: "Henüz AI aksiyon yok",
  };
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 px-6 py-12 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/60 text-xl">
        📥
      </div>
      <p className="text-sm text-zinc-400">{labels[filter]}</p>
      <p className="mt-1 text-[11px] text-zinc-600">
        Olaylar burada gerçek zamanlı toplanır
      </p>
    </div>
  );
}
