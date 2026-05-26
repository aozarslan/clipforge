"use client";

/**
 * Live BullMQ queue observability dashboard.
 *
 * Auto-polls every 5s. Shows totals + per-queue counts + failed sample.
 * Admin can retry a single failed job or all failed jobs in a queue.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

interface FailedJob {
  id: string;
  name: string;
  failedReason: string;
  attemptsMade: number;
  timestamp: number;
}

interface QueueSnapshot {
  name: string;
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
  failedSample: FailedJob[];
}

interface Totals {
  waiting: number;
  active: number;
  delayed: number;
  failed: number;
  completed: number;
}

const POLL_INTERVAL_MS = 5000;

export default function JobsClient() {
  const toast = useToast();
  const [queues, setQueues] = useState<QueueSnapshot[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/jobs", { cache: "no-store" });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Hata");
      setQueues(json.data.queues);
      setTotals(json.data.totals);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hata");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [load]);

  async function retry(queue: string, jobId: string) {
    setRetryingId(`${queue}:${jobId}`);
    try {
      const res = await fetch(`/api/admin/jobs/${queue}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Retry başarısız");
      toast.success(`Retry tetiklendi: ${jobId}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Hata");
    } finally {
      setRetryingId(null);
    }
  }

  async function retryAll(queue: string) {
    if (!confirm(`${queue} kuyruğundaki TÜM failed job'lar retry edilsin mi?`)) {
      return;
    }
    setRetryingId(`${queue}:*`);
    try {
      const res = await fetch(`/api/admin/jobs/${queue}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: "*" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Retry başarısız");
      toast.success(`${json.data.retried} job retry edildi`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Hata");
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-amber-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-amber-500" />
              </span>
              Job Observability
            </div>
            <h1 className="bg-gradient-to-r from-white via-amber-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
              BullMQ canlı durumu
            </h1>
            <p className="text-xs text-zinc-400 sm:text-sm">
              Her 5sn yenilenir. Failed job'ları admin retry edebilir.
            </p>
          </div>
          <Link
            href="/diagnostics"
            className="self-start rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white sm:self-end"
          >
            ← Diagnostics
          </Link>
        </motion.header>

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            ⚠️ {error}
          </div>
        )}

        {totals && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 sm:gap-3">
            <Stat label="Waiting" value={totals.waiting} tone="zinc" />
            <Stat label="Active" value={totals.active} tone="violet" />
            <Stat label="Delayed" value={totals.delayed} tone="amber" />
            <Stat label="Failed" value={totals.failed} tone="red" />
            <Stat label="Completed" value={totals.completed} tone="emerald" />
          </div>
        )}

        {loading && queues.length === 0 ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl bg-zinc-900/40"
              />
            ))}
          </div>
        ) : (
          <ul className="space-y-3">
            {queues.map((q) => (
              <QueueCard
                key={q.name}
                queue={q}
                retryingId={retryingId}
                onRetry={(jobId) => retry(q.name, jobId)}
                onRetryAll={() => retryAll(q.name)}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "violet" | "emerald" | "red" | "amber" | "zinc";
}) {
  const cls =
    tone === "violet"
      ? "text-violet-300"
      : tone === "emerald"
      ? "text-emerald-300"
      : tone === "red"
      ? "text-red-300"
      : tone === "amber"
      ? "text-amber-300"
      : "text-zinc-300";
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
        {label}
      </p>
      <p className={cn("mt-1 text-2xl font-black tabular-nums", cls)}>{value}</p>
    </div>
  );
}

function QueueCard({
  queue,
  retryingId,
  onRetry,
  onRetryAll,
}: {
  queue: QueueSnapshot;
  retryingId: string | null;
  onRetry: (jobId: string) => void;
  onRetryAll: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const hasFailed = queue.failed > 0;

  return (
    <li
      className={cn(
        "overflow-hidden rounded-2xl border bg-zinc-900/40 transition",
        hasFailed ? "border-red-500/30" : "border-zinc-800"
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-3 p-3 text-left sm:p-4"
      >
        <div className="min-w-0 flex-1">
          <p className="font-mono text-sm font-bold text-zinc-100">{queue.name}</p>
          <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-zinc-500">
            <span>wait <span className="text-zinc-300">{queue.waiting}</span></span>
            <span>·</span>
            <span>active <span className="text-violet-300">{queue.active}</span></span>
            <span>·</span>
            <span>delayed <span className="text-amber-300">{queue.delayed}</span></span>
            <span>·</span>
            <span>failed <span className={hasFailed ? "font-bold text-red-300" : "text-zinc-300"}>{queue.failed}</span></span>
            <span>·</span>
            <span>completed <span className="text-emerald-300">{queue.completed}</span></span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hasFailed && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRetryAll();
              }}
              disabled={retryingId === `${queue.name}:*`}
              className="rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] font-bold text-red-200 transition active:scale-95 hover:bg-red-500/20 disabled:opacity-50"
            >
              {retryingId === `${queue.name}:*` ? "…" : "Tümünü retry"}
            </button>
          )}
          <span className="text-zinc-500">{expanded ? "▾" : "▸"}</span>
        </div>
      </button>

      <AnimatePresence initial={false}>
        {expanded && queue.failedSample.length > 0 && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-zinc-800/60"
          >
            <ul className="divide-y divide-zinc-800/40">
              {queue.failedSample.map((j) => (
                <li key={j.id} className="px-3 py-2 sm:px-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-[11px] text-zinc-300">
                        {j.id} · attempt {j.attemptsMade}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-red-300/80">
                        {j.failedReason || "—"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRetry(j.id)}
                      disabled={retryingId === `${queue.name}:${j.id}`}
                      className="shrink-0 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-zinc-300 hover:border-violet-500/40 hover:text-violet-300 disabled:opacity-50"
                    >
                      {retryingId === `${queue.name}:${j.id}` ? "…" : "Retry"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  );
}
