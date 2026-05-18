"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useDropzone, type FileRejection } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { cn, formatFileSize } from "@/lib/utils";
import type { PlanType } from "@prisma/client";
import { isValidYoutubeUrl, parseYoutubeUrl } from "@/lib/youtube-url";
import SubtitlePreview from "./SubtitlePreview";
import QuickStartTemplates, { type ContentTemplate } from "./QuickStartTemplates";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface Props {
  userId: string;
  plan: PlanType;
  creditsRemaining: number;
  creditsLimit: number;
  maxFileSizeMb: number;
}

type Tab = "file" | "youtube";

type FileEntry = {
  id: string;
  file: File;
  state: "idle" | "uploading" | "done" | "error";
  progress: number;
  errorMsg?: string;
};

type BatchPhase =
  | "idle"
  | "presigning"
  | "uploading"
  | "completing"
  | "done"
  | "error";

// Single-file YouTube upload state
type YoutubeState = "idle" | "queuing" | "error";

interface YoutubeMeta {
  title: string;
  thumbnail: string;
  authorName: string;
}

// YouTube URL validation lives in /lib/youtube-url.ts — shared with the API.
// (Burada eski regex'i kaldırdık; tüm formatlar parseYoutubeUrl tarafından
// işleniyor: playlist params, /shorts/, /embed/, mobile, sadece ID, vb.)

const ACCEPTED_EXTENSIONS: Record<string, string[]> = {
  "video/mp4": [".mp4"],
  "video/quicktime": [".mov"],
  "video/x-msvideo": [".avi"],
  "video/webm": [".webm"],
  "video/mpeg": [".mpeg", ".mpg"],
  "audio/mpeg": [".mp3"],
  "audio/wav": [".wav"],
  "audio/mp4": [".m4a"],
  "audio/ogg": [".ogg"],
  "audio/webm": [".weba"],
};

// ---------------------------------------------------------------------------
// XHR upload helper
// ---------------------------------------------------------------------------

function uploadWithProgress(
  presignedUrl: string,
  file: File,
  onProgress: (pct: number) => void,
  signal: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed: HTTP ${xhr.status}`));
    });
    xhr.addEventListener("error", () => reject(new Error("Network error during upload")));
    xhr.addEventListener("abort", () => reject(new DOMException("Upload cancelled", "AbortError")));
    signal.addEventListener("abort", () => xhr.abort());
    xhr.open("PUT", presignedUrl);
    xhr.setRequestHeader("Content-Type", file.type);
    xhr.send(file);
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function UploadClient({
  plan,
  creditsRemaining,
  creditsLimit,
  maxFileSizeMb,
}: Props) {
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);

  const [tab, setTab] = useState<Tab>("file");
  const [error, setError] = useState<string | null>(null);

  // Multi-file state
  const [files, setFiles] = useState<FileEntry[]>([]);
  const [batchPhase, setBatchPhase] = useState<BatchPhase>("idle");

  // YouTube state
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [youtubeMeta, setYoutubeMeta] = useState<YoutubeMeta | null>(null);
  // Output language for AI-generated captions, hooks, hashtags.
  // "tr" = Türkçe (default), "en" = English, "auto" = match source language.
  const [outputLanguage, setOutputLanguage] = useState<"tr" | "en" | "auto">("tr");
  const [activeTemplate, setActiveTemplate] = useState<ContentTemplate>("custom");
  // Burn-in subtitle style. "none" disables the auto-enqueued subtitle job entirely.
  const [subtitleStyle, setSubtitleStyle] = useState<"tiktok" | "bold" | "minimal" | "none">("tiktok");
  const [metaLoading, setMetaLoading] = useState(false);
  const [youtubeState, setYoutubeState] = useState<YoutubeState>("idle");
  const metaDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const maxFilesAllowed = Math.min(creditsRemaining, 10);
  const isActive = batchPhase !== "idle" && batchPhase !== "error";
  const hasCredits = creditsRemaining > 0;

  // Warn before leaving during upload
  useEffect(() => {
    if (!isActive && youtubeState !== "queuing") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isActive, youtubeState]);

  // ---------------------------------------------------------------------------
  // File state helpers
  // ---------------------------------------------------------------------------

  function setFileState(id: string, state: FileEntry["state"]) {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, state } : f)));
  }

  function setFileProgress(id: string, progress: number) {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, progress } : f)));
  }

  function removeFile(id: string) {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }

  // ---------------------------------------------------------------------------
  // Dropzone
  // ---------------------------------------------------------------------------

  const onDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      setError(null);

      if (rejected.length > 0) {
        const code = rejected[0].errors[0].code;
        if (code === "file-too-large") {
          setError(
            `File exceeds the ${maxFileSizeMb >= 1024 ? `${maxFileSizeMb / 1024} GB` : `${maxFileSizeMb} MB`} limit for your ${plan} plan.`
          );
        } else if (code === "file-invalid-type") {
          setError("Unsupported file type. Please upload MP4, MOV, AVI, WebM, or audio files.");
        } else if (code === "too-many-files") {
          setError(`You can upload at most ${maxFilesAllowed} files at once (limited by your credits).`);
        } else {
          setError(rejected[0].errors[0].message);
        }
        return;
      }

      setFiles((prev) => {
        const newEntries: FileEntry[] = accepted.map((f) => ({
          id: Math.random().toString(36).slice(2),
          file: f,
          state: "idle",
          progress: 0,
        }));
        const combined = [...prev, ...newEntries];
        if (combined.length > maxFilesAllowed) {
          setError(`You can upload at most ${maxFilesAllowed} files (limited by remaining credits).`);
          return combined.slice(0, maxFilesAllowed);
        }
        return combined;
      });
    },
    [maxFileSizeMb, maxFilesAllowed, plan]
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: ACCEPTED_EXTENSIONS,
    maxSize: maxFileSizeMb * 1024 * 1024,
    maxFiles: maxFilesAllowed,
    multiple: true,
    disabled: isActive || !hasCredits,
  });

  // ---------------------------------------------------------------------------
  // Batch upload
  // ---------------------------------------------------------------------------

  async function handleBatchUpload() {
    if (files.length === 0 || batchPhase !== "idle") return;
    setError(null);
    setBatchPhase("presigning");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // 1. Get presigned URLs for all files
      const presignRes = await fetch("/api/upload/batch/presigned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: files.map((f) => ({
            fileName: f.file.name,
            fileType: f.file.type,
            fileSize: f.file.size,
          })),
        }),
        signal: controller.signal,
      });

      const presignData = await presignRes.json();
      if (!presignData.success) throw new Error(presignData.error);

      const { batchId, items } = presignData.data as {
        batchId: string;
        items: { projectId: string; fileKey: string; uploadUrl: string }[];
      };

      setBatchPhase("uploading");

      // 2. Upload all files in parallel with per-file progress
      const succeededItems: { projectId: string; fileKey: string }[] = [];

      await Promise.all(
        items.map(async (item, i) => {
          const entryId = files[i].id;
          setFileState(entryId, "uploading");

          try {
            await uploadWithProgress(
              item.uploadUrl,
              files[i].file,
              (pct) => setFileProgress(entryId, pct),
              controller.signal
            );
            setFileState(entryId, "done");
            setFileProgress(entryId, 100);
            succeededItems.push({ projectId: item.projectId, fileKey: item.fileKey });
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") throw err;
            setFileState(entryId, "error");
            console.error(`[upload] File ${files[i].file.name} failed:`, err);
          }
        })
      );

      if (succeededItems.length === 0) {
        throw new Error("All file uploads failed. Please check your connection and try again.");
      }

      setBatchPhase("completing");

      // 3. Complete the batch for all successfully uploaded files
      const completeRes = await fetch("/api/upload/batch/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ batchId, items: succeededItems, outputLanguage, subtitleStyle }),
      });

      const completeData = await completeRes.json();
      if (!completeData.success) throw new Error(completeData.error);

      setBatchPhase("done");
      router.push(`/dashboard?batch=${batchId}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setBatchPhase("idle");
        setFiles([]);
      } else {
        setError(err instanceof Error ? err.message : "Upload failed. Please try again.");
        setBatchPhase("error");
      }
    }
  }

  function handleCancel() {
    abortRef.current?.abort();
    abortRef.current = null;
  }

  function handleReset() {
    setFiles([]);
    setBatchPhase("idle");
    setError(null);
  }

  // ---------------------------------------------------------------------------
  // YouTube tab
  // ---------------------------------------------------------------------------

  async function fetchYoutubeMeta(url: string) {
    const parsed = parseYoutubeUrl(url);
    if (!parsed) { setYoutubeMeta(null); return; }
    setMetaLoading(true);
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      );
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setYoutubeMeta({ title: data.title, thumbnail: data.thumbnail_url, authorName: data.author_name });
    } catch {
      setYoutubeMeta(null);
    } finally {
      setMetaLoading(false);
    }
  }

  function handleYoutubeUrlChange(val: string) {
    setYoutubeUrl(val);
    setError(null);
    if (metaDebounceRef.current) clearTimeout(metaDebounceRef.current);
    metaDebounceRef.current = setTimeout(() => fetchYoutubeMeta(val), 600);
  }

  // Use the shared parser — handles every URL variant + playlist params.
  const youtubeUrlValid = isValidYoutubeUrl(youtubeUrl);

  async function handleYoutubeSubmit() {
    if (!youtubeUrlValid || youtubeState === "queuing" || !hasCredits) return;
    setError(null);
    setYoutubeState("queuing");
    try {
      const res = await fetch("/api/upload/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: youtubeUrl, outputLanguage, subtitleStyle }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      router.push(`/project/${data.data.projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setYoutubeState("error");
    }
  }

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-black px-4 py-12">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-60 left-1/2 h-[700px] w-[700px] -translate-x-1/2 rounded-full bg-violet-600/15 blur-[140px]" />
      </div>

      <div className="relative mx-auto max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-white">Yeni Proje</h1>
          <p className="mt-1 text-zinc-400">
            Birden fazla video yükle veya YouTube linki yapıştır.
          </p>
        </div>

        <CreditsBar remaining={creditsRemaining} total={creditsLimit} />

        {!hasCredits ? (
          <NoCreditsBanner plan={plan} />
        ) : (
          <div className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl backdrop-blur-sm">
            {/* Quick-start templates — preset language + subtitle style combos */}
            <div className="mb-5">
              <QuickStartTemplates
                active={activeTemplate}
                disabled={isActive || youtubeState === "queuing"}
                onSelect={(id, config) => {
                  setActiveTemplate(id);
                  if (id !== "custom") {
                    setOutputLanguage(config.outputLanguage);
                    setSubtitleStyle(config.subtitleStyle);
                  }
                }}
              />
            </div>

            {/* Output language picker — applies to captions, hooks, hashtags */}
            <div className="mb-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Klip Dili
              </p>
              <div className="flex gap-2">
                {(
                  [
                    { value: "tr" as const, label: "🇹🇷 Türkçe", hint: "Önerilen" },
                    { value: "en" as const, label: "🇬🇧 English", hint: "" },
                    { value: "auto" as const, label: "🌐 Otomatik", hint: "Kaynağa göre" },
                  ]
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setOutputLanguage(opt.value);
                      setActiveTemplate("custom");
                    }}
                    disabled={isActive || youtubeState === "queuing"}
                    className={cn(
                      "flex-1 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                      outputLanguage === opt.value
                        ? "border-violet-500 bg-violet-500/15 text-white"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                    )}
                  >
                    <div>{opt.label}</div>
                    {opt.hint && (
                      <div className="mt-0.5 text-[10px] font-normal text-zinc-500">
                        {opt.hint}
                      </div>
                    )}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-zinc-600">
                Caption, hook ve hashtag&apos;ler bu dilde üretilir. Video Türkçe değilse
                otomatik çeviri ile dönüştürülür.
              </p>
            </div>

            {/* Subtitle style picker + live preview */}
            <div className="mb-5">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Altyazı Stili
              </p>
              <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                {/* Picker buttons */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {(
                    [
                      { value: "tiktok" as const, label: "TikTok", hint: "Beyaz büyük + outline" },
                      { value: "bold" as const, label: "Kalın", hint: "Sarı, vurgulu" },
                      { value: "minimal" as const, label: "Minimal", hint: "İnce, sade" },
                      { value: "none" as const, label: "Yok", hint: "Altyazı eklenmez" },
                    ]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setSubtitleStyle(opt.value);
                        setActiveTemplate("custom");
                      }}
                      disabled={isActive || youtubeState === "queuing"}
                      className={cn(
                        "rounded-lg border px-3 py-2.5 text-sm font-medium transition-all",
                        subtitleStyle === opt.value
                          ? "border-violet-500 bg-violet-500/15 text-white"
                          : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      )}
                    >
                      <div>{opt.label}</div>
                      <div className="mt-0.5 text-[10px] font-normal text-zinc-500">
                        {opt.hint}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Live preview — updates instantly as picker changes */}
                <div className="flex flex-col items-center gap-1">
                  <SubtitlePreview style={subtitleStyle} />
                  <span className="text-[10px] text-zinc-600">Canlı önizleme</span>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-zinc-600">
                Klip render sonrası kelime-kelime altyazı kliplere yakılır.
                Görüntü kalitesini bozmaz, ayrı bir versiyon olarak saklanır.
              </p>
            </div>

            {/* Tabs */}
            <div className="mb-6 flex gap-1 rounded-xl bg-zinc-800/60 p-1">
              {(["file", "youtube"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => { setTab(t); setError(null); }}
                  disabled={isActive || youtubeState === "queuing"}
                  className={cn(
                    "flex-1 rounded-lg py-2 text-sm font-medium transition-all",
                    tab === t
                      ? "bg-zinc-700 text-white shadow"
                      : "text-zinc-400 hover:text-zinc-200"
                  )}
                >
                  {t === "file" ? "📁  Dosya Yükle" : "▶️  YouTube / Shorts"}
                </button>
              ))}
            </div>

            {/* Error banner */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="mb-4 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400"
                >
                  <span className="mt-px shrink-0">⚠</span>
                  <span>{error}</span>
                  <button
                    onClick={() => setError(null)}
                    className="ml-auto shrink-0 opacity-60 hover:opacity-100"
                  >
                    ✕
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {tab === "file" ? (
                <motion.div
                  key="file"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 10 }}
                  transition={{ duration: 0.15 }}
                >
                  <FileTab
                    files={files}
                    maxFileSizeMb={maxFileSizeMb}
                    maxFilesAllowed={maxFilesAllowed}
                    batchPhase={batchPhase}
                    isDragActive={isDragActive}
                    isDragReject={isDragReject}
                    getRootProps={getRootProps}
                    getInputProps={getInputProps}
                    onUpload={handleBatchUpload}
                    onCancel={handleCancel}
                    onReset={handleReset}
                    onRemove={removeFile}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="youtube"
                  initial={{ opacity: 0, x: 10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -10 }}
                  transition={{ duration: 0.15 }}
                >
                  <YoutubeTab
                    url={youtubeUrl}
                    meta={youtubeMeta}
                    metaLoading={metaLoading}
                    isValid={youtubeUrlValid}
                    youtubeState={youtubeState}
                    onChange={handleYoutubeUrlChange}
                    onSubmit={handleYoutubeSubmit}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CreditsBar
// ---------------------------------------------------------------------------

function CreditsBar({ remaining, total }: { remaining: number; total: number }) {
  const pct = total > 0 ? (remaining / total) * 100 : 0;
  const color =
    remaining === 0 ? "bg-red-500" : remaining === 1 ? "bg-amber-500" : "bg-violet-500";

  return (
    <div className="flex items-center gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 px-4 py-3">
      <div className="flex-1">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">Kalan kredi</span>
          <span
            className={cn(
              "text-xs font-semibold",
              remaining === 0 ? "text-red-400" : remaining === 1 ? "text-amber-400" : "text-violet-400"
            )}
          >
            {remaining} / {total}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <motion.div
            className={cn("h-full rounded-full", color)}
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// NoCreditsBanner
// ---------------------------------------------------------------------------

function NoCreditsBanner({ plan }: { plan: PlanType }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-6 rounded-2xl border border-amber-500/20 bg-amber-500/10 p-8 text-center"
    >
      <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/20 text-2xl">
        ⚡
      </div>
      <h3 className="text-lg font-semibold text-white">Krediniz tükendi</h3>
      <p className="mt-1 text-sm text-zinc-400">
        {plan === "FREE"
          ? "3 ücretsiz kredinizi kullandınız. Viral klipler oluşturmaya devam etmek için planınızı yükseltin."
          : "Aylık kredinizi kullandınız. Daha fazlası için planınızı yükseltin."}
      </p>
      <a
        href="/pricing"
        className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-medium text-white transition hover:bg-violet-500"
      >
        Planı Yükselt →
      </a>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// FileTab
// ---------------------------------------------------------------------------

interface FileTabProps {
  files: FileEntry[];
  maxFileSizeMb: number;
  maxFilesAllowed: number;
  batchPhase: BatchPhase;
  isDragActive: boolean;
  isDragReject: boolean;
  getRootProps: () => React.HTMLAttributes<HTMLElement>;
  getInputProps: () => React.InputHTMLAttributes<HTMLInputElement>;
  onUpload: () => void;
  onCancel: () => void;
  onReset: () => void;
  onRemove: (id: string) => void;
}

function FileTab({
  files,
  maxFileSizeMb,
  maxFilesAllowed,
  batchPhase,
  isDragActive,
  isDragReject,
  getRootProps,
  getInputProps,
  onUpload,
  onCancel,
  onReset,
  onRemove,
}: FileTabProps) {
  const isUploading = batchPhase === "uploading" || batchPhase === "presigning" || batchPhase === "completing";
  const totalFiles = files.length;
  const doneFiles = files.filter((f) => f.state === "done").length;
  const overallProgress = totalFiles > 0 ? Math.round(
    files.reduce((sum, f) => sum + f.progress, 0) / totalFiles
  ) : 0;

  // Phase: uploading — show per-file progress list
  if (isUploading) {
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-zinc-700 bg-zinc-800/50 px-4 py-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-medium text-white">
              {batchPhase === "presigning" && "Hazırlanıyor…"}
              {batchPhase === "uploading" && `Yükleniyor… (${doneFiles}/${totalFiles})`}
              {batchPhase === "completing" && "Kuyruğa alınıyor…"}
            </span>
            <span className="text-xs font-semibold text-violet-400 tabular-nums">
              {overallProgress}%
            </span>
          </div>
          {/* Overall bar */}
          <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-zinc-700">
            <motion.div
              className="h-full rounded-full bg-violet-500"
              animate={{ width: `${batchPhase === "completing" ? 100 : overallProgress}%` }}
              transition={{ ease: "linear", duration: 0.3 }}
            />
          </div>
          {/* Per-file rows */}
          <div className="space-y-2">
            {files.map((entry) => (
              <div key={entry.id} className="flex items-center gap-3">
                <FileStateIcon state={entry.state} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs text-zinc-300">{entry.file.name}</p>
                  {entry.state === "uploading" && (
                    <div className="mt-1 h-1 overflow-hidden rounded-full bg-zinc-700">
                      <motion.div
                        className="h-full rounded-full bg-violet-400"
                        animate={{ width: `${entry.progress}%` }}
                        transition={{ ease: "linear", duration: 0.2 }}
                      />
                    </div>
                  )}
                </div>
                <span className="w-10 text-right text-xs tabular-nums text-zinc-500">
                  {entry.state === "uploading" ? `${entry.progress}%` : ""}
                  {entry.state === "done" ? "✓" : ""}
                  {entry.state === "error" ? "✗" : ""}
                </span>
              </div>
            ))}
          </div>
        </div>

        {batchPhase === "uploading" && (
          <button
            onClick={onCancel}
            className="flex w-full items-center justify-center rounded-xl border border-zinc-700 py-2.5 text-sm text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
          >
            İptal et
          </button>
        )}
      </div>
    );
  }

  // Phase: idle/error with files selected — show file list + dropzone for more
  if (files.length > 0) {
    return (
      <div className="space-y-3">
        {/* File list */}
        <div className="space-y-2">
          {files.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center gap-3 rounded-xl border border-zinc-700/60 bg-zinc-800/40 px-3 py-2.5"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600/20 text-sm">
                🎬
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-zinc-200">{entry.file.name}</p>
                <p className="text-xs text-zinc-500">{formatFileSize(entry.file.size)}</p>
              </div>
              <button
                onClick={() => onRemove(entry.id)}
                className="shrink-0 rounded-lg p-1 text-zinc-600 transition hover:bg-zinc-700 hover:text-zinc-300"
                aria-label="Dosyayı kaldır"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ))}
        </div>

        {/* Add more — compact dropzone (only if under limit) */}
        {files.length < maxFilesAllowed && (
          <div
            {...getRootProps()}
            className={cn(
              "flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-3 text-sm transition-colors",
              isDragActive && !isDragReject && "border-violet-500 bg-violet-500/10 text-violet-300",
              isDragReject && "border-red-500 bg-red-500/10 text-red-400",
              !isDragActive && !isDragReject &&
                "border-zinc-700 text-zinc-500 hover:border-zinc-500 hover:text-zinc-300"
            )}
          >
            <input {...getInputProps()} />
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            {isDragActive ? "Bırak" : `Daha fazla ekle (${files.length}/${maxFilesAllowed})`}
          </div>
        )}

        {/* Upload button */}
        <button
          onClick={onUpload}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 active:scale-[0.98]"
        >
          ⚡ {files.length === 1
            ? "İşlemeye Başla"
            : `${files.length} Videoyu İşle`}
        </button>

        {batchPhase === "error" && (
          <button
            onClick={onReset}
            className="flex w-full items-center justify-center rounded-xl border border-zinc-700 py-2.5 text-sm text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
          >
            Temizle ve tekrar dene
          </button>
        )}
      </div>
    );
  }

  // Phase: idle, no files — full dropzone
  return (
    <div
      {...getRootProps()}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-12 text-center transition-colors",
        isDragActive && !isDragReject && "border-violet-500 bg-violet-500/10",
        isDragReject && "border-red-500 bg-red-500/10",
        !isDragActive && !isDragReject &&
          "border-zinc-700 hover:border-zinc-500 hover:bg-zinc-800/50"
      )}
    >
      <input {...getInputProps()} />
      <motion.div
        animate={{ scale: isDragActive ? 1.1 : 1 }}
        transition={{ type: "spring", stiffness: 300 }}
        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-zinc-800 text-3xl"
      >
        {isDragReject ? "🚫" : isDragActive ? "📂" : "🎬"}
      </motion.div>
      <div>
        <p className="text-sm font-medium text-white">
          {isDragActive ? "Bırak" : "Videolarını sürükle & bırak"}
        </p>
        <p className="mt-0.5 text-xs text-zinc-500">
          veya tıkla • {maxFilesAllowed} adede kadar aynı anda
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {["MP4", "MOV", "AVI", "WebM", "MP3", "WAV"].map((ext) => (
          <span key={ext} className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400">
            {ext}
          </span>
        ))}
      </div>
      <p className="text-xs text-zinc-600">
        Maks.{" "}
        {maxFileSizeMb >= 1024 ? `${maxFileSizeMb / 1024} GB` : `${maxFileSizeMb} MB`} / dosya
      </p>
    </div>
  );
}

function FileStateIcon({ state }: { state: FileEntry["state"] }) {
  if (state === "done")
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] text-emerald-400">
        ✓
      </span>
    );
  if (state === "error")
    return (
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-[10px] text-red-400">
        ✗
      </span>
    );
  if (state === "uploading")
    return <Spinner className="h-4 w-4 text-violet-400" />;
  return (
    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-[10px] text-zinc-400">
      –
    </span>
  );
}

// ---------------------------------------------------------------------------
// YouTube tab
// ---------------------------------------------------------------------------

interface YoutubeTabProps {
  url: string;
  meta: YoutubeMeta | null;
  metaLoading: boolean;
  isValid: boolean;
  youtubeState: YoutubeState;
  onChange: (val: string) => void;
  onSubmit: () => void;
}

function YoutubeTab({
  url,
  meta,
  metaLoading,
  isValid,
  youtubeState,
  onChange,
  onSubmit,
}: YoutubeTabProps) {
  const isQueuing = youtubeState === "queuing";

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-zinc-400">YouTube URL</label>
        <div className="relative">
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            value={url}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://youtube.com/watch?v=... veya https://youtu.be/..."
            disabled={isQueuing}
            className={cn(
              "w-full rounded-xl border bg-zinc-800 py-3 pl-4 pr-10 text-sm text-white placeholder-zinc-500",
              "outline-none transition-colors",
              url && !isValid
                ? "border-red-500/60 focus:border-red-500 focus:ring-1 focus:ring-red-500"
                : "border-zinc-700 focus:border-violet-500 focus:ring-1 focus:ring-violet-500"
            )}
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2">
            {metaLoading && <Spinner className="text-zinc-500" />}
            {!metaLoading && url && isValid && <span className="text-green-400">✓</span>}
            {!metaLoading && url && !isValid && <span className="text-red-400">✕</span>}
          </div>
        </div>
        {url && !isValid && (
          <p className="mt-1 text-xs text-red-400">
            Geçerli bir YouTube veya YouTube Shorts URL&apos;i girin
          </p>
        )}
      </div>

      <AnimatePresence>
        {meta && isValid && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="flex gap-4 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-800/50 p-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={meta.thumbnail}
              alt={meta.title}
              className="h-20 w-36 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0 flex-1 py-1">
              <p className="line-clamp-2 text-sm font-medium leading-snug text-white">{meta.title}</p>
              <p className="mt-1 text-xs text-zinc-500">{meta.authorName}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="text-xs text-zinc-600">
        Standart videolar, Shorts ve gizlenmiş videolar desteklenir. Özel videolar desteklenmez.
      </p>

      <button
        onClick={onSubmit}
        disabled={!isValid || isQueuing}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white transition",
          isValid && !isQueuing
            ? "bg-violet-600 hover:bg-violet-500 active:scale-[0.98]"
            : "cursor-not-allowed bg-zinc-700 text-zinc-400"
        )}
      >
        {isQueuing ? <><Spinner /> Kuyruğa Alınıyor…</> : "⚡ İşlemeye Başla"}
      </button>
    </div>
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
