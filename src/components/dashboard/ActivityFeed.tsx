"use client";

/**
 * Personal activity feed widget. Drops into /dashboard or /inbox to give the
 * user a continuous sense of "the system is doing things on my behalf".
 *
 * Updates on mount; polls every 60s if visible. Tab-switching off the page
 * pauses polling (Page Visibility API).
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface Item {
  id: string;
  action: string;
  createdAt: string;
  summary: string;
  href: string | null;
}

const POLL_INTERVAL_MS = 60_000;

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const sec = Math.round(diff / 1000);
  if (sec < 60) return "şimdi";
  if (sec < 3600) return `${Math.round(sec / 60)}dk`;
  if (sec < 86400) return `${Math.round(sec / 3600)}sa`;
  if (sec < 604800) return `${Math.round(sec / 86400)}g`;
  return new Date(iso).toLocaleDateString("tr-TR");
}

export default function ActivityFeed({ limit = 12 }: { limit?: number }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setInterval> | null = null;

    async function load() {
      try {
        const res = await fetch(`/api/activity?limit=${limit}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!json.success) throw new Error(json.error ?? "Hata");
        if (mounted) {
          setItems(json.data.items as Item[]);
          setError(null);
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : "Hata");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void load();

    function startPoll() {
      if (timer) return;
      timer = setInterval(load, POLL_INTERVAL_MS);
    }
    function stopPoll() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    function onVisibility() {
      if (document.visibilityState === "visible") {
        void load();
        startPoll();
      } else {
        stopPoll();
      }
    }

    if (document.visibilityState === "visible") startPoll();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      mounted = false;
      stopPoll();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [limit]);

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white">
          <span className="text-base">⚡</span>
          Aktivite
        </h3>
        <span className="text-[10px] uppercase tracking-widest text-zinc-500">
          Son 60sn yenilenir
        </span>
      </div>

      {loading && items.length === 0 ? (
        <ul className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <li
              key={i}
              className="h-10 animate-pulse rounded-xl border border-zinc-800 bg-zinc-900/50"
            />
          ))}
        </ul>
      ) : error ? (
        <p className="rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">
          ⚠️ {error}
        </p>
      ) : items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
          Henüz aktivite yok. Yeni bir klip üret, akış başlasın.
        </p>
      ) : (
        <ul className="space-y-1">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.id}
                layout
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className={cn(
                  "group flex items-center gap-2 rounded-xl border border-zinc-800/60 bg-zinc-950/50 px-3 py-2 text-xs"
                )}
              >
                <span className="flex-1 truncate text-zinc-200">
                  {item.href ? (
                    <Link
                      href={item.href}
                      className="hover:text-violet-300"
                    >
                      {item.summary}
                    </Link>
                  ) : (
                    item.summary
                  )}
                </span>
                <span className="shrink-0 text-[10px] text-zinc-600">
                  {relativeTime(item.createdAt)}
                </span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
