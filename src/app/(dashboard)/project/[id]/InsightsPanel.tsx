"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";

interface Props {
  clipId: string;
}

interface Insights {
  strengths: string[];
  risks: string[];
  suggestion: string;
}

/**
 * Expandable AI-powered viral analysis panel. Click "AI Analiz" to fetch
 * a fresh evaluation of the current caption + hook + hashtags + score, then
 * see why the AI thinks it will land + risks + one quick improvement.
 *
 * Used in ClipCard. Stateless — backend regenerates each call so users
 * see updated analysis after editing content.
 */
export default function InsightsPanel({ clipId }: Props) {
  const [open, setOpen] = useState(false);

  const insightsMutation = useMutation({
    mutationFn: async (): Promise<Insights> => {
      const res = await fetch(`/api/clips/${clipId}/insights`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Analiz alınamadı");
      return data.data as Insights;
    },
  });

  function toggle() {
    if (!open) {
      // Lazy-fetch on first open
      if (!insightsMutation.data && !insightsMutation.isPending) {
        insightsMutation.mutate();
      }
    }
    setOpen((v) => !v);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-gradient-to-br from-violet-500/[0.04] to-zinc-900/40">
      <button
        type="button"
        onClick={toggle}
        className="flex w-full items-center justify-between px-3 py-2.5 text-left transition hover:bg-violet-500/[0.06]"
      >
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30">
            <SparklesIcon />
          </span>
          <span className="text-xs font-semibold text-zinc-200">
            AI Viral Analizi
          </span>
          {insightsMutation.isPending && <Dot />}
        </div>
        <ChevronIcon open={open} />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="space-y-3 px-3 pb-3">
              {insightsMutation.isPending && (
                <div className="flex items-center gap-2 py-3">
                  <Spinner />
                  <span className="text-xs text-zinc-500">
                    GPT-4o klibi analiz ediyor…
                  </span>
                </div>
              )}

              {insightsMutation.isError && (
                <div className="flex flex-col gap-2 py-2">
                  <p className="text-xs text-red-400">
                    {insightsMutation.error instanceof Error
                      ? insightsMutation.error.message
                      : "Analiz başarısız"}
                  </p>
                  <button
                    type="button"
                    onClick={() => insightsMutation.mutate()}
                    className="self-start rounded-md border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white"
                  >
                    Tekrar dene
                  </button>
                </div>
              )}

              {insightsMutation.data && (
                <>
                  {/* Strengths */}
                  <Section
                    label="Güçlü yönler"
                    badgeColor="emerald"
                    icon="✅"
                    items={insightsMutation.data.strengths}
                  />

                  {/* Risks */}
                  <Section
                    label="Riskler"
                    badgeColor="amber"
                    icon="⚠️"
                    items={insightsMutation.data.risks}
                  />

                  {/* Suggestion */}
                  <div className="rounded-lg border border-violet-500/30 bg-violet-500/[0.06] p-2.5">
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-violet-400">
                      💡 Öneri
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-200">
                      {insightsMutation.data.suggestion}
                    </p>
                  </div>

                  {/* Re-analyze action — useful after caption/hook edits */}
                  <button
                    type="button"
                    onClick={() => insightsMutation.mutate()}
                    disabled={insightsMutation.isPending}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900/50 py-1.5 text-[11px] font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200 disabled:opacity-50"
                  >
                    <RefreshIcon />
                    Yeniden analiz et
                  </button>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Section({
  label,
  badgeColor,
  icon,
  items,
}: {
  label: string;
  badgeColor: "emerald" | "amber";
  icon: string;
  items: string[];
}) {
  if (items.length === 0) return null;
  const color =
    badgeColor === "emerald" ? "text-emerald-400" : "text-amber-400";
  return (
    <div>
      <p
        className={`mb-1.5 text-[10px] font-semibold uppercase tracking-widest ${color}`}
      >
        {icon} {label}
      </p>
      <ul className="space-y-1.5">
        {items.map((item, i) => (
          <li
            key={i}
            className="flex gap-2 text-xs leading-relaxed text-zinc-200"
          >
            <span className={`mt-1.5 inline-block h-1 w-1 shrink-0 rounded-full ${
              badgeColor === "emerald" ? "bg-emerald-400" : "bg-amber-400"
            }`} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${open ? "rotate-180" : ""}`}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function SparklesIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24">
      <path d="M9.937 15.5A2 2 0 008.5 14.063l-6.135-1.582a.5.5 0 010-.962L8.5 9.936A2 2 0 009.937 8.5l1.582-6.135a.5.5 0 01.963 0L14.063 8.5A2 2 0 0015.5 9.937l6.135 1.581a.5.5 0 010 .964L15.5 14.063a2 2 0 00-1.437 1.437l-1.582 6.135a.5.5 0 01-.963 0z" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg
      className="h-3 w-3"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin text-violet-400" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function Dot() {
  return (
    <span className="relative inline-flex h-1.5 w-1.5">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
    </span>
  );
}
