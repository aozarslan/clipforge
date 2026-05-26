"use client";

/**
 * Dashboard top-3 recommendations widget. Reuses the /api/insights endpoint
 * (server already personalises by userId). Compact card layout, "Tümünü gör"
 * link to the full /insights page.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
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

const CATEGORY_CHIP: Record<Recommendation["category"], string> = {
  growth: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  quality: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  usage: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  activation: "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

export default function InsightsWidget() {
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let aborted = false;
    fetch("/api/insights", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (aborted) return;
        if (j.success) {
          setRecs((j.data.recommendations as Recommendation[]).slice(0, 3));
        }
      })
      .finally(() => {
        if (!aborted) setLoading(false);
      });
    return () => {
      aborted = true;
    };
  }, []);

  if (loading) {
    return (
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
        <div className="mb-3 h-4 w-32 animate-pulse rounded bg-zinc-800" />
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
            />
          ))}
        </div>
      </section>
    );
  }

  if (recs.length === 0) {
    return null; // hide the widget when nothing to recommend
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <span>🎯</span>
          Sıradaki en iyi aksiyon
        </h3>
        <Link
          href="/insights"
          className="text-[11px] font-semibold text-violet-300 hover:text-violet-200"
        >
          Tümünü gör →
        </Link>
      </div>
      <ul className="space-y-1.5">
        <AnimatePresence initial={false}>
          {recs.map((r, i) => (
            <motion.li
              key={r.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25, delay: i * 0.04 }}
            >
              <Link
                href={r.actionUrl}
                className="group flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/40 p-2.5 transition hover:border-zinc-700 hover:bg-zinc-900/60"
              >
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-base",
                    CATEGORY_CHIP[r.category]
                  )}
                >
                  {r.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-zinc-100 group-hover:text-white">
                    {r.title}
                  </p>
                  <p className="line-clamp-1 text-[10px] text-zinc-500">
                    {r.body}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-zinc-500 group-hover:text-violet-300">
                  →
                </span>
              </Link>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </section>
  );
}
