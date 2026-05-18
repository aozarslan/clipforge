"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn, formatDuration, formatDate } from "@/lib/utils";
import ProgressTracker from "./ProgressTracker";
import ClipCard from "./ClipCard";
import SerialModePanel from "./SerialModePanel";
import type { ClipData, ProjectData } from "./types";

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface Props {
  project: ProjectData;
  clips: ClipData[];
}

const TERMINAL = ["COMPLETED", "FAILED"];
const isTerminal = (s: string) => TERMINAL.includes(s);

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function ProjectClient({ project, clips: initialClips }: Props) {
  const router = useRouter();

  const [liveStatus, setLiveStatus] = useState(project.status);
  const [liveProgress, setLiveProgress] = useState(project.progress);
  const [liveError, setLiveError] = useState(project.errorMessage);
  const [liveTitle, setLiveTitle] = useState(project.title);
  const [localClips, setLocalClips] = useState<ClipData[]>(initialClips);

  // Sync clips when server refreshes (router.refresh())
  useEffect(() => {
    setLocalClips(initialClips);
  }, [initialClips]);

  // ---------------------------------------------------------------------------
  // TanStack Query polling — /api/projects/[id]/status every 3s
  // ---------------------------------------------------------------------------

  const { data: pollData } = useQuery({
    queryKey: ["project-status", project.id],
    queryFn: () =>
      fetch(`/api/projects/${project.id}/status`).then((r) => r.json()),
    // Only poll while in a non-terminal state
    enabled: !isTerminal(project.status),
    refetchInterval: (query) => {
      const data = query.state.data as { status?: string } | undefined;
      if (data && isTerminal(data.status ?? "")) return false;
      return 3000;
    },
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!pollData) return;
    if (pollData.status) setLiveStatus(pollData.status);
    if (pollData.progress != null) setLiveProgress(pollData.progress);
    if ("errorMessage" in pollData) setLiveError(pollData.errorMessage ?? null);

    // On completion, refresh server component to load generated clips
    if (pollData.status === "COMPLETED" && liveStatus !== "COMPLETED") {
      router.refresh();
    }
  }, [pollData, liveStatus, router]);

  // ---------------------------------------------------------------------------
  // Mutations: retry + delete
  // ---------------------------------------------------------------------------

  const retryMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/projects/${project.id}/retry`, { method: "POST" }).then((r) =>
        r.json()
      ),
    onSuccess: (data) => {
      if (data.success) {
        setLiveStatus("QUEUED");
        setLiveProgress(0);
        setLiveError(null);
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      fetch(`/api/projects/${project.id}`, { method: "DELETE" }).then((r) =>
        r.json()
      ),
    onSuccess: (data) => {
      if (data.success) router.push("/dashboard");
    },
  });

  const renameMutation = useMutation({
    mutationFn: async (newTitle: string) => {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Yeniden adlandırma başarısız");
      return data.data as { id: string; title: string };
    },
    onSuccess: ({ title }) => setLiveTitle(title),
  });

  // ---------------------------------------------------------------------------
  // Clip update handler (propagated from ClipCard after save)
  // ---------------------------------------------------------------------------

  function handleClipUpdate(clipId: string, changes: Partial<ClipData>) {
    setLocalClips((prev) =>
      prev.map((c) => (c.id === clipId ? { ...c, ...changes } : c))
    );
  }

  // ---------------------------------------------------------------------------
  // Derived state
  // ---------------------------------------------------------------------------

  const isCompleted = liveStatus === "COMPLETED";
  const isFailed = liveStatus === "FAILED";
  const isProcessing = !isCompleted && !isFailed;

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="min-h-screen bg-black px-4 py-10">
      {/* Background glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[600px] w-[600px] -translate-x-1/2 rounded-full bg-violet-600/10 blur-[140px]" />
      </div>

      <div className="relative mx-auto max-w-5xl">
        {/* ── Header ─────────────────────────────────────────────── */}
        <div className="mb-8">
          <a
            href="/dashboard"
            className="mb-4 inline-flex items-center gap-1.5 text-sm text-zinc-500 transition hover:text-zinc-300"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            Dashboard
          </a>

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <EditableTitle
                value={liveTitle}
                onSave={(t) => renameMutation.mutate(t)}
                saving={renameMutation.isPending}
                error={renameMutation.isError ? "Kaydedilemedi" : null}
              />
              <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-zinc-500">
                {project.duration != null && (
                  <span>{formatDuration(project.duration)}</span>
                )}
                <span>{formatDate(project.createdAt)}</span>
                {isCompleted && localClips.length > 0 && (
                  <span className="text-violet-400">
                    {localClips.length} klip
                  </span>
                )}
              </div>
            </div>

            {/* Header actions */}
            <div className="flex flex-wrap gap-2">
              {/* Bulk download — ZIP with all clips + metadata.csv */}
              {isCompleted && localClips.length > 0 && (
                <BulkDownloadButton projectId={project.id} clipCount={localClips.length} />
              )}

              {/* Share project — only when completed and has clips */}
              {isCompleted && localClips.length > 0 && (
                <ShareProjectButton projectId={project.id} />
              )}

              {/* Failed state actions */}
              {isFailed && (
                <>
                  <button
                    onClick={() => retryMutation.mutate()}
                    disabled={retryMutation.isPending}
                    className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-500 disabled:opacity-50"
                  >
                    {retryMutation.isPending ? <Spinner /> : null}
                    Tekrar Dene
                  </button>
                  <button
                    onClick={() => deleteMutation.mutate()}
                    disabled={deleteMutation.isPending}
                    className="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-50"
                  >
                    {deleteMutation.isPending ? <Spinner /> : null}
                    Sil
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ── Content ────────────────────────────────────────────── */}
        <AnimatePresence mode="wait">
          {isFailed ? (
            <motion.div
              key="failed"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              <FailedBanner
                message={liveError}
                retrying={retryMutation.isPending}
                deleting={deleteMutation.isPending}
                retryError={retryMutation.isError}
                onRetry={() => retryMutation.mutate()}
                onDelete={() => deleteMutation.mutate()}
              />
            </motion.div>
          ) : isProcessing ? (
            <motion.div
              key="processing"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
            >
              <ProcessingLayout
                status={liveStatus}
                progress={liveProgress}
                durationSec={project.duration}
                errorMessage={liveError}
              />
            </motion.div>
          ) : (
            <motion.div
              key="results"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <CompletedView
                projectId={project.id}
                clips={localClips}
                onClipUpdate={handleClipUpdate}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Processing layout
// ---------------------------------------------------------------------------

function ProcessingLayout({
  status,
  progress,
  durationSec,
  errorMessage,
}: {
  status: string;
  progress: number;
  durationSec?: number | null;
  errorMessage?: string | null;
}) {
  // ETA mirrors ProgressTracker's logic so both panels stay consistent.
  const totalSec =
    durationSec && durationSec > 0 ? Math.max(120, durationSec * 0.25 + 60) : 300;
  const remainingSec =
    progress >= 100 || progress < 1
      ? null
      : Math.max(15, Math.round(((100 - progress) / 100) * totalSec));
  const etaLabel = remainingSec
    ? remainingSec < 60
      ? `~${remainingSec} sn kaldı`
      : `~${Math.ceil(remainingSec / 60)} dk kaldı`
    : null;

  const failed = status === "FAILED";

  return (
    <div className="grid gap-6 md:grid-cols-[280px_1fr]">
      <ProgressTracker
        status={status}
        progress={progress}
        durationSec={durationSec}
        errorMessage={errorMessage}
      />

      {/* Info card */}
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-2xl border bg-zinc-900/80 p-10 text-center transition-colors",
          failed ? "border-red-500/40" : "border-zinc-800"
        )}
      >
        <div
          className={cn(
            "mb-5 flex h-20 w-20 items-center justify-center rounded-full",
            failed ? "bg-red-500/15" : "bg-violet-600/20"
          )}
        >
          {failed ? (
            <svg className="h-8 w-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.732 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          ) : (
            <svg className="h-8 w-8 animate-spin text-violet-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          )}
        </div>

        <p
          className={cn(
            "text-4xl font-bold tabular-nums",
            failed ? "text-red-400" : "text-white"
          )}
        >
          {failed ? "Hata" : `${progress}%`}
        </p>
        <p className="mt-1 text-sm text-zinc-500 min-h-[20px]">
          {failed
            ? "İşlemi yeniden başlatmayı deneyebilirsin"
            : etaLabel ?? "Hazırlanıyor…"}
        </p>

        {!failed && (
          <div className="mt-6 h-2 w-full max-w-xs overflow-hidden rounded-full bg-zinc-800">
            <motion.div
              className="h-full rounded-full bg-violet-500"
              animate={{ width: `${progress}%` }}
              transition={{ ease: "easeOut", duration: 0.5 }}
            />
          </div>
        )}

        <p className="mt-4 text-xs text-zinc-600">
          {failed
            ? "Yukarıdaki 'Yeniden Dene' butonunu kullanabilirsin."
            : "Sayfayı kapatabilirsin — işlem arka planda devam eder."}
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Completed view
// ---------------------------------------------------------------------------

function CompletedView({
  projectId,
  clips,
  onClipUpdate,
}: {
  projectId: string;
  clips: ClipData[];
  onClipUpdate: (clipId: string, changes: Partial<ClipData>) => void;
}) {
  if (clips.length === 0) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-12 text-center">
        <p className="text-zinc-400">Hiç klip oluşturulamadı.</p>
        <a
          href="/new"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500"
        >
          Yeni Video Yükle
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* AI Yönetmen / Serial Mode — yeni teknoloji */}
      <SerialModePanel projectId={projectId} clips={clips} />

      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white">
          {clips.length} Viral Klip
        </h2>
        <span className="text-sm text-zinc-500">Viral score&apos;a göre sıralandı</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {clips.map((clip, i) => (
          <ClipCard
            key={clip.id}
            clip={clip}
            index={i}
            onUpdate={onClipUpdate}
          />
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Failed banner
// ---------------------------------------------------------------------------

function FailedBanner({
  message,
  retrying,
  deleting,
  retryError,
  onRetry,
  onDelete,
}: {
  message: string | null;
  retrying: boolean;
  deleting: boolean;
  retryError: boolean;
  onRetry: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-2xl border border-red-500/20 bg-red-500/10 p-10 text-center">
      <div className="mb-4 flex justify-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500/20">
          <svg className="h-7 w-7 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
      </div>

      <h2 className="text-lg font-semibold text-white">İşlem Başarısız</h2>

      {message && (
        <p className="mt-2 max-w-md mx-auto text-sm text-zinc-400">{message}</p>
      )}

      {retryError && (
        <p className="mt-2 text-sm text-red-400">
          Yeniden başlatılamadı. Lütfen tekrar deneyin.
        </p>
      )}

      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          onClick={onRetry}
          disabled={retrying}
          className={cn(
            "flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-white transition",
            retrying
              ? "cursor-not-allowed bg-violet-600/50"
              : "bg-violet-600 hover:bg-violet-500"
          )}
        >
          {retrying && <Spinner />}
          Tekrar Dene
        </button>
        <button
          onClick={onDelete}
          disabled={deleting}
          className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-5 py-2.5 text-sm font-medium text-zinc-300 transition hover:bg-zinc-700 disabled:opacity-50"
        >
          {deleting && <Spinner />}
          Sil
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Micro
// ---------------------------------------------------------------------------

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Bulk download — opens a small menu with ZIP (clips + metadata) and CSV options
// ---------------------------------------------------------------------------

function BulkDownloadButton({
  projectId,
  clipCount,
}: {
  projectId: string;
  clipCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState<"zip" | "csv" | null>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (!target.closest("[data-bulk-download]")) setOpen(false);
    }
    window.addEventListener("mousedown", onClick);
    return () => window.removeEventListener("mousedown", onClick);
  }, [open]);

  function trigger(kind: "zip" | "csv") {
    setDownloading(kind);
    setOpen(false);
    // Use a hidden <a> to keep the browser's download dialog flow.
    const href =
      kind === "zip"
        ? `/api/projects/${projectId}/download-all`
        : `/api/projects/${projectId}/export-csv`;
    const a = document.createElement("a");
    a.href = href;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Reset state after a short delay — there's no reliable client signal for
    // when a streamed download finishes, so we just clear the spinner UX.
    setTimeout(() => setDownloading(null), 1500);
  }

  return (
    <div className="relative" data-bulk-download>
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={downloading !== null}
        className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white disabled:opacity-60"
      >
        {downloading ? (
          <Spinner />
        ) : (
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
        )}
        {downloading === "zip" ? "ZIP indiriliyor…" : downloading === "csv" ? "CSV indiriliyor…" : "Toplu indir"}
        {!downloading && (
          <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-64 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/50">
          <button
            type="button"
            onClick={() => trigger("zip")}
            className="flex w-full items-start gap-3 border-b border-zinc-800/80 px-3 py-3 text-left transition hover:bg-zinc-900"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400 ring-1 ring-violet-500/30">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 9.75h16.5m-16.5 4.5h16.5m-16.5 4.5h16.5M3.75 5.25h16.5" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">
                ZIP indir
              </span>
              <span className="block text-[11px] text-zinc-500">
                {clipCount} klip + metadata.csv
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => trigger("csv")}
            className="flex w-full items-start gap-3 px-3 py-3 text-left transition hover:bg-zinc-900"
          >
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30">
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-white">
                Sadece CSV
              </span>
              <span className="block text-[11px] text-zinc-500">
                Excel için metadata, video yok
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Share project — copies /share/project/[id] URL to clipboard
// ---------------------------------------------------------------------------

function ShareProjectButton({ projectId }: { projectId: string }) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    const url = `${window.location.origin}/share/project/${projectId}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const ta = document.createElement("textarea");
        ta.value = url;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
      }
      setState("copied");
    } catch {
      setState("error");
    }
  }

  return (
    <button
      onClick={copy}
      title="Tüm klipleri paylaş"
      className={
        state === "copied"
          ? "flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-medium text-emerald-300 transition"
          : state === "error"
          ? "flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-300 transition"
          : "flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
      }
    >
      {state === "copied" ? (
        <>
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
          Kopyalandı
        </>
      ) : (
        <>
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244" />
          </svg>
          {state === "error" ? "Kopyalanamadı" : "Paylaş"}
        </>
      )}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Editable title — click to rename, Enter/blur to save, Esc to cancel
// ---------------------------------------------------------------------------

function EditableTitle({
  value,
  onSave,
  saving,
  error,
}: {
  value: string | null;
  onSave: (next: string) => void;
  saving: boolean;
  error: string | null;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? "");
  const inputRef = useRef<HTMLInputElement>(null);

  // Keep draft in sync when value updates from server (e.g. polling refresh)
  useEffect(() => {
    if (!editing) setDraft(value ?? "");
  }, [value, editing]);

  // Autofocus + select on enter edit mode
  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  function commit() {
    const trimmed = draft.trim();
    if (!trimmed) {
      // Empty → revert
      setDraft(value ?? "");
      setEditing(false);
      return;
    }
    if (trimmed === (value ?? "")) {
      setEditing(false);
      return;
    }
    onSave(trimmed);
    setEditing(false);
  }

  function cancel() {
    setDraft(value ?? "");
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          maxLength={120}
          className="min-w-0 flex-1 rounded-lg border border-violet-500 bg-zinc-900 px-2 py-1 text-2xl font-bold text-white outline-none ring-2 ring-violet-500/30"
          style={{ width: `${Math.max(draft.length + 1, 8)}ch` }}
        />
        {saving && <Spinner />}
      </div>
    );
  }

  return (
    <div className="group flex items-center gap-2">
      <h1
        className="cursor-text text-2xl font-bold text-white"
        onClick={() => setEditing(true)}
        title="Yeniden adlandırmak için tıkla"
      >
        {value ?? "İsimsiz Proje"}
      </h1>
      <button
        type="button"
        onClick={() => setEditing(true)}
        title="Yeniden adlandır"
        aria-label="Yeniden adlandır"
        className="opacity-0 transition group-hover:opacity-100 focus:opacity-100"
      >
        <svg
          className="h-4 w-4 text-zinc-500 transition hover:text-zinc-200"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zM19.5 19.5h-15" />
        </svg>
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  );
}
