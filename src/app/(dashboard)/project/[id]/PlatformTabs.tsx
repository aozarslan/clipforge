"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import HookLab from "./HookLab";
import type { ClipCaption, ClipPlatform, HookItem } from "./types";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const TABS: { id: ClipPlatform; label: string }[] = [
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Reels" },
  { id: "youtube_shorts", label: "Shorts" },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  clipId?: string;
  caption: ClipCaption | null;
  hooks: HookItem[];
  hashtags: string[];
  /** Called when the primary hook is changed (parent updates ClipData) */
  onHooksReorder?: (next: HookItem[]) => void;
}

export default function PlatformTabs({ clipId, caption, hooks, hashtags, onHooksReorder }: Props) {
  const [platform, setPlatform] = useState<ClipPlatform>("tiktok");
  const [copied, setCopied] = useState(false);
  const [hookIdx, setHookIdx] = useState(0);

  // Reset hook index when hooks array changes (e.g. parent reordered)
  useEffect(() => {
    setHookIdx(0);
  }, [hooks]);

  const currentCaption =
    caption?.[platform] ?? caption?.text ?? "";
  const activeHook = hooks[hookIdx] ?? null;
  const hasVariants = hooks.length > 1;

  // Mutation: set the active hook as primary (reorder hooks array so it's [0])
  const setPrimaryMutation = useMutation({
    mutationFn: async () => {
      if (!clipId || hookIdx === 0) return null;
      const reordered = [hooks[hookIdx], ...hooks.filter((_, i) => i !== hookIdx)];
      const res = await fetch(`/api/clips/${clipId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hook: { hooks: reordered, text: reordered[0]?.text } }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Hook kaydedilemedi");
      return reordered;
    },
    onSuccess: (reordered) => {
      if (reordered && onHooksReorder) {
        onHooksReorder(reordered);
        setHookIdx(0);
      }
    },
  });

  async function handleCopyAll() {
    const parts = [
      currentCaption,
      activeHook?.text ? `\n\n${activeHook.text}` : "",
      hashtags.length > 0 ? `\n\n${hashtags.map((t) => `#${t}`).join(" ")}` : "",
    ]
      .join("")
      .trim();

    await navigator.clipboard.writeText(parts);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-3">
      {/* Platform tab row */}
      <div className="flex gap-1 rounded-lg bg-zinc-800/60 p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setPlatform(tab.id)}
            className={cn(
              "flex-1 rounded-md py-1.5 text-xs font-medium transition",
              platform === tab.id
                ? "bg-zinc-700 text-white shadow"
                : "text-zinc-500 hover:text-zinc-300"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Caption */}
      <div className="rounded-xl bg-zinc-800/50 p-3">
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
          Caption
        </p>
        <p className="text-sm leading-relaxed text-zinc-200">
          {currentCaption || <span className="text-zinc-600">—</span>}
        </p>
      </div>

      {/* Hook (with A/B/C variant picker if multiple) */}
      {activeHook && (
        <div className="rounded-xl bg-zinc-800/50 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Hook
              </p>
              {hasVariants && (
                <div className="flex gap-0.5 rounded-md bg-zinc-900/80 p-0.5">
                  {hooks.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setHookIdx(i)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[10px] font-bold transition",
                        i === hookIdx
                          ? "bg-violet-600 text-white"
                          : "text-zinc-500 hover:text-zinc-300"
                      )}
                      title={`Hook ${String.fromCharCode(65 + i)}`}
                    >
                      {String.fromCharCode(65 + i)}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <span
              className={cn(
                "text-xs font-bold tabular-nums",
                activeHook.strength >= 80
                  ? "text-emerald-400"
                  : activeHook.strength >= 60
                  ? "text-amber-400"
                  : "text-zinc-500"
              )}
            >
              {activeHook.strength || ""}
            </span>
          </div>
          <p className="text-sm leading-snug text-zinc-200">{activeHook.text}</p>
          {activeHook.style && (
            <p className="mt-0.5 text-[11px] text-zinc-600">{activeHook.style}</p>
          )}

          {/* Set primary action — only visible when viewing non-primary variant */}
          {hasVariants && hookIdx !== 0 && clipId && (
            <button
              type="button"
              onClick={() => setPrimaryMutation.mutate()}
              disabled={setPrimaryMutation.isPending}
              className="mt-2 inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/10 px-2 py-1 text-[10px] font-semibold text-violet-300 transition hover:bg-violet-500/20 disabled:opacity-50"
            >
              {setPrimaryMutation.isPending ? "Kaydediliyor…" : "Bunu birincil yap ⭐"}
            </button>
          )}
        </div>
      )}

      {/* Hook A/B Lab — AI generates 5 alternative hooks with different viral patterns */}
      {clipId && (
        <HookLab
          clipId={clipId}
          currentHook={activeHook?.text ?? ""}
          onHookPicked={(_newPrimary, allHooks) => {
            if (onHooksReorder) onHooksReorder(allHooks);
          }}
        />
      )}

      {/* Hashtags */}
      {hashtags.length > 0 && (
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Hashtags
          </p>
          <div className="flex flex-wrap gap-1.5">
            {hashtags.slice(0, 14).map((tag) => (
              <span
                key={tag}
                className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-400"
              >
                #{tag}
              </span>
            ))}
            {hashtags.length > 14 && (
              <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-600">
                +{hashtags.length - 14}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Copy all button */}
      <button
        onClick={handleCopyAll}
        disabled={!currentCaption && !activeHook && hashtags.length === 0}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700 py-2 text-xs font-medium text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {copied ? (
          <>
            <CheckSmallIcon />
            Kopyalandı!
          </>
        ) : (
          <>
            <CopyIcon />
            Tümünü Kopyala
          </>
        )}
      </button>
    </div>
  );
}

function CopyIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  );
}

function CheckSmallIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
    </svg>
  );
}
