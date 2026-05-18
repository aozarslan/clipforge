"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, AnimatePresence } from "framer-motion";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { cn, formatDuration } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Dynamic imports
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ReactPlayer = dynamic<any>(() => import("react-player"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-zinc-800" />,
});

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ClipDetail {
  id: string;
  title: string | null;
  duration: number;
  viralScore: number | null;
  startTime: number;
  endTime: number;
  fileKey: string | null;
  thumbnailUrl: string | null;
  caption: {
    tiktok?: string;
    instagram?: string;
    youtube_shorts?: string;
  } | null;
  hook: {
    hooks?: Array<{ text: string; style: string; strength: number }>;
    excerpt?: string;
    viral_reason?: string;
    content_type?: string;
  } | null;
  hashtags: string[];
  tiktokReady: boolean;
  reelsReady: boolean;
  shortsReady: boolean;
}

interface Props {
  clip: ClipDetail | null;
  onClose: () => void;
  onUpdated?: (updatedClip: Partial<ClipDetail>) => void;
}

type MainTab = "captions" | "hooks" | "hashtags";
type Platform = "tiktok" | "instagram" | "youtube_shorts";

const PLATFORM_LABELS: Record<Platform, string> = {
  tiktok: "TikTok",
  instagram: "Instagram",
  youtube_shorts: "YouTube Shorts",
};

// ---------------------------------------------------------------------------
// Hashtag reach category helper (index-based heuristic)
// Generation order: niche × 5, medium × 7, broad × 5 (last)
// ---------------------------------------------------------------------------
function hashtagCategory(index: number, total: number): "broad" | "medium" | "niche" {
  const fromEnd = total - 1 - index;
  if (fromEnd < 5) return "broad";
  if (fromEnd < 12) return "medium";
  return "niche";
}

const HASHTAG_COLORS = {
  broad: "bg-blue-500/15 text-blue-400 ring-blue-500/25",
  medium: "bg-green-500/15 text-green-400 ring-green-500/25",
  niche: "bg-orange-500/15 text-orange-400 ring-orange-500/25",
};

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function ClipDetailModal({ clip, onClose, onUpdated }: Props) {
  const [activeTab, setActiveTab] = useState<MainTab>("captions");
  const [activePlatform, setActivePlatform] = useState<Platform>("tiktok");
  const [selectedHookIndex, setSelectedHookIndex] = useState(0);

  // Editable caption state — initialised from props on open
  const [captions, setCaptions] = useState<Record<Platform, string>>({
    tiktok: "",
    instagram: "",
    youtube_shorts: "",
  });

  // Video URL (fetched on open)
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);

  // Regeneration
  const [regenLoading, setRegenLoading] = useState<"captions" | "hashtags" | null>(null);

  // Download
  const [downloadLoading, setDownloadLoading] = useState(false);

  // Initialise state when clip changes
  useEffect(() => {
    if (!clip) return;
    setCaptions({
      tiktok: clip.caption?.tiktok ?? "",
      instagram: clip.caption?.instagram ?? "",
      youtube_shorts: clip.caption?.youtube_shorts ?? "",
    });
    setActiveTab("captions");
    setActivePlatform("tiktok");
    setSelectedHookIndex(0);
    setVideoUrl(null);
  }, [clip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch presigned video URL
  useEffect(() => {
    if (!clip?.fileKey) return;
    setVideoLoading(true);
    fetch(`/api/clips/${clip.id}/url`)
      .then((r) => r.json())
      .then((d) => setVideoUrl(d.url ?? null))
      .catch(() => setVideoUrl(null))
      .finally(() => setVideoLoading(false));
  }, [clip?.id, clip?.fileKey]);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  async function handleRegenCaptions() {
    if (!clip || regenLoading) return;
    setRegenLoading("captions");
    try {
      const res = await fetch(`/api/clips/${clip.id}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "captions" }),
      });
      const data = await res.json();
      if (data.success && data.data?.caption) {
        setCaptions({
          tiktok: data.data.caption.tiktok ?? "",
          instagram: data.data.caption.instagram ?? "",
          youtube_shorts: data.data.caption.youtube_shorts ?? "",
        });
        onUpdated?.({ caption: data.data.caption });
      }
    } finally {
      setRegenLoading(null);
    }
  }

  async function handleRegenHashtags() {
    if (!clip || regenLoading) return;
    setRegenLoading("hashtags");
    try {
      const res = await fetch(`/api/clips/${clip.id}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "hashtags" }),
      });
      const data = await res.json();
      if (data.success && data.data?.hashtags) {
        onUpdated?.({ hashtags: data.data.hashtags });
      }
    } finally {
      setRegenLoading(null);
    }
  }

  async function handleDownload(format: "tiktok" | "reels" | "shorts") {
    if (!clip || downloadLoading) return;
    setDownloadLoading(true);
    try {
      const res = await fetch(`/api/clips/${clip.id}/url`);
      const { url } = await res.json();
      if (!url) return;
      const a = document.createElement("a");
      a.href = url;
      a.download = `clipforge-${format}-${clip.id}.mp4`;
      a.click();
    } finally {
      setDownloadLoading(false);
    }
  }

  async function handleSubtitleDownload() {
    if (!clip) return;
    // TODO: calls /api/clips/:id/subtitle-download when implemented
    alert("Subtitle download coming soon!");
  }

  async function handleDownloadAll() {
    if (!clip) return;
    const res = await fetch(`/api/projects/${clip.id}/export`, { method: "POST" });
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank");
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const hooks = clip?.hook?.hooks ?? [];

  return (
    <Dialog.Root open={!!clip} onOpenChange={(open) => !open && onClose()}>
      <AnimatePresence>
        {clip && (
          <Dialog.Portal forceMount>
            {/* Backdrop */}
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md"
              />
            </Dialog.Overlay>

            {/* Modal panel */}
            <Dialog.Content asChild>
              <motion.div
                initial={{ opacity: 0, y: 24, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 16, scale: 0.97 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "fixed inset-0 z-50 flex flex-col bg-zinc-950",
                  "md:inset-6 md:rounded-2xl md:border md:border-zinc-800",
                  "lg:inset-10"
                )}
              >
                {/* ── Header ─────────────────────────────────────────── */}
                <div className="flex shrink-0 items-center justify-between border-b border-zinc-800 px-5 py-4">
                  <div className="min-w-0">
                    <Dialog.Title className="truncate text-base font-semibold text-white">
                      {clip.title ?? "Clip Details"}
                    </Dialog.Title>
                    <p className="text-xs text-zinc-500">
                      {formatDuration(clip.duration)} ·{" "}
                      <ViralScoreLabel score={clip.viralScore} />
                    </p>
                  </div>
                  <Dialog.Close className="ml-4 shrink-0 rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-800 hover:text-white">
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </Dialog.Close>
                </div>

                {/* ── Body ───────────────────────────────────────────── */}
                <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
                  {/* Left — Video panel */}
                  <div className="flex shrink-0 flex-col border-b border-zinc-800 bg-zinc-900/40 p-4 md:w-64 md:border-b-0 md:border-r lg:w-80">
                    {/* Player */}
                    <div
                      className="overflow-hidden rounded-xl bg-black"
                      style={{ aspectRatio: "9/16", maxHeight: 260 }}
                    >
                      {videoLoading ? (
                        <div className="flex h-full items-center justify-center">
                          <Spinner className="h-6 w-6 text-violet-400" />
                        </div>
                      ) : videoUrl ? (
                        <ReactPlayer
                          url={videoUrl}
                          width="100%"
                          height="100%"
                          controls
                          playing={false}
                          playsinline
                          config={{ file: { attributes: { playsInline: true } } }}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-zinc-600">
                          Video yüklenemedi
                        </div>
                      )}
                    </div>

                    {/* Stats */}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <StatChip label="Süre" value={formatDuration(clip.duration)} />
                      <StatChip
                        label="Viral Skor"
                        value={clip.viralScore != null ? String(clip.viralScore) : "—"}
                        valueClass={
                          (clip.viralScore ?? 0) >= 80
                            ? "text-green-400"
                            : (clip.viralScore ?? 0) >= 50
                            ? "text-amber-400"
                            : "text-red-400"
                        }
                      />
                    </div>

                    {/* Platform badges */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {clip.tiktokReady && <PlatformBadge label="TikTok" color="violet" />}
                      {clip.reelsReady && <PlatformBadge label="Reels" color="pink" />}
                      {clip.shortsReady && <PlatformBadge label="Shorts" color="red" />}
                    </div>

                    {/* Content type */}
                    {clip.hook?.content_type && (
                      <p className="mt-3 text-xs text-zinc-600 capitalize">
                        Type: {clip.hook.content_type.replace(/_/g, " ")}
                      </p>
                    )}
                  </div>

                  {/* Right — Content panel */}
                  <div className="flex flex-1 flex-col overflow-hidden">
                    {/* Tab bar */}
                    <div className="shrink-0 border-b border-zinc-800 px-4 pt-4">
                      <div className="flex gap-1 rounded-xl bg-zinc-800/60 p-1">
                        {(["captions", "hooks", "hashtags"] as MainTab[]).map((tab) => (
                          <button
                            key={tab}
                            onClick={() => setActiveTab(tab)}
                            className={cn(
                              "flex-1 rounded-lg py-2 text-sm font-medium capitalize transition",
                              activeTab === tab
                                ? "bg-zinc-700 text-white shadow"
                                : "text-zinc-400 hover:text-zinc-200"
                            )}
                          >
                            {tab === "captions" ? "Captions" : tab === "hooks" ? "Hooks" : "Hashtags"}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Tab content */}
                    <div className="flex-1 overflow-y-auto">
                      <AnimatePresence mode="wait">
                        {activeTab === "captions" && (
                          <TabPanel key="captions">
                            <CaptionsTab
                              captions={captions}
                              activePlatform={activePlatform}
                              onPlatformChange={setActivePlatform}
                              onCaptionChange={(platform, val) =>
                                setCaptions((prev) => ({ ...prev, [platform]: val }))
                              }
                              onRegen={handleRegenCaptions}
                              regenLoading={regenLoading === "captions"}
                            />
                          </TabPanel>
                        )}
                        {activeTab === "hooks" && (
                          <TabPanel key="hooks">
                            <HooksTab
                              hooks={hooks}
                              selectedIndex={selectedHookIndex}
                              onSelect={setSelectedHookIndex}
                            />
                          </TabPanel>
                        )}
                        {activeTab === "hashtags" && (
                          <TabPanel key="hashtags">
                            <HashtagsTab
                              hashtags={clip.hashtags}
                              onRegen={handleRegenHashtags}
                              regenLoading={regenLoading === "hashtags"}
                            />
                          </TabPanel>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* ── Footer ─────────────────────────────────────────── */}
                <div className="shrink-0 border-t border-zinc-800 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Download dropdown */}
                    <DropdownMenu.Root>
                      <DropdownMenu.Trigger asChild>
                        <button
                          disabled={downloadLoading}
                          className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700 disabled:opacity-50"
                        >
                          {downloadLoading ? <Spinner /> : <DownloadIcon />}
                          İndir
                          <ChevronIcon />
                        </button>
                      </DropdownMenu.Trigger>

                      <DropdownMenu.Portal>
                        <DropdownMenu.Content
                          sideOffset={6}
                          align="start"
                          className="z-[60] min-w-44 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 p-1 shadow-2xl"
                        >
                          {[
                            { label: "TikTok (9:16)", format: "tiktok" as const },
                            { label: "Instagram Reels", format: "reels" as const },
                            { label: "YouTube Shorts", format: "shorts" as const },
                          ].map((item) => (
                            <DropdownMenu.Item
                              key={item.format}
                              onClick={() => handleDownload(item.format)}
                              className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-zinc-200 outline-none transition hover:bg-zinc-800"
                            >
                              <DownloadIcon className="h-3.5 w-3.5 text-zinc-500" />
                              {item.label}
                            </DropdownMenu.Item>
                          ))}
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>

                    {/* Subtitle download */}
                    <button
                      onClick={handleSubtitleDownload}
                      className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-zinc-700"
                    >
                      <SubtitleIcon />
                      Subtitle Ekle ve İndir
                    </button>

                    {/* ZIP download */}
                    <button
                      onClick={handleDownloadAll}
                      className="ml-auto flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500"
                    >
                      <ZipIcon />
                      Tümünü İndir (ZIP)
                    </button>
                  </div>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

// ---------------------------------------------------------------------------
// Tab panel wrapper
// ---------------------------------------------------------------------------

function TabPanel({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: 12 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -12 }}
      transition={{ duration: 0.15 }}
      className="p-5"
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Captions tab
// ---------------------------------------------------------------------------

function CaptionsTab({
  captions,
  activePlatform,
  onPlatformChange,
  onCaptionChange,
  onRegen,
  regenLoading,
}: {
  captions: Record<Platform, string>;
  activePlatform: Platform;
  onPlatformChange: (p: Platform) => void;
  onCaptionChange: (p: Platform, val: string) => void;
  onRegen: () => void;
  regenLoading: boolean;
}) {
  const charLimits: Record<Platform, number> = {
    tiktok: 150,
    instagram: 220,
    youtube_shorts: 180,
  };

  const current = captions[activePlatform];
  const limit = charLimits[activePlatform];

  return (
    <div className="space-y-4">
      {/* Platform sub-tabs */}
      <div className="flex gap-1.5">
        {(Object.keys(PLATFORM_LABELS) as Platform[]).map((p) => (
          <button
            key={p}
            onClick={() => onPlatformChange(p)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-medium transition",
              activePlatform === p
                ? "bg-violet-600 text-white"
                : "bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            )}
          >
            {PLATFORM_LABELS[p]}
          </button>
        ))}
      </div>

      {/* Editable textarea */}
      <div>
        <AnimatePresence mode="wait">
          <motion.div
            key={activePlatform}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.12 }}
          >
            <textarea
              value={current}
              onChange={(e) => onCaptionChange(activePlatform, e.target.value)}
              rows={5}
              maxLength={limit + 50}
              placeholder={`${PLATFORM_LABELS[activePlatform]} caption…`}
              className={cn(
                "w-full resize-none rounded-xl border bg-zinc-900 px-4 py-3 text-sm leading-relaxed text-white placeholder-zinc-600",
                "outline-none transition-colors",
                current.length > limit
                  ? "border-red-500/50 focus:border-red-500"
                  : "border-zinc-700 focus:border-violet-500"
              )}
            />
          </motion.div>
        </AnimatePresence>
        <div className="mt-1.5 flex items-center justify-between">
          <span
            className={cn(
              "text-xs tabular-nums",
              current.length > limit ? "text-red-400" : "text-zinc-600"
            )}
          >
            {current.length} / {limit}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <CopyButton text={current} />
        <CopyButton
          text={[
            current,
            ...Object.entries(captions)
              .filter(([k]) => k !== activePlatform)
              .map(([, v]) => v),
          ].join("\n\n")}
          label="Tümünü Kopyala"
          variant="ghost"
        />
        <div className="ml-auto">
          <RegenButton onClick={onRegen} loading={regenLoading} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hooks tab
// ---------------------------------------------------------------------------

function HooksTab({
  hooks,
  selectedIndex,
  onSelect,
}: {
  hooks: Array<{ text: string; style: string; strength: number }>;
  selectedIndex: number;
  onSelect: (i: number) => void;
}) {
  if (hooks.length === 0) {
    return (
      <p className="text-sm text-zinc-500">Hook bilgisi bulunamadı.</p>
    );
  }

  return (
    <div className="space-y-2.5">
      <p className="text-xs text-zinc-500">
        Seçtiğiniz hook, videonun ilk 3 saniyesi için alt yazı olarak kullanılır.
      </p>

      {hooks.map((hook, i) => (
        <motion.button
          key={i}
          onClick={() => onSelect(i)}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
          className={cn(
            "w-full rounded-xl border p-4 text-left transition",
            selectedIndex === i
              ? "border-violet-500 bg-violet-500/10"
              : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
          )}
        >
          <div className="flex items-start justify-between gap-3">
            {/* Radio indicator */}
            <div
              className={cn(
                "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2",
                selectedIndex === i
                  ? "border-violet-500 bg-violet-500"
                  : "border-zinc-600"
              )}
            >
              {selectedIndex === i && (
                <div className="h-1.5 w-1.5 rounded-full bg-white" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm leading-relaxed text-white">{hook.text}</p>
              <p className="mt-1 text-xs capitalize text-zinc-500">
                {hook.style.replace(/_/g, " ")}
              </p>
            </div>

            {/* Strength badge */}
            <StrengthBar value={hook.strength} />
          </div>
        </motion.button>
      ))}

      {selectedIndex < hooks.length && (
        <CopyButton
          text={hooks[selectedIndex].text}
          label="Seçili Hook'u Kopyala"
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hashtags tab
// ---------------------------------------------------------------------------

function HashtagsTab({
  hashtags,
  onRegen,
  regenLoading,
}: {
  hashtags: string[];
  onRegen: () => void;
  regenLoading: boolean;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(hashtags));

  function toggle(tag: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(tag) ? next.delete(tag) : next.add(tag);
      return next;
    });
  }

  const selectedText = hashtags
    .filter((t) => selected.has(t))
    .map((t) => `#${t}`)
    .join(" ");

  return (
    <div className="space-y-4">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-blue-400" /> Büyük reach
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-400" /> Orta reach
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-orange-400" /> Niş
        </span>
      </div>

      {/* Chip grid */}
      <div className="flex flex-wrap gap-2">
        {hashtags.map((tag, i) => {
          const cat = hashtagCategory(i, hashtags.length);
          const isSelected = selected.has(tag);
          return (
            <motion.button
              key={tag}
              onClick={() => toggle(tag)}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.02 }}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition",
                isSelected
                  ? HASHTAG_COLORS[cat]
                  : "bg-zinc-800 text-zinc-500 ring-zinc-700 hover:ring-zinc-600"
              )}
            >
              #{tag}
            </motion.button>
          );
        })}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-4">
        <span className="text-xs text-zinc-600">
          {selected.size} / {hashtags.length} seçili
        </span>
        <button
          onClick={() => setSelected(new Set(hashtags))}
          className="text-xs text-zinc-500 transition hover:text-zinc-300"
        >
          Tümünü Seç
        </button>
        <button
          onClick={() => setSelected(new Set())}
          className="text-xs text-zinc-500 transition hover:text-zinc-300"
        >
          Temizle
        </button>
        <div className="ml-auto flex gap-2">
          <CopyButton text={selectedText} label="Seçilenleri Kopyala" />
          <RegenButton onClick={onRegen} loading={regenLoading} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Micro-components
// ---------------------------------------------------------------------------

function StatChip({
  label,
  value,
  valueClass,
}: {
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-lg bg-zinc-800/80 px-3 py-2 text-center">
      <p className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={cn("mt-0.5 text-sm font-semibold text-white", valueClass)}>
        {value}
      </p>
    </div>
  );
}

function PlatformBadge({
  label,
  color,
}: {
  label: string;
  color: "violet" | "pink" | "red";
}) {
  const cls = {
    violet: "bg-violet-500/15 text-violet-400",
    pink: "bg-pink-500/15 text-pink-400",
    red: "bg-red-500/15 text-red-400",
  }[color];

  return (
    <span className={cn("rounded-md px-2 py-0.5 text-[10px] font-medium", cls)}>
      {label}
    </span>
  );
}

function StrengthBar({ value }: { value: number }) {
  const color =
    value >= 80 ? "bg-green-500" : value >= 60 ? "bg-amber-500" : "bg-zinc-600";

  return (
    <div className="flex shrink-0 flex-col items-end gap-1">
      <span
        className={cn(
          "text-xs font-bold tabular-nums",
          value >= 80 ? "text-green-400" : value >= 60 ? "text-amber-400" : "text-zinc-500"
        )}
      >
        {value}
      </span>
      <div className="h-1 w-12 overflow-hidden rounded-full bg-zinc-700">
        <div
          className={cn("h-full rounded-full", color)}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

function ViralScoreLabel({ score }: { score: number | null }) {
  const s = score ?? 0;
  const cls =
    s >= 80 ? "text-green-400" : s >= 50 ? "text-amber-400" : "text-zinc-500";
  return <span className={cls}>Viral Score: {score ?? "—"}</span>;
}

function CopyButton({
  text,
  label = "Kopyala",
  variant = "default",
}: {
  text: string;
  label?: string;
  variant?: "default" | "ghost";
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (variant === "ghost") {
    return (
      <button
        onClick={copy}
        disabled={!text}
        className="text-xs text-zinc-500 transition hover:text-zinc-300 disabled:opacity-40"
      >
        {copied ? "✓ Kopyalandı" : label}
      </button>
    );
  }

  return (
    <button
      onClick={copy}
      disabled={!text}
      className={cn(
        "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
        copied
          ? "bg-green-500/20 text-green-400"
          : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
      )}
    >
      {copied ? (
        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      )}
      {copied ? "Kopyalandı" : label}
    </button>
  );
}

function RegenButton({
  onClick,
  loading,
}: {
  onClick: () => void;
  loading: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-400 transition hover:bg-violet-500/20 disabled:opacity-50"
    >
      {loading ? (
        <Spinner className="h-3 w-3" />
      ) : (
        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
      )}
      Yeniden Üret
    </button>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("h-4 w-4 animate-spin", className)} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function DownloadIcon({ className }: { className?: string }) {
  return (
    <svg className={cn("h-4 w-4", className)} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  );
}

function SubtitleIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
    </svg>
  );
}

function ZipIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
    </svg>
  );
}
