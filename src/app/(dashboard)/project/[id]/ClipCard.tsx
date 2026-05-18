"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { cn, formatDuration } from "@/lib/utils";
import PlatformTabs from "./PlatformTabs";
import ContentEditor from "./ContentEditor";
import ShareMenu from "./ShareMenu";
import InsightsPanel from "./InsightsPanel";
import AIChat from "./AIChat";
import ClipFeedback from "./ClipFeedback";
import type { ClipData, HookItem } from "./types";
import { viralScoreStyle } from "./types";

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  clip: ClipData;
  index: number;
  onUpdate: (clipId: string, changes: Partial<ClipData>) => void;
}

type VideoPhase = "thumb" | "loading" | "ready";

export default function ClipCard({ clip: initialClip, index, onUpdate }: Props) {
  const [clip, setClip] = useState(initialClip);
  const [editing, setEditing] = useState(false);
  const [videoPhase, setVideoPhase] = useState<VideoPhase>("thumb");
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [regenQueued, setRegenQueued] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Derived
  const hooks: HookItem[] = Array.isArray(clip.hook?.hooks)
    ? (clip.hook!.hooks as HookItem[])
    : clip.hook?.text
    ? [{ text: clip.hook.text as string, style: "", strength: 0 }]
    : [];

  // ---------------------------------------------------------------------------
  // Video player
  // ---------------------------------------------------------------------------

  async function handlePlay() {
    if (videoPhase !== "thumb" || !clip.fileKey) return;
    setVideoPhase("loading");
    try {
      const res = await fetch(`/api/clips/${clip.id}/url`);
      const data = await res.json();
      if (!data.url) throw new Error("No URL");
      setVideoUrl(data.url);
      setVideoPhase("ready");
    } catch {
      setVideoPhase("thumb");
    }
  }

  // ---------------------------------------------------------------------------
  // Download
  // ---------------------------------------------------------------------------

  const downloadMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/clips/${clip.id}/download`);
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Download failed");
      return data.data as { downloadUrl: string; fileName: string };
    },
    onSuccess: ({ downloadUrl, fileName }) => {
      // Trigger a real file download (not a new tab). We use a hidden <a>
      // with the `download` attribute so the browser saves the MP4 to disk
      // instead of navigating Safari to the presigned R2 URL.
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = fileName || `${clip.title ?? "clip"}.mp4`;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    },
  });

  // ---------------------------------------------------------------------------
  // Regenerate
  // ---------------------------------------------------------------------------

  const regenerateMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/clips/${clip.id}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "all" }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Regeneration failed");
      return data;
    },
    onSuccess: () => setRegenQueued(true),
  });

  // ---------------------------------------------------------------------------
  // Auto-emoji — sprinkles 2-5 context-aware emojis into the caption
  // ---------------------------------------------------------------------------

  const emojiMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/clips/${clip.id}/auto-emoji`, { method: "POST" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Emoji eklenemedi");
      return data.data as { caption: string; added: number; skipped: boolean };
    },
    onSuccess: ({ caption }) => {
      const updated = { ...clip, caption: { text: caption } };
      setClip(updated);
      onUpdate(clip.id, { caption: { text: caption } });
    },
  });

  // ---------------------------------------------------------------------------
  // Trend hashtag suggestions — adds curated TR trending tags to this clip
  // ---------------------------------------------------------------------------

  const trendMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/clips/${clip.id}/trend-hashtags`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ take: 6 }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Trend ekleme başarısız");
      return data.data as { hashtags: string[]; added: string[]; category: string };
    },
    onSuccess: ({ hashtags }) => {
      const updated = { ...clip, hashtags };
      setClip(updated);
      onUpdate(clip.id, { hashtags });
    },
  });

  // ---------------------------------------------------------------------------
  // Inline save
  // ---------------------------------------------------------------------------

  function handleSave(changes: Partial<ClipData>) {
    const updated = { ...clip, ...changes };
    setClip(updated);
    onUpdate(clip.id, changes);
    setEditing(false);
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const score = clip.viralScore;
  const scoreClass = viralScoreStyle(score);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.3 }}
      className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/80"
    >
      {/* ── Video area ───────────────────────────────────────── */}
      <div className="relative bg-zinc-900" style={{ aspectRatio: "9/16", maxHeight: "60vw" }}>
        {/* FAILED state — explicit error overlay with retry button */}
        {clip.status === "FAILED" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-zinc-950 px-4 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 ring-1 ring-red-500/30">
              <svg className="h-6 w-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-red-300">Render başarısız</p>
              <p className="mt-0.5 text-xs text-zinc-500">
                Bu klip oluşturulurken bir hata oluştu
              </p>
            </div>
            <button
              onClick={() => regenerateMutation.mutate()}
              disabled={regenQueued || regenerateMutation.isPending}
              className="mt-1 rounded-md bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-300 ring-1 ring-red-500/30 transition hover:bg-red-500/30 disabled:opacity-50"
            >
              {regenerateMutation.isPending ? "Kuyruğa alınıyor…" : regenQueued ? "Tekrar deneniyor…" : "Yeniden üret"}
            </button>
          </div>
        ) : clip.status === "PENDING" || clip.status === "PROCESSING" ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-zinc-900 text-center">
            <SpinnerIcon className="h-8 w-8 text-violet-400" />
            <p className="text-xs text-zinc-500">Klip hazırlanıyor…</p>
          </div>
        ) : videoPhase === "ready" && videoUrl ? (
          <video
            ref={videoRef}
            src={videoUrl}
            poster={clip.thumbnailUrl ?? undefined}
            controls
            autoPlay
            playsInline
            className="h-full w-full object-contain"
          />
        ) : (
          <button
            onClick={handlePlay}
            disabled={videoPhase === "loading" || !clip.fileKey}
            className="group relative h-full w-full"
          >
            {clip.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clip.thumbnailUrl}
                alt={clip.title ?? "Klip"}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-zinc-800 text-4xl text-zinc-600">
                🎬
              </div>
            )}

            {/* Play overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
              {videoPhase === "loading" ? (
                <SpinnerIcon className="h-10 w-10 text-white" />
              ) : clip.fileKey ? (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/20 backdrop-blur-sm ring-1 ring-white/30">
                  <svg
                    className="h-6 w-6 translate-x-0.5 text-white"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </div>
              ) : null}
            </div>
          </button>
        )}

        {/* Viral score badge — top right */}
        <div className="absolute right-2 top-2">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-bold ring-1",
              scoreClass
            )}
          >
            {score ?? "—"}
          </span>
        </div>

        {/* Duration badge — bottom right */}
        <div className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] tabular-nums text-white backdrop-blur-sm">
          {formatDuration(clip.duration)}
        </div>

        {/* Regen badge */}
        {regenQueued && (
          <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full bg-violet-600/90 px-2.5 py-1 text-[10px] font-medium text-white backdrop-blur-sm">
            <SpinnerIcon className="h-3 w-3" />
            Yeniden üretiliyor…
          </div>
        )}
      </div>

      {/* ── Content area ─────────────────────────────────────── */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        {/* Title */}
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-white">
          {clip.title ?? "İsimsiz Klip"}
        </p>

        {/* Platform ready chips */}
        <div className="flex gap-1.5">
          {clip.tiktokReady && <PlatformChip label="TikTok" />}
          {clip.reelsReady && <PlatformChip label="Reels" />}
          {clip.shortsReady && <PlatformChip label="Shorts" />}
        </div>

        {/* Content: editor or platform tabs */}
        <AnimatePresence mode="wait">
          {editing ? (
            <motion.div
              key="editor"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <ContentEditor
                clip={clip}
                onSave={handleSave}
                onCancel={() => setEditing(false)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="tabs"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
            >
              <PlatformTabs
                clipId={clip.id}
                caption={clip.caption}
                hooks={hooks}
                hashtags={clip.hashtags}
                onHooksReorder={(next) => {
                  const updatedHook = { ...(clip.hook ?? {}), hooks: next, text: next[0]?.text };
                  setClip({ ...clip, hook: updatedHook });
                  onUpdate(clip.id, { hook: updatedHook });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* AI chat editor — natural-language clip mutations */}
        {!editing && clip.status === "READY" && (
          <AIChat
            clipId={clip.id}
            onClipUpdate={(changes) => {
              const updated = { ...clip, ...changes };
              setClip(updated);
              onUpdate(clip.id, changes);
            }}
          />
        )}

        {/* AI viral analysis (only when not editing — keeps editor focused) */}
        {!editing && clip.status === "READY" && (
          <InsightsPanel clipId={clip.id} />
        )}

        {/* Reinforcement feedback — feeds Memetic Engine */}
        {!editing && clip.status === "READY" && (
          <ClipFeedback clipId={clip.id} />
        )}

        {/* ── Action bar ───────────────────────────────────── */}
        {!editing && (
          <div className="mt-auto flex items-center gap-2 border-t border-zinc-800 pt-3">
            {/* Download */}
            <ActionButton
              onClick={() => downloadMutation.mutate()}
              loading={downloadMutation.isPending}
              title="İndir"
            >
              <DownloadIcon />
            </ActionButton>

            {/* Edit */}
            <ActionButton onClick={() => setEditing(true)} title="Düzenle">
              <EditIcon />
            </ActionButton>

            {/* Regenerate */}
            <ActionButton
              onClick={() => regenerateMutation.mutate()}
              loading={regenerateMutation.isPending}
              disabled={regenQueued || regenerateMutation.isPending}
              title="Yeniden Üret"
              className={regenQueued ? "border-violet-500/40 text-violet-400" : ""}
            >
              <RegenIcon />
            </ActionButton>

            {/* Share menu — popover with link / poster / X / WhatsApp */}
            <ShareMenu
              clipId={clip.id}
              shareText={hooks[0]?.text || clip.title || undefined}
            />

            {/* Trend hashtag — adds 6 curated Turkish trending tags */}
            <ActionButton
              onClick={() => trendMutation.mutate()}
              loading={trendMutation.isPending}
              disabled={clip.hashtags.length >= 30}
              title={
                clip.hashtags.length >= 30
                  ? "Hashtag limiti dolu"
                  : trendMutation.isSuccess
                  ? "Trend hashtag eklendi"
                  : "Trend hashtag öner"
              }
              className={
                trendMutation.isSuccess
                  ? "border-violet-500/40 text-violet-400"
                  : ""
              }
            >
              <TrendIcon />
            </ActionButton>

            {/* Auto-emoji — sprinkles context-aware emojis into the caption */}
            <ActionButton
              onClick={() => emojiMutation.mutate()}
              loading={emojiMutation.isPending}
              title={
                emojiMutation.isSuccess
                  ? "Emoji eklendi"
                  : "Caption'a emoji ekle"
              }
              className={
                emojiMutation.isSuccess
                  ? "border-pink-500/40 text-pink-400"
                  : ""
              }
            >
              <EmojiIcon />
            </ActionButton>

            {/* Inline error feedback */}
            {downloadMutation.isError && (
              <span className="ml-auto text-[11px] text-red-400">İndirme başarısız</span>
            )}
            {regenerateMutation.isError && (
              <span className="ml-auto text-[11px] text-red-400">
                {regenerateMutation.error instanceof Error
                  ? regenerateMutation.error.message
                  : "Hata"}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function PlatformChip({ label }: { label: string }) {
  return (
    <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
      {label}
    </span>
  );
}

function ActionButton({
  onClick,
  loading,
  disabled,
  title,
  children,
  className,
}: {
  onClick: () => void;
  loading?: boolean;
  disabled?: boolean;
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading || disabled}
      title={title}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-700 text-zinc-400 transition",
        "hover:border-zinc-600 hover:text-zinc-200",
        "disabled:cursor-not-allowed disabled:opacity-40",
        className
      )}
    >
      {loading ? <SpinnerIcon className="h-3.5 w-3.5" /> : children}
    </button>
  );
}

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={cn("h-3.5 w-3.5 animate-spin", className)} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  );
}

function RegenIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
    </svg>
  );
}

function TrendIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
    </svg>
  );
}

function EmojiIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
}
