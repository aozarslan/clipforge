"use client";

/**
 * Hook A/B Lab — clip için 5 farklı hook varyantı üretip kullanıcıya gösterir.
 *
 * Akış:
 *   1. Kullanıcı "5 alternatif üret" butonuna basar
 *   2. POST /api/clips/[id]/hook-variants çağrılır
 *   3. AI'ın ürettiği 5 hook → viral skora göre sıralanmış grid
 *   4. Her variant: viral pattern badge + AI score + reasoning
 *   5. "Bu hook'u kullan" → PATCH /api/clips/[id] (hook + hooks array reorder)
 *   6. Pick olayı telemetry'ye yazılır → prompt versioning learning loop
 */

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";
import { trackClient } from "@/lib/track-client";
import type { HookItem } from "./types";

interface Props {
  clipId: string;
  currentHook: string;
  /** Called after a successful pick — parent updates ClipData */
  onHookPicked: (newPrimary: HookItem, allHooks: HookItem[]) => void;
}

type HookPattern =
  | "curiosity_gap"
  | "loss_aversion"
  | "pattern_interrupt"
  | "iddia_test"
  | "personal_revelation";

interface Variant {
  text: string;
  pattern: HookPattern;
  viralScore: number;
  reasoning: string;
}

interface GenerateResponse {
  variants: Variant[];
  currentHook: string;
  promptVersion: string;
}

const PATTERN_META: Record<HookPattern, { label: string; icon: string; color: string }> = {
  curiosity_gap: { label: "Merak boşluğu", icon: "🔍", color: "text-violet-300" },
  loss_aversion: { label: "Kayıp korkusu", icon: "⏳", color: "text-amber-300" },
  pattern_interrupt: { label: "Pattern kırıcı", icon: "⚡", color: "text-pink-300" },
  iddia_test: { label: "İddialı", icon: "🎯", color: "text-red-300" },
  personal_revelation: { label: "Kişisel itiraf", icon: "💬", color: "text-emerald-300" },
};

export default function HookLab({ clipId, currentHook, onHookPicked }: Props) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<number | null>(null);

  const generateMutation = useMutation({
    mutationFn: async (): Promise<GenerateResponse> => {
      const res = await fetch(`/api/clips/${clipId}/hook-variants`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Variant üretilemedi");
      return data.data as GenerateResponse;
    },
    onSuccess: (data) => {
      toast.success("5 hook varyantı hazır", {
        description: `Prompt v${data.promptVersion} kullanıldı`,
      });
    },
    onError: (err) => {
      toast.error("Variant üretilemedi", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const pickMutation = useMutation({
    mutationFn: async (variant: Variant & { index: number }) => {
      // Construct full hooks array: picked variant goes to position 0
      const newHook: HookItem = {
        text: variant.text,
        style: variant.pattern,
        strength: variant.viralScore,
      };
      const remainingVariants = (generateMutation.data?.variants ?? [])
        .filter((_, i) => i !== variant.index)
        .map<HookItem>((v) => ({
          text: v.text,
          style: v.pattern,
          strength: v.viralScore,
        }));
      const allHooks = [newHook, ...remainingVariants];

      const res = await fetch(`/api/clips/${clipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          hook: {
            text: variant.text,
            hooks: allHooks,
            style: variant.pattern,
            strength: variant.viralScore,
          },
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Hook güncellenemedi");
      return { newHook, allHooks, variant };
    },
    onMutate: (variant) => {
      setPicking(variant.index);
    },
    onSuccess: ({ newHook, allHooks, variant }) => {
      toast.success("Hook güncellendi", {
        description: `${PATTERN_META[variant.pattern].icon} ${PATTERN_META[variant.pattern].label}`,
      });
      // Client telemetry — Memetic Engine signal
      trackClient({
        event: "hook_variant_picked",
        clipId,
        metadata: {
          pattern: variant.pattern,
          viralScore: variant.viralScore,
          position: variant.index,
          promptVersion: generateMutation.data?.promptVersion,
        },
      });
      onHookPicked(newHook, allHooks);
      setOpen(false);
    },
    onError: (err) => {
      toast.error("Güncellenemedi", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
    onSettled: () => {
      setPicking(null);
    },
  });

  const variants = generateMutation.data?.variants ?? [];

  return (
    <>
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          if (!generateMutation.data) generateMutation.mutate();
        }}
        className="group flex w-full items-center gap-2 rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.08] to-pink-500/[0.04] px-3 py-2 text-left transition hover:border-violet-500/50 hover:from-violet-500/15 hover:to-pink-500/8"
      >
        <span className="text-base">🔬</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs font-semibold text-white">Hook A/B Lab</span>
          <span className="text-[10px] text-zinc-400">
            5 farklı viral pattern ile alternatif üret
          </span>
        </span>
        <svg
          className="h-3.5 w-3.5 text-zinc-500 transition group-hover:translate-x-0.5 group-hover:text-zinc-200"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {/* Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 40, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 30, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-violet-500/10 sm:rounded-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-pink-500 text-base">
                    🔬
                  </span>
                  <div>
                    <h2 className="text-sm font-bold text-white">Hook A/B Lab</h2>
                    <p className="text-[11px] text-zinc-500">
                      5 viral pattern ile alternatif üretim
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-900 hover:text-white"
                  aria-label="Kapat"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Current hook */}
              <div className="border-b border-zinc-800/60 bg-zinc-900/40 px-5 py-3">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                  Mevcut hook
                </p>
                <p className="mt-1 text-sm leading-snug text-zinc-200">
                  {currentHook || <em className="text-zinc-600">Hook yok</em>}
                </p>
              </div>

              {/* Body */}
              <div className="max-h-[60vh] overflow-y-auto p-4">
                {generateMutation.isPending ? (
                  <div className="space-y-2">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-20 animate-pulse rounded-xl bg-zinc-900/60"
                      />
                    ))}
                    <p className="text-center text-xs text-zinc-500">
                      AI 5 farklı viral pattern denenecek…
                    </p>
                  </div>
                ) : generateMutation.isError ? (
                  <div className="rounded-xl border border-red-500/40 bg-red-500/[0.06] p-4 text-center">
                    <p className="text-sm text-red-300">
                      {generateMutation.error instanceof Error
                        ? generateMutation.error.message
                        : "Hata oluştu"}
                    </p>
                    <button
                      type="button"
                      onClick={() => generateMutation.mutate()}
                      className="mt-3 rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white"
                    >
                      Tekrar dene
                    </button>
                  </div>
                ) : variants.length === 0 ? (
                  <p className="py-12 text-center text-sm text-zinc-500">Veri yok</p>
                ) : (
                  <div className="space-y-2.5">
                    {variants.map((variant, i) => (
                      <VariantRow
                        key={i}
                        variant={variant}
                        index={i}
                        picking={picking === i}
                        disabled={pickMutation.isPending}
                        onPick={() =>
                          pickMutation.mutate({ ...variant, index: i })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900/40 px-5 py-3">
                <p className="text-[10px] text-zinc-600">
                  Pick'ler AI'ı geliştirir → reinforcement loop
                </p>
                <button
                  type="button"
                  onClick={() => generateMutation.mutate()}
                  disabled={generateMutation.isPending}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white disabled:opacity-50"
                >
                  🔄 Yeniden üret
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ---------------------------------------------------------------------------
// Variant row
// ---------------------------------------------------------------------------

function VariantRow({
  variant,
  index,
  picking,
  disabled,
  onPick,
}: {
  variant: Variant;
  index: number;
  picking: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const meta = PATTERN_META[variant.pattern];
  const scoreColor =
    variant.viralScore >= 80
      ? "from-emerald-500 to-emerald-600"
      : variant.viralScore >= 60
      ? "from-amber-500 to-orange-500"
      : "from-zinc-600 to-zinc-700";

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="flex gap-3 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3 transition hover:border-zinc-700"
    >
      {/* Score badge */}
      <div className="flex shrink-0 flex-col items-center gap-1">
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-extrabold text-white shadow-lg",
            scoreColor
          )}
        >
          {variant.viralScore}
        </div>
        <span className={cn("text-[9px] font-bold uppercase tracking-wider", meta.color)}>
          {meta.icon}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold leading-snug text-white">{variant.text}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
          <span className={cn("font-semibold", meta.color)}>{meta.label}</span>
          {variant.reasoning && (
            <span className="text-zinc-500">· {variant.reasoning}</span>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onPick}
        disabled={disabled}
        className={cn(
          "shrink-0 self-center rounded-lg px-3 py-1.5 text-[11px] font-semibold transition",
          picking
            ? "bg-violet-600 text-white"
            : "bg-violet-600 text-white hover:bg-violet-500 disabled:opacity-50"
        )}
      >
        {picking ? "Kaydediliyor…" : "Bunu kullan"}
      </button>
    </motion.div>
  );
}
