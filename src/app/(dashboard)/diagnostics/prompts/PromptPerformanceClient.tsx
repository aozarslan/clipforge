"use client";

/**
 * Prompt Performance head-to-head UI.
 *
 * Two views:
 *   1) Head-to-head per prompt key — shows v1 vs v2+ with verdict
 *   2) Flat leaderboard — all versions sorted by uses
 *
 * Each row exposes: uses, unique clips, positive feedback, negative feedback,
 * win rate (positive / total feedback), avg viral score of generated clips,
 * and (for hookVariants) how many times users explicitly picked variants.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import DecisionsPanel from "./DecisionsPanel";

type SinceWindow = "7d" | "14d" | "30d" | "90d";

interface VersionRow {
  promptKey: string;
  version: string;
  status: string | null;
  canaryPct: number | null;
  uses: number;
  uniqueClips: number;
  positive: number;
  negative: number;
  winRate: number | null;
  avgViralScore: number | null;
  hookPicked: number;
}

interface HeadToHead {
  promptKey: string;
  versions: VersionRow[];
  winner: string | null;
  verdict: string;
}

interface Response {
  since: string;
  perVersion: VersionRow[];
  headToHead: HeadToHead[];
}

const WINDOWS: { value: SinceWindow; label: string }[] = [
  { value: "7d", label: "7 gün" },
  { value: "14d", label: "14 gün" },
  { value: "30d", label: "30 gün" },
  { value: "90d", label: "90 gün" },
];

interface QueryState {
  since: SinceWindow;
  data: Response | null;
  error: string | null;
  /** Pending request id — bumped to invalidate stale responses */
  reqId: number;
}

export default function PromptPerformanceClient() {
  // All state in one object — the effect only writes the response, never
  // pre-marks loading. Avoids react-compiler's set-state-in-effect rule.
  const [state, setState] = useState<QueryState>({
    since: "30d",
    data: null,
    error: null,
    reqId: 0,
  });

  const setSince = (since: SinceWindow) =>
    setState((s) => ({ ...s, since, error: null, reqId: s.reqId + 1 }));

  useEffect(() => {
    const id = state.reqId;
    fetch(`/api/admin/prompts/performance?since=${state.since}`, {
      cache: "no-store",
    })
      .then(async (r) => {
        const json = await r.json();
        if (!json.success) throw new Error(json.error ?? "Hata");
        setState((s) =>
          s.reqId === id ? { ...s, data: json.data as Response, error: null } : s
        );
      })
      .catch((e) => {
        setState((s) =>
          s.reqId === id
            ? { ...s, error: e instanceof Error ? e.message : "İstek başarısız" }
            : s
        );
      });
  }, [state.since, state.reqId]);

  const data = state.data;
  const loading = state.data === null && state.error === null;
  const error = state.error;
  const since = state.since;

  const maxUses = useMemo(() => {
    if (!data) return 0;
    return Math.max(0, ...data.perVersion.map((p) => p.uses));
  }, [data]);

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/3 h-72 w-72 rounded-full bg-pink-500/8 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-72 w-72 rounded-full bg-cyan-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-pink-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pink-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-pink-500" />
              </span>
              Prompt Performance
            </div>
            <h1 className="bg-gradient-to-r from-white via-pink-100 to-violet-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
              v1 vs v2 — kim kazanır?
            </h1>
            <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
              Her prompt key için A/B kazananını seç. Stable&apos;a graduate
              etmeye hazır versiyonlar burada işaretlenir.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-end">
            <Link
              href="/diagnostics"
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white"
            >
              ←
              <span className="ml-1 hidden sm:inline">Diagnostics</span>
            </Link>
            <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              {WINDOWS.map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => setSince(w.value)}
                  className={cn(
                    "rounded-md px-2 py-1 text-[10px] font-semibold transition active:scale-90 sm:px-2.5 sm:text-[11px]",
                    since === w.value
                      ? "bg-pink-600 text-white"
                      : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                  )}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
        </motion.header>

        {error && (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
            ⚠️ {error}
          </div>
        )}

        {/* Reinforcement Engine pending decisions — always shown, fetches itself */}
        <DecisionsPanel />

        {loading && !data ? (
          <Skeleton />
        ) : data ? (
          <>
            {/* Head-to-head per prompt key */}
            <section className="space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Prompt Key Karşılaştırması</h2>
                <p className="text-xs text-zinc-500">
                  Her prompt key için en iyi performans gösteren versiyon
                  &quot;kazanan&quot; etiketi alır.
                </p>
              </div>
              {data.headToHead.length === 0 ? (
                <Empty>Bu pencerede çağrılan prompt yok.</Empty>
              ) : (
                <div className="space-y-3">
                  {data.headToHead.map((h) => (
                    <PromptKeyCard key={h.promptKey} h2h={h} />
                  ))}
                </div>
              )}
            </section>

            {/* Flat leaderboard */}
            <section className="space-y-3">
              <div>
                <h2 className="text-sm font-bold text-white">Tüm Versiyonlar — Düz Liste</h2>
                <p className="text-xs text-zinc-500">
                  Kullanım sayısına göre sıralı.
                </p>
              </div>
              {/* Mobile: card list */}
              <div className="space-y-2 sm:hidden">
                {data.perVersion.map((v) => {
                  const winPct =
                    v.winRate != null ? Math.round(v.winRate * 100) : null;
                  return (
                    <div
                      key={`m-${v.promptKey}-${v.version}`}
                      className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-violet-300">
                          {v.promptKey}
                        </span>
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                          {v.version}
                        </span>
                        {v.status && (
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ring-1",
                              v.status === "stable"
                                ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                                : v.status === "experimental"
                                ? "bg-amber-500/10 text-amber-300 ring-amber-500/30"
                                : "bg-zinc-700/40 text-zinc-400 ring-zinc-600/30"
                            )}
                          >
                            {v.status}
                          </span>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-4 gap-1.5 text-[10px]">
                        <MobileStat label="Kullanım" value={v.uses} />
                        <MobileStat label="Klip" value={v.uniqueClips} />
                        <MobileStat
                          label="Win"
                          value={winPct == null ? "—" : `${winPct}%`}
                          tone={
                            winPct == null
                              ? undefined
                              : winPct >= 70
                              ? "emerald"
                              : winPct >= 40
                              ? "amber"
                              : "red"
                          }
                        />
                        <MobileStat
                          label="Viral"
                          value={v.avgViralScore ?? "—"}
                          tone="violet"
                        />
                      </div>
                      <div className="mt-1.5 flex justify-between text-[10px]">
                        <span className="text-emerald-300">👍 {v.positive || 0}</span>
                        <span className="text-red-300">👎 {v.negative || 0}</span>
                        <span className="text-pink-300">
                          Pick {v.hookPicked || 0}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop: table */}
              <div className="hidden overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/40 sm:block">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 bg-zinc-950/60 text-[10px] uppercase tracking-widest text-zinc-500">
                    <tr>
                      <th className="px-3 py-2.5">Prompt</th>
                      <th className="px-3 py-2.5">Versiyon</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Kullanım</th>
                      <th className="px-3 py-2.5 text-right">Klip</th>
                      <th className="px-3 py-2.5 text-right">👍</th>
                      <th className="px-3 py-2.5 text-right">👎</th>
                      <th className="px-3 py-2.5 text-right">Win %</th>
                      <th className="px-3 py-2.5 text-right">Avg viral</th>
                      <th className="px-3 py-2.5 text-right">Pick</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.perVersion.map((v) => {
                      const pct = maxUses > 0 ? (v.uses / maxUses) * 100 : 0;
                      const winPct = v.winRate != null ? Math.round(v.winRate * 100) : null;
                      return (
                        <tr
                          key={`${v.promptKey}-${v.version}`}
                          className="border-b border-zinc-800/40 last:border-0 hover:bg-zinc-900/50"
                        >
                          <td className="px-3 py-2.5 font-mono text-violet-300">
                            {v.promptKey}
                          </td>
                          <td className="px-3 py-2.5 text-zinc-200">{v.version}</td>
                          <td className="px-3 py-2.5">
                            {v.status ? (
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ring-1",
                                  v.status === "stable"
                                    ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                                    : v.status === "experimental"
                                    ? "bg-amber-500/10 text-amber-300 ring-amber-500/30"
                                    : "bg-zinc-700/40 text-zinc-400 ring-zinc-600/30"
                                )}
                              >
                                {v.status}
                              </span>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            <div className="inline-flex items-center gap-2">
                              <span className="font-semibold text-zinc-200">{v.uses}</span>
                              <div className="h-1 w-14 overflow-hidden rounded bg-zinc-800">
                                <motion.div
                                  className="h-full bg-gradient-to-r from-violet-500 to-pink-500"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${pct}%` }}
                                  transition={{ duration: 0.4 }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-zinc-400">
                            {v.uniqueClips}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-emerald-300">
                            {v.positive || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-red-300">
                            {v.negative || "—"}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {winPct == null ? (
                              <span className="text-zinc-600">—</span>
                            ) : (
                              <span
                                className={cn(
                                  "font-bold",
                                  winPct >= 70
                                    ? "text-emerald-300"
                                    : winPct >= 40
                                    ? "text-amber-300"
                                    : "text-red-300"
                                )}
                              >
                                {winPct}%
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums">
                            {v.avgViralScore != null ? (
                              <span className="text-violet-300">{v.avgViralScore}</span>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-pink-300">
                            {v.hookPicked || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function PromptKeyCard({ h2h }: { h2h: HeadToHead }) {
  const max = Math.max(0, ...h2h.versions.map((v) => v.uses));
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40 backdrop-blur">
      <div className="flex items-center justify-between border-b border-zinc-800/60 bg-zinc-950/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-bold text-violet-300">
            {h2h.promptKey}
          </span>
          <span className="text-[10px] text-zinc-500">·</span>
          <span className="text-[11px] text-zinc-400">{h2h.verdict}</span>
        </div>
        {h2h.winner && (
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-300 ring-1 ring-emerald-500/30">
            🏆 {h2h.winner}
          </span>
        )}
      </div>
      <div className="divide-y divide-zinc-800/40">
        {h2h.versions.map((v, idx) => {
          const winPct = v.winRate != null ? Math.round(v.winRate * 100) : null;
          const usePct = max > 0 ? (v.uses / max) * 100 : 0;
          const isWinner = h2h.winner === v.version;
          return (
            <div
              key={v.version}
              className={cn(
                "flex flex-col gap-2 px-3 py-3 transition sm:flex-row sm:items-center sm:gap-3 sm:px-4",
                isWinner && "bg-emerald-500/5"
              )}
            >
              <div className="flex items-center gap-2 sm:contents">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-zinc-800 text-xs font-black text-zinc-300 sm:h-7 sm:w-7">
                  {idx + 1}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className="text-sm font-bold text-zinc-100">{v.version}</span>
                    {v.status && (
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ring-1",
                          v.status === "stable"
                            ? "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30"
                            : v.status === "experimental"
                            ? "bg-amber-500/10 text-amber-300 ring-amber-500/30"
                            : "bg-zinc-700/40 text-zinc-400 ring-zinc-600/30"
                        )}
                      >
                        {v.status}
                      </span>
                    )}
                    {typeof v.canaryPct === "number" && (
                      <span className="text-[10px] text-zinc-500">
                        canary {v.canaryPct}%
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                      <motion.div
                        className={cn(
                          "h-full rounded-full bg-gradient-to-r",
                          isWinner
                            ? "from-emerald-400 to-emerald-500"
                            : "from-violet-500 to-pink-500"
                        )}
                        initial={{ width: 0 }}
                        animate={{ width: `${usePct}%` }}
                        transition={{ duration: 0.4 }}
                      />
                    </div>
                    <span className="w-12 shrink-0 text-right text-[10px] font-semibold tabular-nums text-zinc-300 sm:w-16 sm:text-[11px]">
                      {v.uses}<span className="hidden sm:inline"> kullanım</span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 justify-around gap-2 border-t border-zinc-800/40 pt-2 text-right text-[11px] sm:justify-end sm:gap-3 sm:border-t-0 sm:pt-0">
                <Stat label="Win" value={winPct == null ? "—" : `${winPct}%`} highlight={isWinner} />
                <Stat
                  label="👍"
                  value={String(v.positive)}
                  tone="emerald"
                />
                <Stat label="👎" value={String(v.negative)} tone="red" />
                <Stat
                  label="Viral"
                  value={v.avgViralScore == null ? "—" : String(v.avgViralScore)}
                  tone="violet"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
  highlight,
}: {
  label: string;
  value: string;
  tone?: "emerald" | "red" | "violet";
  highlight?: boolean;
}) {
  const toneCls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "red"
      ? "text-red-300"
      : tone === "violet"
      ? "text-violet-300"
      : highlight
      ? "text-emerald-300"
      : "text-zinc-200";
  return (
    <div className="flex flex-col items-center">
      <span className={cn("font-bold tabular-nums", toneCls)}>{value}</span>
      <span className="text-[9px] uppercase tracking-widest text-zinc-500">{label}</span>
    </div>
  );
}

function MobileStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string | number;
  tone?: "emerald" | "amber" | "red" | "violet";
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-300"
      : tone === "amber"
      ? "text-amber-300"
      : tone === "red"
      ? "text-red-300"
      : tone === "violet"
      ? "text-violet-300"
      : "text-zinc-100";
  return (
    <div className="rounded-md bg-zinc-950/60 px-1.5 py-1 text-center">
      <p className={cn("font-bold tabular-nums", cls)}>{value}</p>
      <p className="text-[8px] uppercase tracking-widest text-zinc-500">{label}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-zinc-800 p-6 text-center text-xs text-zinc-500">
      {children}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <div className="h-32 animate-pulse rounded-2xl bg-zinc-900/50" />
      <div className="h-32 animate-pulse rounded-2xl bg-zinc-900/50" />
      <div className="h-96 animate-pulse rounded-2xl bg-zinc-900/50" />
    </div>
  );
}
