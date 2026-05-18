"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ClipData } from "./types";

interface Props {
  projectId: string;
  clips: ClipData[];
}

type Goal = "watch_time" | "engagement" | "discovery";

interface Episode {
  position: number;
  clipId: string;
  postingDay: string;
  bridgeIntro: string;
  reasoning: string;
}

interface SerialPlan {
  title: string;
  description: string;
  goal: Goal;
  episodes: Episode[];
  estimatedReach: string;
  hashtagStrategy: string[];
}

const GOAL_LABEL: Record<Goal, { icon: string; label: string; hint: string }> = {
  watch_time: {
    icon: "⏱️",
    label: "İzleme Süresi",
    hint: "Return-visit yaratır, cliffhanger ağırlıklı",
  },
  engagement: {
    icon: "💬",
    label: "Etkileşim",
    hint: "Yorum + paylaşım tetikler",
  },
  discovery: {
    icon: "🔭",
    label: "Keşfedilme",
    hint: "Yeni izleyici çekmeye odaklı",
  },
};

/**
 * AI Yönetmen / Serial Mode panel.
 *
 * Pazarda eşi olmayan özellik: kullanıcı 3-8 klip seçer, AI bunları çoklu-bölüm
 * bir DİZİ olarak organize eder — sıralama + posting takvimi + bridge teaser'lar.
 *
 * Konum: "From clipping to serial storytelling" — TikTok 2026 algoritması
 * watch-time + return-visit sinyallerine ağırlık verirken bizim ürünümüz
 * tek-klip değil seri kuruyor. Rakip yok.
 */
export default function SerialModePanel({ projectId, clips }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [goal, setGoal] = useState<Goal>("watch_time");
  const [plan, setPlan] = useState<SerialPlan | null>(null);
  const [expanded, setExpanded] = useState(false);

  // Filter to READY clips with fileKey
  const eligibleClips = clips.filter((c) => c.status === "READY" && c.fileKey);

  const generateMutation = useMutation({
    mutationFn: async (): Promise<SerialPlan> => {
      const res = await fetch(`/api/projects/${projectId}/serial`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clipIds: Array.from(selected),
          goal,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "AI seri üretemedi");
      return data.data as SerialPlan;
    },
    onSuccess: (p) => setPlan(p),
  });

  function toggle(clipId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(clipId)) next.delete(clipId);
      else next.add(clipId);
      return next;
    });
    // Reset plan if selection changes
    if (plan) setPlan(null);
  }

  function copyAll() {
    if (!plan) return;
    const text = [
      `🎬 ${plan.title}`,
      "",
      plan.description,
      "",
      `Tahmini erişim: ${plan.estimatedReach}`,
      "",
      "BÖLÜMLER:",
      ...plan.episodes.map(
        (ep) =>
          `📍 Bölüm ${ep.position} (${ep.postingDay})\n   ${ep.bridgeIntro}\n   → ${ep.reasoning}`
      ),
      "",
      `Hashtag stratejisi: ${plan.hashtagStrategy.map((h) => "#" + h).join(" ")}`,
    ].join("\n");
    navigator.clipboard?.writeText(text);
  }

  if (eligibleClips.length < 2) {
    return null; // Not enough clips yet
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/[0.08] via-zinc-900/40 to-pink-500/[0.05] shadow-lg">
      {/* Header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-5 py-4 text-left transition hover:bg-violet-500/[0.04]"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 text-lg shadow-lg shadow-violet-500/30">
            🎬
          </span>
          <div>
            <h2 className="text-base font-bold text-white">
              AI Yönetmen
              <span className="ml-2 rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-violet-300">
                Yeni
              </span>
            </h2>
            <p className="text-xs text-zinc-400">
              Bu kliplerden çoklu-bölüm bir dizi oluştur — algoritma için optimize
            </p>
          </div>
        </div>
        <svg
          className={cn(
            "h-5 w-5 text-zinc-400 transition-transform",
            expanded && "rotate-180"
          )}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-5 border-t border-zinc-800 px-5 py-5">
              {/* Step 1: Goal */}
              <div>
                <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                  1. Hedef seç
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(GOAL_LABEL) as Goal[]).map((g) => {
                    const info = GOAL_LABEL[g];
                    const active = goal === g;
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setGoal(g);
                          if (plan) setPlan(null);
                        }}
                        className={cn(
                          "rounded-xl border px-3 py-2.5 text-left transition",
                          active
                            ? "border-violet-500 bg-violet-500/15 shadow-md shadow-violet-500/10"
                            : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                        )}
                      >
                        <div className="text-lg">{info.icon}</div>
                        <div className={cn("text-xs font-semibold", active ? "text-white" : "text-zinc-300")}>
                          {info.label}
                        </div>
                        <div className="mt-0.5 text-[10px] leading-tight text-zinc-500">
                          {info.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Clip selection */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                    2. Klipleri seç ({selected.size}/{Math.min(eligibleClips.length, 10)})
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(new Set(eligibleClips.slice(0, 8).map((c) => c.id)));
                        if (plan) setPlan(null);
                      }}
                      className="text-[10px] text-zinc-500 underline-offset-2 hover:text-zinc-200 hover:underline"
                    >
                      İlk 8'i seç
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(new Set());
                        if (plan) setPlan(null);
                      }}
                      className="text-[10px] text-zinc-500 underline-offset-2 hover:text-zinc-200 hover:underline"
                    >
                      Temizle
                    </button>
                  </div>
                </div>
                <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950/40 p-2 sm:grid-cols-3 md:grid-cols-4">
                  {eligibleClips.map((clip) => {
                    const isSelected = selected.has(clip.id);
                    const disabled = !isSelected && selected.size >= 10;
                    return (
                      <button
                        key={clip.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => toggle(clip.id)}
                        className={cn(
                          "relative overflow-hidden rounded-lg border text-left transition disabled:cursor-not-allowed disabled:opacity-40",
                          isSelected
                            ? "border-violet-500 ring-2 ring-violet-500/30"
                            : "border-zinc-800 hover:border-zinc-700"
                        )}
                      >
                        <div className="relative aspect-video bg-zinc-900">
                          {clip.thumbnailUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={clip.thumbnailUrl}
                              alt={clip.title ?? "Klip"}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-xl text-zinc-700">
                              🎬
                            </div>
                          )}
                          {clip.viralScore != null && (
                            <span className="absolute right-1 top-1 rounded bg-black/70 px-1 py-0.5 text-[9px] font-bold text-white backdrop-blur">
                              🔥{Math.round(clip.viralScore)}
                            </span>
                          )}
                          {isSelected && (
                            <div className="absolute inset-0 flex items-center justify-center bg-violet-500/30">
                              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg">
                                <svg
                                  className="h-4 w-4"
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth={3}
                                >
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                              </span>
                            </div>
                          )}
                        </div>
                        <p className="line-clamp-1 px-1.5 py-1 text-[10px] text-zinc-400">
                          {clip.title ?? "İsimsiz klip"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Generate button */}
              <button
                type="button"
                onClick={() => generateMutation.mutate()}
                disabled={selected.size < 2 || generateMutation.isPending}
                className={cn(
                  "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition",
                  selected.size >= 2 && !generateMutation.isPending
                    ? "bg-gradient-to-r from-violet-600 to-pink-600 text-white shadow-lg shadow-violet-500/30 hover:from-violet-500 hover:to-pink-500"
                    : "bg-zinc-800 text-zinc-600"
                )}
              >
                {generateMutation.isPending ? (
                  <>
                    <Spinner />
                    AI dizi planı kuruyor…
                  </>
                ) : (
                  <>
                    <SparkleIcon />
                    Dizi planı oluştur
                  </>
                )}
              </button>

              {generateMutation.isError && (
                <p className="text-xs text-red-400">
                  {generateMutation.error instanceof Error
                    ? generateMutation.error.message
                    : "Hata"}
                </p>
              )}

              {/* Plan result */}
              {plan && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="space-y-4 rounded-xl border border-violet-500/40 bg-gradient-to-br from-violet-500/[0.06] to-pink-500/[0.04] p-4"
                >
                  {/* Title + description */}
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-violet-400">
                      🎬 Dizi Başlığı
                    </p>
                    <h3 className="mb-1 text-lg font-bold text-white">{plan.title}</h3>
                    <p className="text-xs leading-relaxed text-zinc-300">
                      {plan.description}
                    </p>
                    <p className="mt-2 text-[11px] text-zinc-500">
                      📊 Tahmini erişim: <span className="text-zinc-300">{plan.estimatedReach}</span>
                    </p>
                  </div>

                  {/* Episodes */}
                  <div>
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Bölümler ({plan.episodes.length})
                    </p>
                    <ol className="space-y-2">
                      {plan.episodes.map((ep) => {
                        const clipMeta = clips.find((c) => c.id === ep.clipId);
                        return (
                          <li
                            key={ep.position}
                            className="flex gap-3 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                          >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-xs font-bold text-violet-300 ring-1 ring-violet-500/30">
                              {ep.position}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="mb-1 flex items-center justify-between gap-2">
                                <p className="line-clamp-1 text-sm font-semibold text-white">
                                  {clipMeta?.title ?? "(klip)"}
                                </p>
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/30">
                                  📅 {ep.postingDay}
                                </span>
                              </div>
                              <p className="text-xs leading-snug text-zinc-300">
                                {ep.bridgeIntro}
                              </p>
                              <p className="mt-1 text-[10px] italic text-zinc-500">
                                AI: {ep.reasoning}
                              </p>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* Hashtag strategy */}
                  {plan.hashtagStrategy.length > 0 && (
                    <div>
                      <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                        Hashtag Stratejisi
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {plan.hashtagStrategy.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-0.5 text-[11px] text-violet-200"
                          >
                            #{tag.replace(/^#/, "")}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Copy all */}
                  <button
                    type="button"
                    onClick={copyAll}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                    Tüm planı kopyala
                  </button>
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M9.937 15.5A2 2 0 008.5 14.063l-6.135-1.582a.5.5 0 010-.962L8.5 9.936A2 2 0 009.937 8.5l1.582-6.135a.5.5 0 01.963 0L14.063 8.5A2 2 0 0015.5 9.937l6.135 1.581a.5.5 0 010 .964L15.5 14.063a2 2 0 00-1.437 1.437l-1.582 6.135a.5.5 0 01-.963 0z" />
    </svg>
  );
}
