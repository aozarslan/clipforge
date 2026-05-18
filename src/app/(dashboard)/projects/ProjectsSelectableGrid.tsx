"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import ProjectCard, { type ProjectCardProject } from "@/components/project/ProjectCard";

interface Props {
  projects: ProjectCardProject[];
}

/**
 * Grid of projects with optional multi-select mode for bulk operations.
 *
 * Default mode: cards are normal Links — clicking opens the project.
 * Select mode (toggled by "Toplu seç" button or by clicking a checkbox):
 *   - Each card gets an absolute-positioned overlay that swallows clicks and
 *     toggles selection instead of navigating.
 *   - Floating bottom bar shows count, "Tümünü seç", "İptal", and "Sil".
 */
type SchedulePlatform = "tiktok" | "shorts" | "reels" | "x" | "instagram";

export default function ProjectsSelectableGrid({ projects }: Props) {
  const router = useRouter();
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleResult, setScheduleResult] = useState<string | null>(null);
  const [scheduleStart, setScheduleStart] = useState(
    () => new Date().toISOString().slice(0, 10)
  );
  const [scheduleHour, setScheduleHour] = useState(9);
  const [scheduleInterval, setScheduleInterval] = useState(1);
  const [schedulePlatform, setSchedulePlatform] = useState<SchedulePlatform>("tiktok");
  const [error, setError] = useState<string | null>(null);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function enterSelectMode(initialId?: string) {
    setSelectMode(true);
    if (initialId) {
      setSelected(new Set([initialId]));
    }
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelected(new Set());
    setConfirming(false);
    setError(null);
    setScheduleOpen(false);
    setScheduleResult(null);
  }

  async function handleExport() {
    if (selected.size === 0 || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams({ ids: Array.from(selected).join(",") });
      const res = await fetch(`/api/projects/bulk-export?${params.toString()}`);
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(txt || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `clipforge_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export başarısız");
    } finally {
      setExporting(false);
    }
  }

  async function handleSchedule() {
    if (selected.size === 0 || scheduling) return;
    setScheduling(true);
    setError(null);
    setScheduleResult(null);
    try {
      const res = await fetch("/api/projects/bulk-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectIds: Array.from(selected),
          startDate: scheduleStart,
          hour: scheduleHour,
          intervalDays: scheduleInterval,
          platform: schedulePlatform,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Planlama başarısız");
      setScheduleResult(`${data.data.scheduled} klip planlandı`);
      router.refresh();
      // Auto-close the picker after 2s
      setTimeout(() => setScheduleOpen(false), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Planlama başarısız");
    } finally {
      setScheduling(false);
    }
  }

  function selectAll() {
    setSelected(new Set(projects.map((p) => p.id)));
  }

  async function handleDelete() {
    if (selected.size === 0) return;
    if (!confirming) {
      setConfirming(true);
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      const res = await fetch("/api/projects/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selected) }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Silme başarısız");
      exitSelectMode();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Silme başarısız");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="relative">
      {/* Mode toggle (top-right of grid) */}
      <div className="mb-3 flex items-center justify-end">
        {!selectMode ? (
          <button
            type="button"
            onClick={() => enterSelectMode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
            </svg>
            Toplu seç
          </button>
        ) : (
          <button
            type="button"
            onClick={exitSelectMode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
          >
            İptal
          </button>
        )}
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {projects.map((project) => {
          const isSelected = selected.has(project.id);
          return (
            <div key={project.id} className="relative">
              <ProjectCard project={project} />
              {selectMode && (
                <button
                  type="button"
                  aria-label={isSelected ? "Seçimi kaldır" : "Seç"}
                  onClick={() => toggle(project.id)}
                  className={
                    "absolute inset-0 z-10 flex items-start justify-end rounded-xl p-2 transition " +
                    (isSelected
                      ? "bg-violet-500/15 ring-2 ring-violet-500"
                      : "bg-black/0 hover:bg-black/20")
                  }
                >
                  <span
                    className={
                      "flex h-6 w-6 items-center justify-center rounded-md border-2 transition " +
                      (isSelected
                        ? "border-violet-500 bg-violet-600 text-white"
                        : "border-zinc-600 bg-black/50 text-transparent backdrop-blur")
                    }
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating action bar */}
      <AnimatePresence>
        {selectMode && selected.size > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="fixed inset-x-0 bottom-6 z-40 flex flex-col items-center gap-2 px-4"
          >
            {/* Schedule popover */}
            <AnimatePresence>
              {scheduleOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 10, scale: 0.96 }}
                  transition={{ duration: 0.15 }}
                  className="grid w-full max-w-md gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl shadow-black/50 backdrop-blur sm:grid-cols-2"
                >
                  <div className="sm:col-span-2 flex items-start gap-2">
                    <span className="text-lg">🗓️</span>
                    <div>
                      <p className="text-xs font-bold text-white">Toplu Planla</p>
                      <p className="text-[10px] text-zinc-500">
                        Tüm seçili projelerin hazır klipleri sırayla planlanır.
                        En yüksek viral skorlu klip en başa gelir.
                      </p>
                    </div>
                  </div>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Başlangıç günü
                    </span>
                    <input
                      type="date"
                      value={scheduleStart}
                      onChange={(e) => setScheduleStart(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Saat (24h)
                    </span>
                    <select
                      value={scheduleHour}
                      onChange={(e) => setScheduleHour(Number(e.target.value))}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    >
                      {Array.from({ length: 24 }, (_, i) => (
                        <option key={i} value={i}>
                          {String(i).padStart(2, "0")}:00
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Aralık (gün)
                    </span>
                    <select
                      value={scheduleInterval}
                      onChange={(e) => setScheduleInterval(Number(e.target.value))}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                        <option key={n} value={n}>
                          {n} gün
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                      Platform
                    </span>
                    <select
                      value={schedulePlatform}
                      onChange={(e) =>
                        setSchedulePlatform(e.target.value as SchedulePlatform)
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-xs text-zinc-200 focus:border-violet-500 focus:outline-none"
                    >
                      <option value="tiktok">TikTok</option>
                      <option value="shorts">YouTube Shorts</option>
                      <option value="reels">Instagram Reels</option>
                      <option value="x">X / Twitter</option>
                      <option value="instagram">Instagram (feed)</option>
                    </select>
                  </label>
                  <div className="sm:col-span-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setScheduleOpen(false)}
                      className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
                    >
                      Kapat
                    </button>
                    <button
                      type="button"
                      onClick={handleSchedule}
                      disabled={scheduling}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500 disabled:opacity-50"
                    >
                      {scheduling ? <Spinner /> : null}
                      Planla
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/95 px-3 py-2.5 shadow-2xl shadow-black/50 backdrop-blur sm:max-w-none sm:flex-nowrap sm:gap-3 sm:px-4 sm:py-3">
              <span className="text-xs font-semibold text-white sm:text-sm">
                {selected.size} seçildi
              </span>
              <span className="hidden h-5 w-px bg-zinc-800 sm:block" />
              <button
                type="button"
                onClick={selectAll}
                disabled={deleting}
                className="text-[11px] font-medium text-zinc-400 transition active:scale-95 hover:text-white disabled:opacity-50 sm:text-xs"
              >
                Tümü
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                disabled={deleting}
                className="text-[11px] font-medium text-zinc-400 transition active:scale-95 hover:text-white disabled:opacity-50 sm:text-xs"
              >
                Temizle
              </button>
              <span className="hidden h-5 w-px bg-zinc-800 sm:block" />
              {/* Schedule */}
              <button
                type="button"
                onClick={() => setScheduleOpen((v) => !v)}
                disabled={scheduling}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 transition active:scale-95 hover:bg-violet-500/20 disabled:opacity-50 sm:px-3 sm:text-xs"
              >
                {scheduling ? (
                  <Spinner />
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                  </svg>
                )}
                Planla
              </button>
              {/* Export */}
              <button
                type="button"
                onClick={handleExport}
                disabled={exporting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/60 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 transition active:scale-95 hover:bg-zinc-700 disabled:opacity-50 sm:px-3 sm:text-xs"
              >
                {exporting ? (
                  <Spinner />
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                  </svg>
                )}
                CSV
              </button>
              <span className="hidden h-5 w-px bg-zinc-800 sm:block" />
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className={
                  "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition active:scale-95 sm:px-3 sm:text-xs " +
                  (confirming
                    ? "bg-red-600 text-white hover:bg-red-500"
                    : "border border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20")
                }
              >
                {deleting ? (
                  <Spinner />
                ) : (
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                  </svg>
                )}
                {confirming ? "Emin? Sil" : "Sil"}
              </button>
              {error && (
                <span className="w-full text-center text-[11px] text-red-400 sm:w-auto sm:text-xs">
                  {error}
                </span>
              )}
              {scheduleResult && !error && (
                <span className="w-full text-center text-[11px] text-emerald-400 sm:w-auto sm:text-xs">
                  {scheduleResult}
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Spinner() {
  return (
    <svg className="h-3.5 w-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}
