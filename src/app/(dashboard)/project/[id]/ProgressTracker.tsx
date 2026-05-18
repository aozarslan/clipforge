"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Step definitions — matches ProjectStatus enum order
// ---------------------------------------------------------------------------

const STEPS = [
  { label: "Yüklendi", status: "UPLOADING", desc: "Video R2'ye aktarıldı" },
  { label: "Kuyruğa Alındı", status: "QUEUED", desc: "Sıradaki uygun worker bekleniyor" },
  { label: "Transkripsiyon", status: "TRANSCRIBING", desc: "Ses metne çevriliyor — Whisper" },
  { label: "Analiz", status: "ANALYZING", desc: "En viral anlar seçiliyor — GPT-4o" },
  { label: "Klip Kesim", status: "CLIPPING", desc: "9:16 dikey kırpma + thumbnail" },
  { label: "İçerik Üretimi", status: "GENERATING", desc: "Caption, hook ve hashtag yazılıyor" },
  { label: "Tamamlandı", status: "COMPLETED", desc: "Tüm klipler hazır" },
] as const;

function getActiveIndex(status: string): number {
  if (status === "FAILED") return -2; // sentinel — render error state
  const idx = STEPS.findIndex((s) => s.status === status);
  return idx === -1 ? 0 : idx;
}

/**
 * Rough ETA: assumes ~5 min total for a typical 20-min source.
 * Linear approximation over progress %.
 *
 * If `durationSec` is provided we use a slightly better model:
 *   total ≈ duration * 0.25 + 60 (overhead)
 */
function formatEta(progress: number, durationSec?: number | null): string | null {
  if (progress >= 100 || progress < 1) return null;
  const totalSec = durationSec && durationSec > 0
    ? Math.max(120, durationSec * 0.25 + 60)
    : 300; // default 5 min
  const remaining = Math.max(15, Math.round(((100 - progress) / 100) * totalSec));
  if (remaining < 60) return `~${remaining} sn kaldı`;
  return `~${Math.ceil(remaining / 60)} dk kaldı`;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  status: string;
  progress: number;
  /** Source video duration in seconds (optional — improves ETA accuracy). */
  durationSec?: number | null;
  /** Error message when status === "FAILED". */
  errorMessage?: string | null;
}

export default function ProgressTracker({ status, progress, durationSec, errorMessage }: Props) {
  const activeIdx = getActiveIndex(status);
  const failed = activeIdx === -2;
  const eta = failed ? null : formatEta(progress, durationSec);

  return (
    <div
      className={cn(
        "rounded-2xl border bg-zinc-900/80 p-6 transition-colors",
        failed ? "border-red-500/40" : "border-zinc-800"
      )}
    >
      {/* Header */}
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-zinc-500">
          İşlem Durumu
        </h2>
        <span
          className={cn(
            "text-sm font-bold tabular-nums",
            failed ? "text-red-400" : "text-violet-400"
          )}
        >
          {failed ? "HATA" : `${progress}%`}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
        <motion.div
          className={cn("h-full rounded-full", failed ? "bg-red-500" : "bg-violet-500")}
          animate={{ width: `${failed ? 100 : progress}%` }}
          transition={{ ease: "easeOut", duration: 0.5 }}
        />
      </div>

      {/* ETA / status hint */}
      <div className="mb-6 flex h-5 items-center justify-between text-[11px]">
        {failed ? (
          <span className="text-red-400">İşlem başarısız oldu</span>
        ) : eta ? (
          <span className="text-zinc-500">{eta}</span>
        ) : (
          <span className="text-zinc-600">&nbsp;</span>
        )}
      </div>

      {/* Failed banner */}
      {failed && errorMessage && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3">
          <p className="text-xs leading-relaxed text-red-300/90">
            {errorMessage.slice(0, 280)}
          </p>
        </div>
      )}

      {/* Stepper */}
      <ol className="space-y-0">
        {STEPS.map((step, i) => {
          // When failed, freeze whatever was last in-progress as "active" and mark rest as pending.
          const done = !failed && i < activeIdx;
          const active = !failed && i === activeIdx;
          const pending = failed ? i >= 0 : i > activeIdx;
          const isLast = i === STEPS.length - 1;

          return (
            <motion.li
              key={step.status}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.04 }}
              className="flex gap-3"
            >
              {/* Icon + connector */}
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ring-2 transition-colors",
                    done && "bg-violet-600 ring-violet-600 text-white",
                    active && "bg-zinc-900 ring-violet-500 text-violet-400",
                    pending && "bg-zinc-800 ring-zinc-700 text-zinc-600"
                  )}
                >
                  {done ? <CheckIcon /> : active ? <SpinnerIcon /> : i + 1}
                </div>
                {!isLast && (
                  <div
                    className={cn(
                      "mt-1 w-px",
                      done ? "bg-violet-600/50" : "bg-zinc-800"
                    )}
                    style={{ minHeight: 22 }}
                  />
                )}
              </div>

              {/* Label + description */}
              <div className={cn("pb-5 pt-0.5", isLast && "pb-0")}>
                <p
                  className={cn(
                    "text-sm font-medium leading-none transition-colors",
                    done && "text-zinc-400",
                    active && "text-white",
                    pending && "text-zinc-600"
                  )}
                >
                  {step.label}
                </p>
                {active ? (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-1.5 flex items-center gap-1.5 text-xs text-violet-400"
                  >
                    <PulseDot />
                    {step.desc}
                  </motion.p>
                ) : (
                  done && (
                    <p className="mt-1 text-[11px] text-zinc-600">{step.desc}</p>
                  )
                )}
              </div>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CheckIcon() {
  return (
    <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function PulseDot() {
  return (
    <span className="relative inline-flex h-1.5 w-1.5 shrink-0">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
      <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
    </span>
  );
}
