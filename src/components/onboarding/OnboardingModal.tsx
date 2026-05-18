"use client";

/**
 * Onboarding modal — auto-opens on first dashboard visit for users with 0 projects.
 * Dismissal is persisted in localStorage (`clipforge:onboarded:v1`).
 *
 * Designed to be unobtrusive: backdrop click + ESC + explicit "Daha sonra" all dismiss.
 * The primary CTA navigates to /new (the upload page) and persists the flag.
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";

const STORAGE_KEY = "clipforge:onboarded:v1";

interface OnboardingModalProps {
  /** If true, the user already has projects — never auto-open. */
  hasProjects: boolean;
}

export default function OnboardingModal({ hasProjects }: OnboardingModalProps) {
  const [open, setOpen] = useState(false);

  // Auto-open on first visit for users with zero projects, OR when a manual
  // ?onboarding=1 query param is present (used by the settings "re-show" button).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const params =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const forced = params?.get("onboarding") === "1";

    if (forced) {
      timer = setTimeout(() => setOpen(true), 200);
      return () => {
        if (timer) clearTimeout(timer);
      };
    }

    if (hasProjects) return;
    try {
      if (typeof window !== "undefined" && !window.localStorage.getItem(STORAGE_KEY)) {
        timer = setTimeout(() => setOpen(true), 350);
      }
    } catch {
      // localStorage unavailable (e.g. Safari private) — show once per page load.
      timer = setTimeout(() => setOpen(true), 350);
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [hasProjects]);

  // Close on ESC for keyboard users.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const dismiss = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // No-op — best effort.
    }
    // Clean up ?onboarding=1 from URL so refresh doesn't re-trigger.
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has("onboarding")) {
        url.searchParams.delete("onboarding");
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // No-op.
    }
    setOpen(false);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={dismiss}
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
        >
          <motion.div
            key="card"
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-violet-500/20 bg-zinc-950 shadow-2xl shadow-violet-500/10"
          >
            {/* Background glow */}
            <div className="pointer-events-none absolute -top-32 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-violet-600/30 blur-[120px]" />

            {/* Close (×) */}
            <button
              type="button"
              onClick={dismiss}
              aria-label="Kapat"
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800 hover:text-white"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            {/* Header */}
            <div className="relative px-6 pt-10 pb-5 text-center sm:px-8">
              <div className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 ring-1 ring-violet-500/30">
                <span className="text-3xl">✨</span>
              </div>

              <h2 id="onboarding-title" className="mb-2 text-2xl font-bold text-white">
                ClipForge&apos;a hoş geldin!
              </h2>
              <p className="mx-auto max-w-sm text-sm leading-relaxed text-zinc-400">
                Uzun videolarını saniyeler içinde TikTok / Reels / Shorts için viral
                kliplere dönüştür — Türkçe caption, hook ve hashtag dahil.
              </p>
            </div>

            {/* Steps */}
            <div className="relative space-y-2.5 px-6 pb-6 sm:px-8">
              <Step
                n={1}
                title="Yükle veya YouTube linki yapıştır"
                desc="Dosya sürükle-bırak veya hazır link — ikisi de saniyeler içinde başlar."
              />
              <Step
                n={2}
                title="AI viral anları yakalar"
                desc="Whisper transkript üretir, GPT-4o en güçlü 3-15 anı seçer, 9:16 dikey crop uygulanır."
              />
              <Step
                n={3}
                title="Hazır klipleri indir"
                desc="Her klibe Türkçe caption, hook ve hashtag gömülü. Subtitle stilini sen seçersin."
              />
            </div>

            {/* Footer / CTAs */}
            <div className="relative flex flex-col gap-2 border-t border-zinc-800/80 bg-zinc-900/40 p-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={dismiss}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              >
                Daha sonra
              </button>
              <Link
                href="/new"
                onClick={dismiss}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500 hover:shadow-violet-500/50"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                </svg>
                İlk klibimi oluştur
              </Link>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-3.5">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-xs font-bold text-violet-300 ring-1 ring-violet-500/30">
        {n}
      </div>
      <div className="min-w-0 text-left">
        <h3 className="mb-0.5 text-sm font-semibold text-white">{title}</h3>
        <p className="text-xs leading-relaxed text-zinc-400">{desc}</p>
      </div>
    </div>
  );
}
