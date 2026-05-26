"use client";

/**
 * Insights UI — personalized recommendations rendered as priority-ranked
 * cards with category color, action button, dismiss option.
 *
 * Refreshes every 10 min in the background, or manually via "Yenile" button.
 */

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface Recommendation {
  id: string;
  title: string;
  body: string;
  priority: number;
  category: "growth" | "quality" | "usage" | "activation";
  actionLabel: string;
  actionUrl: string;
  icon: string;
}

const CATEGORY_META: Record<
  Recommendation["category"],
  { label: string; cls: string }
> = {
  growth: {
    label: "Büyüme",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  },
  quality: {
    label: "Kalite",
    cls: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  },
  usage: {
    label: "Kullanım",
    cls: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  },
  activation: {
    label: "Aktivasyon",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  },
};

export default function InsightsClient({
  initialRecommendations,
}: {
  initialRecommendations: Recommendation[];
}) {
  const [recs, setRecs] = useState<Recommendation[]>(initialRecommendations);
  const [loading, setLoading] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/insights", { cache: "no-store" });
      const json = await res.json();
      if (json.success) setRecs(json.data.recommendations);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(refresh, 10 * 60 * 1000);
    return () => clearInterval(interval);
  }, [refresh]);

  const visible = recs.filter((r) => !dismissed.has(r.id));

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="absolute bottom-0 -left-24 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl space-y-5 p-3 sm:space-y-7 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
              </span>
              İçgörüler
            </div>
            <h1 className="bg-gradient-to-r from-white via-violet-100 to-emerald-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
              Sıradaki en iyi aksiyon
            </h1>
            <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
              AI verinden çıkardı: hook pattern'in, takvim açıkların, feedback
              eğilimin, yapmadığın özellikler. Öncelik sırasına göre 8 öneri.
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="self-start rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white disabled:opacity-50 sm:self-end"
          >
            {loading ? "Yenileniyor…" : "Yenile"}
          </button>
        </motion.header>

        {visible.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 p-10 text-center">
            <p className="text-2xl">🎯</p>
            <p className="mt-2 text-sm font-bold text-white">
              Şu an net bir öneri yok
            </p>
            <p className="mt-1 text-xs text-zinc-500">
              Birkaç klip üret + feedback ver, AI sana özel öneriler çıkartır.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {visible.map((rec, idx) => {
                const meta = CATEGORY_META[rec.category];
                return (
                  <motion.li
                    key={rec.id}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ duration: 0.25, delay: idx * 0.03 }}
                    className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40 transition hover:border-zinc-700"
                  >
                    <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                      <div className="flex flex-1 items-start gap-3">
                        <div
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xl",
                            meta.cls
                          )}
                        >
                          {rec.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-bold text-white">
                              {rec.title}
                            </h2>
                            <span
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ring-1",
                                meta.cls
                              )}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                            {rec.body}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-end">
                        <Link
                          href={rec.actionUrl}
                          className="rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 px-3 py-1.5 text-xs font-bold text-white shadow shadow-violet-500/20 transition active:scale-95 hover:from-violet-500 hover:to-pink-500"
                        >
                          {rec.actionLabel} →
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setDismissed((p) => new Set(p).add(rec.id))
                          }
                          className="text-[10px] text-zinc-500 hover:text-zinc-300"
                          aria-label="Bu öneriyi gizle"
                        >
                          Gizle
                        </button>
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  );
}
