"use client";

import { motion, AnimatePresence } from "framer-motion";

type SubtitleStyle = "tiktok" | "bold" | "minimal" | "none";

interface Props {
  style: SubtitleStyle;
  /** Override the sample text (default: "Bu cümleyi kaçıramazsın") */
  sample?: string;
}

const DEFAULT_SAMPLE = "Bu cümleyi kaçıramazsın";

/**
 * Live 9:16 mock preview showing how subtitles will look with the selected style.
 * Approximates the FFmpeg burn-in output with CSS so users can compare before
 * committing to a render.
 *
 * Updates live as the picker changes — no backend round-trip.
 */
export default function SubtitlePreview({ style, sample = DEFAULT_SAMPLE }: Props) {
  return (
    <div
      className="relative mx-auto w-full overflow-hidden rounded-xl border border-zinc-800 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black shadow-inner"
      style={{ aspectRatio: "9/16", maxWidth: 180 }}
    >
      {/* Fake video gradient background */}
      <div className="pointer-events-none absolute inset-0 opacity-60">
        <div className="absolute -top-10 left-1/2 h-32 w-32 -translate-x-1/2 rounded-full bg-violet-500/30 blur-2xl" />
        <div className="absolute bottom-1/4 left-0 h-24 w-24 rounded-full bg-pink-500/20 blur-2xl" />
      </div>

      {/* Mock person silhouette icon (just for visual reference) */}
      <div className="absolute left-1/2 top-[28%] flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full bg-zinc-700/40 backdrop-blur">
        <svg className="h-6 w-6 text-zinc-500/70" fill="currentColor" viewBox="0 0 24 24">
          <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
        </svg>
      </div>

      {/* "ÖRNEK" small label */}
      <div className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-wider text-zinc-400 backdrop-blur">
        Önizleme
      </div>

      {/* Subtitle render zone — bottom third */}
      <div className="absolute inset-x-0 bottom-0 flex h-[42%] flex-col items-center justify-end pb-3">
        <AnimatePresence mode="wait">
          <motion.div
            key={style}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="px-2 text-center"
          >
            <SubtitleTextByStyle style={style} text={sample} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

/**
 * Renders the sample text styled to approximate the FFmpeg burn-in output
 * for each preset. Not pixel-perfect, but close enough for UX comparison.
 */
function SubtitleTextByStyle({
  style,
  text,
}: {
  style: SubtitleStyle;
  text: string;
}) {
  if (style === "none") {
    return (
      <p className="text-[10px] italic text-zinc-500">
        Altyazı eklenmez
      </p>
    );
  }

  if (style === "tiktok") {
    return (
      <p
        className="text-[13px] font-extrabold leading-tight text-white"
        style={{
          textShadow:
            "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 4px rgba(0,0,0,0.9)",
          WebkitTextStroke: "0.5px #000",
        }}
      >
        {text}
      </p>
    );
  }

  if (style === "bold") {
    return (
      <p
        className="text-[15px] font-black uppercase leading-none tracking-tight"
        style={{
          color: "#facc15", // amber-400 (TikTok yellow vibe)
          textShadow:
            "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 2px 6px rgba(0,0,0,0.95)",
          WebkitTextStroke: "1px #000",
        }}
      >
        {text}
      </p>
    );
  }

  // minimal
  return (
    <p
      className="text-[12px] font-medium leading-snug text-white/95"
      style={{
        textShadow: "0 1px 3px rgba(0,0,0,0.8)",
      }}
    >
      {text}
    </p>
  );
}
