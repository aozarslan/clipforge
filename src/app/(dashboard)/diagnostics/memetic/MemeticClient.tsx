"use client";

/**
 * Memetic Engine dashboard UI.
 *
 * Three rows:
 *   1) Hook pattern leaderboard — which pattern wins picks
 *   2) Prompt version usage — distribution of v1.0.0 vs canary v1.1.0
 *   3) Feedback breakdown — positive vs negative by target (hook/caption/score)
 *
 * Plus a "top clips" gallery showing winners over the lookback window.
 */

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

type SinceWindow = "7d" | "14d" | "30d" | "90d";

interface MemeticResponse {
  since: string;
  hookPatterns: Array<{
    pattern: string;
    picks: number;
    avgScore: number;
    avgPosition: number | null;
  }>;
  promptVersions: Array<{
    key: string;
    version: string;
    uses: number;
    status: string | null;
    canaryPct: number | null;
  }>;
  feedbackBreakdown: Array<{
    target: string;
    positive: number;
    negative: number;
    ratio: number;
  }>;
  feedbackStats: {
    total: number;
    positive: number;
    negative: number;
    overallSentiment: number | null;
  };
  topClips: Array<{
    id: string;
    title: string | null;
    viralScore: number | null;
    duration: number;
    hashtags: string[];
    platform: string | null;
    published: boolean;
    project: { id: string; title: string | null; outputLanguage: string };
  }>;
}

const PATTERN_META: Record<string, { label: string; icon: string; cls: string }> = {
  curiosity_gap: { label: "Curiosity Gap", icon: "🧠", cls: "from-violet-500 to-pink-500" },
  loss_aversion: { label: "Loss Aversion", icon: "⚠️", cls: "from-red-500 to-orange-500" },
  pattern_interrupt: { label: "Pattern Interrupt", icon: "⚡", cls: "from-cyan-500 to-blue-500" },
  iddia_test: { label: "İddia Test", icon: "🎯", cls: "from-amber-500 to-yellow-500" },
  personal_revelation: { label: "Personal Reveal", icon: "💡", cls: "from-emerald-500 to-green-500" },
  unknown: { label: "Bilinmeyen", icon: "❓", cls: "from-zinc-500 to-zinc-700" },
};

const FEEDBACK_TARGET_LABEL: Record<string, string> = {
  hook: "Hook",
  caption: "Caption",
  viral_score: "Viral Skor",
  clip: "Klip (genel)",
};

const WINDOWS: { value: SinceWindow; label: string }[] = [
  { value: "7d", label: "7 gün" },
  { value: "14d", label: "14 gün" },
  { value: "30d", label: "30 gün" },
  { value: "90d", label: "90 gün" },
];

interface QueryState {
  since: SinceWindow;
  data: MemeticResponse | null;
  error: string | null;
  /** Bumped on every since change so the effect can ignore stale responses */
  reqId: number;
}

export default function MemeticClient() {
  // All state in one object — the effect only writes the response, never
  // pre-marks loading. Avoids react-compiler's set-state-in-effect rule.
  const [state, setState] = useState<QueryState>({
    since: "14d",
    data: null,
    error: null,
    reqId: 0,
  });

  const setSince = (since: SinceWindow) =>
    setState((s) => ({ ...s, since, error: null, reqId: s.reqId + 1 }));

  useEffect(() => {
    const id = state.reqId;
    fetch(`/api/admin/memetic?since=${state.since}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json();
        if (!json.success) throw new Error(json.error ?? "Hata");
        setState((s) =>
          s.reqId === id
            ? { ...s, data: json.data as MemeticResponse, error: null }
            : s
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

  const maxPicks = useMemo(() => {
    if (!data) return 0;
    return Math.max(0, ...data.hookPatterns.map((p) => p.picks));
  }, [data]);

  const maxUses = useMemo(() => {
    if (!data) return 0;
    return Math.max(0, ...data.promptVersions.map((p) => p.uses));
  }, [data]);

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 right-0 h-80 w-80 rounded-full bg-violet-600/8 blur-3xl" />
        <div className="absolute bottom-0 left-0 h-80 w-80 rounded-full bg-pink-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        {/* Header */}
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
              </span>
              Memetic Engine v1
            </div>
            <h1 className="bg-gradient-to-r from-white via-violet-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
              Hangi kalıp viral olur, hangi prompt kazanır?
            </h1>
            <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
              Kullanıcı geri bildirimi → hook tercihleri → prompt versiyon
              performansı. Buradaki sinyaller bir sonraki prompt&apos;u kim
              kazanır kararına gider.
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
                      ? "bg-violet-600 text-white"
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

        {loading && !data ? (
          <Skeleton />
        ) : data ? (
          <>
            {/* Overall sentiment hero */}
            <SentimentHero stats={data.feedbackStats} />

            {/* 2-col grid: hook patterns + prompt versions */}
            <div className="grid gap-4 lg:grid-cols-2">
              <Panel
                title="Hook Pattern Liderliği"
                subtitle="Kullanıcıların seçtiği viral kalıplar"
                icon="🎯"
              >
                {data.hookPatterns.length === 0 ? (
                  <Empty>Henüz hook seçimi yok.</Empty>
                ) : (
                  <div className="space-y-3">
                    {data.hookPatterns.map((p) => {
                      const meta = PATTERN_META[p.pattern] ?? PATTERN_META.unknown;
                      const pct = maxPicks > 0 ? (p.picks / maxPicks) * 100 : 0;
                      return (
                        <div key={p.pattern}>
                          <div className="mb-1 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                              <span>{meta.icon}</span>
                              {meta.label}
                            </span>
                            <span className="flex items-center gap-2 text-[11px] text-zinc-500">
                              <span className="tabular-nums">{p.picks} pick</span>
                              <span className="text-violet-300">avg {p.avgScore}</span>
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                            <motion.div
                              className={cn("h-full rounded-full bg-gradient-to-r", meta.cls)}
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.5, ease: "easeOut" }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>

              <Panel
                title="Prompt Versiyon Kullanımı"
                subtitle="A/B trafiği — kim daha çok çağrılıyor?"
                icon="🧬"
              >
                {data.promptVersions.length === 0 ? (
                  <Empty>Bu pencerede prompt çağrısı yok.</Empty>
                ) : (
                  <div className="space-y-2">
                    {data.promptVersions.map((pv) => {
                      const pct = maxUses > 0 ? (pv.uses / maxUses) * 100 : 0;
                      const statusCls =
                        pv.status === "stable"
                          ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30"
                          : pv.status === "experimental"
                          ? "bg-amber-500/15 text-amber-300 ring-amber-500/30"
                          : pv.status === "deprecated"
                          ? "bg-zinc-700/40 text-zinc-400 ring-zinc-600/30"
                          : "bg-zinc-700/40 text-zinc-400 ring-zinc-600/30";
                      return (
                        <div
                          key={`${pv.key}-${pv.version}`}
                          className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"
                        >
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate font-mono text-xs font-bold text-violet-300">
                                {pv.key}
                              </span>
                              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-300">
                                {pv.version}
                              </span>
                              {pv.status && (
                                <span
                                  className={cn(
                                    "rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ring-1",
                                    statusCls
                                  )}
                                >
                                  {pv.status}
                                </span>
                              )}
                            </div>
                            <span className="shrink-0 text-[11px] font-bold tabular-nums text-zinc-300">
                              {pv.uses}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                            <motion.div
                              className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.4 }}
                            />
                          </div>
                          {typeof pv.canaryPct === "number" && (
                            <p className="mt-1 text-[10px] text-zinc-500">
                              canary {pv.canaryPct}%
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Panel>
            </div>

            {/* Feedback breakdown matrix */}
            <Panel
              title="Feedback Dağılımı"
              subtitle="Hedef başına olumlu/olumsuz oran — düşük oranlı target'ları düzeltmen lazım"
              icon="💬"
            >
              {data.feedbackBreakdown.length === 0 ? (
                <Empty>Geri bildirim yok.</Empty>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {data.feedbackBreakdown.map((fb) => {
                    const total = fb.positive + fb.negative;
                    const pct = total > 0 ? (fb.positive / total) * 100 : 0;
                    const tone =
                      fb.ratio >= 0.7
                        ? "emerald"
                        : fb.ratio >= 0.4
                        ? "amber"
                        : "red";
                    const toneCls =
                      tone === "emerald"
                        ? "from-emerald-500 to-teal-500 text-emerald-300"
                        : tone === "amber"
                        ? "from-amber-500 to-orange-500 text-amber-300"
                        : "from-red-500 to-pink-500 text-red-300";
                    return (
                      <div
                        key={fb.target}
                        className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"
                      >
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-zinc-200">
                            {FEEDBACK_TARGET_LABEL[fb.target] ?? fb.target}
                          </span>
                          <span
                            className={cn(
                              "rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold",
                              toneCls.split(" ").pop()
                            )}
                          >
                            {Math.round(pct)}%
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
                          <motion.div
                            className={cn(
                              "h-full rounded-full bg-gradient-to-r",
                              toneCls.split(" ").slice(0, -1).join(" ")
                            )}
                            initial={{ width: 0 }}
                            animate={{ width: `${pct}%` }}
                            transition={{ duration: 0.4 }}
                          />
                        </div>
                        <div className="mt-2 flex justify-between text-[10px] text-zinc-500">
                          <span>👍 {fb.positive}</span>
                          <span>👎 {fb.negative}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            {/* Top clips */}
            <Panel
              title="Pencere İçindeki En İyi Klipler"
              subtitle="AI viral skoruna göre — admins manuel inceleyebilir"
              icon="🏆"
            >
              {data.topClips.length === 0 ? (
                <Empty>Hazır klip yok.</Empty>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {data.topClips.map((c) => (
                    <Link
                      key={c.id}
                      href={`/project/${c.project.id}`}
                      className="group flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 transition hover:border-violet-500/40 hover:bg-zinc-900"
                    >
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-black text-white">
                        {c.viralScore ?? "?"}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-zinc-100 group-hover:text-white">
                          {c.title || "Başlıksız"}
                        </p>
                        <p className="truncate text-[10px] text-zinc-500">
                          {c.project.title || "Proje"} · {c.duration}s · {c.project.outputLanguage.toUpperCase()}
                          {c.published && (
                            <span className="ml-1 text-emerald-400">· yayında</span>
                          )}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </Panel>
          </>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function SentimentHero({ stats }: { stats: MemeticResponse["feedbackStats"] }) {
  const pct = stats.overallSentiment != null ? Math.round(stats.overallSentiment * 100) : null;
  const tone =
    pct == null ? "zinc" : pct >= 70 ? "emerald" : pct >= 40 ? "amber" : "red";
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 p-5">
      <div className="grid gap-4 sm:grid-cols-4">
        <Metric
          label="Toplam feedback"
          value={stats.total.toString()}
          tone="violet"
        />
        <Metric
          label="Olumlu"
          value={stats.positive.toString()}
          tone="emerald"
        />
        <Metric
          label="Olumsuz"
          value={stats.negative.toString()}
          tone="red"
        />
        <Metric
          label="Sentiment"
          value={pct == null ? "—" : `${pct}%`}
          tone={tone}
        />
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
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
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
        {label}
      </p>
      <p className={cn("mt-1 text-3xl font-black tabular-nums", cls)}>{value}</p>
    </div>
  );
}

function Panel({
  title,
  subtitle,
  icon,
  children,
}: {
  title: string;
  subtitle: string;
  icon: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 backdrop-blur">
      <div className="mb-4 flex items-start gap-2">
        <span className="text-xl">{icon}</span>
        <div>
          <h2 className="text-sm font-bold text-white">{title}</h2>
          <p className="text-xs text-zinc-500">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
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
      <div className="h-28 animate-pulse rounded-2xl bg-zinc-900/50" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="h-64 animate-pulse rounded-2xl bg-zinc-900/50" />
        <div className="h-64 animate-pulse rounded-2xl bg-zinc-900/50" />
      </div>
      <div className="h-44 animate-pulse rounded-2xl bg-zinc-900/50" />
    </div>
  );
}
