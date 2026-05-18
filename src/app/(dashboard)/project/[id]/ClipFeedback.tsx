"use client";

/**
 * Inline feedback widget for a clip — closes the reinforcement loop.
 *
 * Two-step flow:
 *   1. User taps 👍 or 👎 — instant feedback (rating saved)
 *   2. (on 👎) Reason chips appear so AI can learn WHY the clip is weak
 *
 * Idempotent: re-tapping resets/changes the rating. Pre-loads current state
 * from GET /api/clips/[id]/feedback on mount.
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

interface Props {
  clipId: string;
}

type Rating = -1 | 0 | 1;

const NEGATIVE_REASONS = [
  { id: "weak_hook", label: "Hook zayıf" },
  { id: "off_topic", label: "Konudan uzak" },
  { id: "bad_crop", label: "Crop kötü" },
  { id: "wrong_lang", label: "Dil yanlış" },
  { id: "bad_caption", label: "Caption ucuz" },
  { id: "bad_hashtags", label: "Hashtag uyumsuz" },
];

const POSITIVE_REASONS = [
  { id: "great_hook", label: "Hook çok güçlü" },
  { id: "perfect_cut", label: "Mükemmel kesim" },
  { id: "viral_potential", label: "Viral potansiyeli yüksek" },
];

export default function ClipFeedback({ clipId }: Props) {
  const toast = useToast();
  const [rating, setRating] = useState<Rating>(0);
  const [expanded, setExpanded] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  // Pre-load current rating
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/clips/${clipId}/feedback`)
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setRating((res.data.rating as Rating) ?? 0);
          setReason(res.data.reason ?? null);
        }
      })
      .catch(() => {
        // silent — feedback is non-critical
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [clipId]);

  const submitMutation = useMutation({
    mutationFn: async (payload: { rating: Rating; reason?: string }) => {
      const res = await fetch(`/api/clips/${clipId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, target: "clip" }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Geri bildirim gönderilemedi");
      return data.data as { rating: Rating; thanks: string };
    },
    onSuccess: (data) => {
      if (data.thanks) toast.success(data.thanks);
    },
    onError: () => {
      toast.error("Geri bildirim gönderilemedi");
    },
  });

  function vote(next: Rating) {
    if (rating === next) {
      // Already voted this way → undo (set to 0)
      setRating(0);
      setExpanded(false);
      setReason(null);
      submitMutation.mutate({ rating: 0 });
      return;
    }
    setRating(next);
    if (next === -1 || next === 1) {
      setExpanded(true);
    } else {
      setExpanded(false);
    }
    submitMutation.mutate({ rating: next });
  }

  function pickReason(rId: string) {
    if (reason === rId) {
      setReason(null);
      submitMutation.mutate({ rating });
      return;
    }
    setReason(rId);
    submitMutation.mutate({ rating, reason: rId });
  }

  const reasonOptions = rating === -1 ? NEGATIVE_REASONS : POSITIVE_REASONS;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
          AI öğrensin diye geri bildirim
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => vote(1)}
            disabled={!loaded || submitMutation.isPending}
            aria-label="Beğendim"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50",
              rating === 1
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300 shadow-md shadow-emerald-500/20"
                : "border-zinc-800 bg-zinc-900 text-zinc-500 hover:border-emerald-500/40 hover:text-emerald-400"
            )}
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M2 9.5h4v12H2zM22.5 12.5a2 2 0 00-2-2H14l1-4.5c0-1-.6-2-1.7-2.3-.6-.2-1.2 0-1.6.4L7 9v12h11.3c.9 0 1.7-.6 1.9-1.5l1.2-5.5c0-.2.1-.3.1-.5v-1z" />
            </svg>
          </button>
          <button
            type="button"
            onClick={() => vote(-1)}
            disabled={!loaded || submitMutation.isPending}
            aria-label="Beğenmedim"
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg border transition disabled:cursor-not-allowed disabled:opacity-50",
              rating === -1
                ? "border-red-500/50 bg-red-500/15 text-red-300 shadow-md shadow-red-500/20"
                : "border-zinc-800 bg-zinc-900 text-zinc-500 hover:border-red-500/40 hover:text-red-400"
            )}
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
              <path d="M22 14.5h-4v-12h4zM1.5 11.5a2 2 0 002 2H10l-1 4.5c0 1 .6 2 1.7 2.3.6.2 1.2 0 1.6-.4l5.7-5v-12H6.7c-.9 0-1.7.6-1.9 1.5L3.5 10c-.1.2-.1.3-.1.5v1z" />
            </svg>
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && rating !== 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pt-3">
              <p className="mb-2 text-[10px] font-medium text-zinc-500">
                {rating === -1 ? "Neyi beğenmedin?" : "Neyi sevdin?"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {reasonOptions.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => pickReason(r.id)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                      reason === r.id
                        ? rating === -1
                          ? "border-red-500/50 bg-red-500/15 text-red-200"
                          : "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
