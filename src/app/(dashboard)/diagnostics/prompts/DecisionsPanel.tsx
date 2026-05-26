"use client";

/**
 * Reinforcement Engine decisions panel — pending promote/deprecate
 * recommendations that the admin reviews + applies with one click.
 *
 * Lives inside /diagnostics/prompts. Auto-refreshes every 60s. "Uygula"
 * stamps appliedAt + appliedBy; actual prompt code change is still a
 * manual commit (we don't auto-rewrite src/lib/prompts/*.ts files).
 */

import { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

interface VersionStats {
  promptKey: string;
  version: string;
  status: string;
  uses: number;
  positive: number;
  negative: number;
  winRate: number | null;
  avgViralScore: number | null;
}

interface Decision {
  id: string;
  promptKey: string;
  version: string;
  kind: "promote_to_stable" | "deprecate_stale" | "deprecate_loser";
  reason: string;
  stats: VersionStats;
  appliedAt: string | null;
  appliedBy: string | null;
  createdAt: string;
}

const KIND_META: Record<
  Decision["kind"],
  { label: string; cls: string; icon: string }
> = {
  promote_to_stable: {
    label: "Promote → stable",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
    icon: "🏆",
  },
  deprecate_stale: {
    label: "Stable'ı emekliye ayır",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    icon: "🌅",
  },
  deprecate_loser: {
    label: "Experimental'ı kapat",
    cls: "border-red-500/40 bg-red-500/10 text-red-300",
    icon: "⛔",
  },
};

export default function DecisionsPanel() {
  const toast = useToast();
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applyingId, setApplyingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/prompts/decisions?pending=1", {
        cache: "no-store",
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Hata");
      setDecisions(json.data.decisions);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hata");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  async function apply(id: string) {
    setApplyingId(id);
    try {
      const res = await fetch("/api/admin/prompts/decisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decisionId: id }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Hata");
      toast.success("Karar işaretlendi. Kod commit'i hâlâ manuel.");
      setDecisions((prev) => prev.filter((d) => d.id !== id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Hata");
    } finally {
      setApplyingId(null);
    }
  }

  if (loading && decisions.length === 0) {
    return (
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
        <div className="h-24 animate-pulse rounded-xl bg-zinc-900/50" />
      </section>
    );
  }

  if (error) {
    return (
      <section className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">
        ⚠️ {error}
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-white">
            Reinforcement: Bekleyen Kararlar
          </h2>
          <p className="text-xs text-zinc-500">
            Nightly cron her gece çalışır. Burada işaretlediğin kararı sen
            sonraki commit'te kod tarafında yansıtırsın (manuel review).
          </p>
        </div>
        <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-bold text-zinc-300">
          {decisions.length}
        </span>
      </div>

      {decisions.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-800 p-6 text-center">
          <p className="text-2xl">😎</p>
          <p className="mt-2 text-xs font-bold text-zinc-300">
            Bekleyen karar yok
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Engine yeterli sample biriktirince yeni öneriler buraya gelir.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          <AnimatePresence initial={false}>
            {decisions.map((d) => {
              const meta = KIND_META[d.kind];
              const winPct =
                d.stats.winRate != null
                  ? Math.round(d.stats.winRate * 100)
                  : null;
              return (
                <motion.li
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40"
                >
                  <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
                    <div className="flex flex-1 items-start gap-3">
                      <div
                        className={cn(
                          "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-xl",
                          meta.cls
                        )}
                      >
                        {meta.icon}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-violet-300">
                            {d.promptKey}
                          </span>
                          <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-200">
                            {d.version}
                          </span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest ring-1",
                              meta.cls
                            )}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-zinc-300">{d.reason}</p>
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-zinc-500">
                          <span>
                            Kullanım <span className="text-zinc-300">{d.stats.uses}</span>
                          </span>
                          <span>·</span>
                          <span className="text-emerald-300">
                            👍 {d.stats.positive}
                          </span>
                          <span className="text-red-300">👎 {d.stats.negative}</span>
                          {winPct != null && (
                            <>
                              <span>·</span>
                              <span>
                                Win <span className="text-violet-300">{winPct}%</span>
                              </span>
                            </>
                          )}
                          {d.stats.avgViralScore != null && (
                            <>
                              <span>·</span>
                              <span>
                                Viral{" "}
                                <span className="text-violet-300">
                                  {d.stats.avgViralScore}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => apply(d.id)}
                      disabled={applyingId === d.id}
                      className="shrink-0 rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 px-3 py-1.5 text-xs font-bold text-white shadow shadow-violet-500/20 transition active:scale-95 hover:from-violet-500 hover:to-pink-500 disabled:opacity-50"
                    >
                      {applyingId === d.id ? "…" : "Uygula"}
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </section>
  );
}
