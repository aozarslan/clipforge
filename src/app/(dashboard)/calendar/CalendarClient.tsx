"use client";

/**
 * Content Calendar UI.
 *
 * Desktop: drag-and-drop month grid (7 columns). Mobile (<640px): tap-to-select
 * a clip from the rail, then tap a day cell to schedule. HTML5 drag doesn't
 * work on iOS Safari, so this manual select-then-place is the only viable
 * touch interaction. Pointer Events would be a heavier solution and degrade
 * desktop precision.
 *
 * Platform pin colors:
 *   tiktok  → cyan
 *   shorts  → red
 *   reels   → pink
 *   x       → zinc
 *   instagram → fuchsia
 *
 * Best-time suggestions: simple heuristic — Wed/Thu/Sun are highlighted as
 * "prime time" cells. Future: derive from real engagement.
 */

import { useMemo, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface CalendarClip {
  id: string;
  title: string | null;
  thumbnailKey: string | null;
  viralScore: number | null;
  duration: number;
  scheduledFor: string | null;
  scheduledPlatform: string | null;
  publishedAt: string | null;
  createdAt: string;
  projectId: string;
  projectTitle: string | null;
}

type Platform = "tiktok" | "shorts" | "reels" | "x" | "instagram";

const PLATFORM_META: Record<
  Platform,
  { label: string; pill: string; bar: string; icon: string }
> = {
  tiktok: {
    label: "TikTok",
    pill: "bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-500/40",
    bar: "bg-cyan-500",
    icon: "♪",
  },
  shorts: {
    label: "Shorts",
    pill: "bg-red-500/20 text-red-300 ring-1 ring-red-500/40",
    bar: "bg-red-500",
    icon: "▶",
  },
  reels: {
    label: "Reels",
    pill: "bg-pink-500/20 text-pink-300 ring-1 ring-pink-500/40",
    bar: "bg-pink-500",
    icon: "✦",
  },
  x: {
    label: "X",
    pill: "bg-zinc-500/20 text-zinc-300 ring-1 ring-zinc-500/40",
    bar: "bg-zinc-400",
    icon: "𝕏",
  },
  instagram: {
    label: "IG",
    pill: "bg-fuchsia-500/20 text-fuchsia-300 ring-1 ring-fuchsia-500/40",
    bar: "bg-fuchsia-500",
    icon: "◉",
  },
};

const PLATFORM_KEYS: Platform[] = [
  "tiktok",
  "shorts",
  "reels",
  "x",
  "instagram",
];

// ---------------------------------------------------------------------------
// Date helpers
// ---------------------------------------------------------------------------

function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function gridDays(viewDate: Date, weekStart: "mon" | "sun" = "mon"): Date[] {
  const first = startOfMonth(viewDate);
  const last = endOfMonth(viewDate);
  const offset = weekStart === "mon" ? (first.getDay() + 6) % 7 : first.getDay();

  const out: Date[] = [];
  for (let i = offset; i > 0; i--) {
    out.push(new Date(first.getFullYear(), first.getMonth(), 1 - i));
  }
  for (let i = 1; i <= last.getDate(); i++) {
    out.push(new Date(first.getFullYear(), first.getMonth(), i));
  }
  let i = 1;
  while (out.length < 42) {
    out.push(new Date(last.getFullYear(), last.getMonth(), last.getDate() + i));
    i++;
  }
  return out;
}

function isSameMonth(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function isPrimeTime(d: Date): boolean {
  const dow = d.getDay();
  return dow === 0 || dow === 3 || dow === 4;
}

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];
const WEEKDAYS_MON_SHORT = ["P", "S", "Ç", "P", "C", "C", "P"];
const WEEKDAYS_MON_LONG = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function CalendarClient({ initialClips }: { initialClips: CalendarClip[] }) {
  const toast = useToast();
  const [clips, setClips] = useState<CalendarClip[]>(initialClips);
  const [viewDate, setViewDate] = useState<Date>(() => new Date());
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [tapSelectedId, setTapSelectedId] = useState<string | null>(null);
  const [hoverCell, setHoverCell] = useState<string | null>(null);
  const [defaultPlatform, setDefaultPlatform] = useState<Platform>("tiktok");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [railOpen, setRailOpen] = useState(false);

  const clipsByDay = useMemo(() => {
    const map = new Map<string, CalendarClip[]>();
    for (const c of clips) {
      if (!c.scheduledFor) continue;
      const key = ymd(new Date(c.scheduledFor));
      const arr = map.get(key);
      if (arr) arr.push(c);
      else map.set(key, [c]);
    }
    return map;
  }, [clips]);

  const unscheduled = useMemo(
    () => clips.filter((c) => !c.scheduledFor),
    [clips]
  );

  const days = useMemo(() => gridDays(viewDate, "mon"), [viewDate]);
  const today = useMemo(() => new Date(), []);
  const todayKey = ymd(today);

  const goPrev = () => setViewDate((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const goNext = () => setViewDate((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const goToday = () => setViewDate(new Date());

  // ---------------------------------------------------------------------------
  // Schedule mutation
  // ---------------------------------------------------------------------------

  const scheduleClip = useCallback(
    async (clipId: string, target: Date | null, platform: Platform | null) => {
      if (busyIds.has(clipId)) return;

      const iso = target ? target.toISOString() : null;
      setBusyIds((prev) => new Set(prev).add(clipId));
      setClips((prev) =>
        prev.map((c) =>
          c.id === clipId
            ? { ...c, scheduledFor: iso, scheduledPlatform: platform }
            : c
        )
      );

      try {
        const res = await fetch(`/api/clips/${clipId}/schedule`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ scheduledFor: iso, scheduledPlatform: platform }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        if (target) toast.success("Planlandı");
      } catch {
        setClips(initialClips);
        toast.error("Planlama kaydedilemedi. Tekrar dene.");
      } finally {
        setBusyIds((prev) => {
          const n = new Set(prev);
          n.delete(clipId);
          return n;
        });
      }
    },
    [busyIds, initialClips, toast]
  );

  // ---------------------------------------------------------------------------
  // Desktop: HTML5 drag handlers
  // ---------------------------------------------------------------------------

  const handleDragStart = (e: React.DragEvent, clipId: string) => {
    e.dataTransfer.setData("text/plain", clipId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingId(clipId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setHoverCell(null);
  };

  const handleCellDragOver = (e: React.DragEvent, dayKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setHoverCell(dayKey);
  };

  const handleCellDragLeave = (dayKey: string) => {
    setHoverCell((prev) => (prev === dayKey ? null : prev));
  };

  const handleCellDrop = (e: React.DragEvent, day: Date) => {
    e.preventDefault();
    const clipId = e.dataTransfer.getData("text/plain");
    setHoverCell(null);
    setDraggingId(null);
    if (!clipId) return;
    const target = new Date(day);
    target.setHours(9, 0, 0, 0);
    scheduleClip(clipId, target, defaultPlatform);
  };

  const handleUnscheduleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const clipId = e.dataTransfer.getData("text/plain");
    setHoverCell(null);
    setDraggingId(null);
    if (!clipId) return;
    scheduleClip(clipId, null, null);
  };

  // ---------------------------------------------------------------------------
  // Mobile: tap-to-select then tap day
  // ---------------------------------------------------------------------------

  function handleClipTap(clipId: string) {
    setTapSelectedId((prev) => (prev === clipId ? null : clipId));
  }

  function handleCellTap(day: Date) {
    if (!tapSelectedId) return;
    const target = new Date(day);
    target.setHours(9, 0, 0, 0);
    scheduleClip(tapSelectedId, target, defaultPlatform);
    setTapSelectedId(null);
    setRailOpen(false);
  }

  // ---------------------------------------------------------------------------
  // Stats
  // ---------------------------------------------------------------------------

  const monthStats = useMemo(() => {
    const monthKey = `${viewDate.getFullYear()}-${String(viewDate.getMonth() + 1).padStart(2, "0")}`;
    let scheduled = 0;
    let published = 0;
    for (const c of clips) {
      if (c.scheduledFor && c.scheduledFor.startsWith(monthKey)) scheduled++;
      if (c.publishedAt && c.publishedAt.startsWith(monthKey)) published++;
    }
    return { scheduled, published, unscheduled: unscheduled.length };
  }, [clips, viewDate, unscheduled.length]);

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-24 h-72 w-72 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 h-72 w-72 rounded-full bg-pink-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        {/* Hero */}
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2 sm:space-y-3"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
            </span>
            İçerik Takvimi
          </div>
          <h1 className="bg-gradient-to-r from-white via-violet-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
            Bir ay için viral plan kur
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            <span className="hidden sm:inline">
              Hazır kliplerini sürükle, takvime bırak.
            </span>
            <span className="sm:hidden">Klibe dokun, sonra güne dokun.</span>{" "}
            AI&apos;ın işaret ettiği prime-time günlerde otomatik renklendirme yapıyoruz.
          </p>
        </motion.header>

        {/* Toolbar */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="flex flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-3 backdrop-blur sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4"
        >
          {/* Month nav */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={goPrev}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white"
              aria-label="Önceki ay"
            >
              ←
            </button>
            <h2 className="min-w-[8rem] flex-1 text-center text-base font-bold text-white sm:min-w-[10rem] sm:flex-none sm:text-lg">
              {MONTH_NAMES[viewDate.getMonth()]} {viewDate.getFullYear()}
            </h2>
            <button
              type="button"
              onClick={goNext}
              className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white"
              aria-label="Sonraki ay"
            >
              →
            </button>
            <button
              type="button"
              onClick={goToday}
              className="ml-1 rounded-lg bg-violet-600/15 px-2.5 py-1.5 text-xs font-semibold text-violet-300 ring-1 ring-violet-500/30 transition active:scale-95 hover:bg-violet-600/25"
            >
              Bugün
            </button>
          </div>

          {/* Platform + Stats row (mobile stacks) */}
          <div className="flex flex-wrap items-center justify-between gap-3 sm:contents">
            <div className="flex items-center gap-1.5">
              <span className="hidden text-[10px] font-semibold uppercase tracking-widest text-zinc-500 sm:inline">
                Platform
              </span>
              <div className="flex gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-0.5">
                {PLATFORM_KEYS.map((p) => {
                  const meta = PLATFORM_META[p];
                  const active = defaultPlatform === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDefaultPlatform(p)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-bold transition active:scale-90",
                        active
                          ? meta.pill
                          : "text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                      )}
                      title={meta.label}
                    >
                      {meta.icon}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs sm:gap-4">
              <Stat label="Plan" value={monthStats.scheduled} accent="violet" />
              <Stat label="Yayın" value={monthStats.published} accent="emerald" />
              <Stat label="Bekle" value={monthStats.unscheduled} accent="zinc" />
            </div>
          </div>
        </motion.div>

        {/* Mobile: floating "open unscheduled rail" button */}
        <button
          type="button"
          onClick={() => setRailOpen(true)}
          className="fixed bottom-4 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-white shadow-xl shadow-violet-500/40 ring-2 ring-violet-500/30 transition active:scale-90 lg:hidden"
          aria-label={`Bekleyen kliplerini aç (${unscheduled.length})`}
        >
          <svg
            className="h-5 w-5"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.4}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
            />
          </svg>
          {unscheduled.length > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-black text-zinc-950">
              {unscheduled.length}
            </span>
          )}
        </button>

        {/* Tap-select hint banner */}
        <AnimatePresence>
          {tapSelectedId && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="sticky top-2 z-20 mx-auto flex max-w-md items-center gap-2 rounded-full border border-violet-500/40 bg-zinc-900/95 px-3 py-1.5 text-[11px] shadow-lg shadow-violet-500/20 backdrop-blur lg:hidden"
            >
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-violet-500" />
              </span>
              <span className="flex-1 truncate text-zinc-200">
                Klip seçili — bir güne dokun
              </span>
              <button
                type="button"
                onClick={() => setTapSelectedId(null)}
                className="rounded-full px-1 text-zinc-400 hover:text-white"
                aria-label="İptal"
              >
                ✕
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main split */}
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          {/* Unscheduled rail — desktop fixed, mobile drawer */}
          <Rail
            mobileOpen={railOpen}
            onCloseMobile={() => setRailOpen(false)}
            unscheduled={unscheduled}
            draggingId={draggingId}
            tapSelectedId={tapSelectedId}
            busyIds={busyIds}
            isDropTarget={hoverCell === "__unscheduled__"}
            onClipTap={handleClipTap}
            onClipDragStart={handleDragStart}
            onClipDragEnd={handleDragEnd}
            onDragOver={(e) => {
              e.preventDefault();
              setHoverCell("__unscheduled__");
            }}
            onDragLeave={() =>
              setHoverCell((p) => (p === "__unscheduled__" ? null : p))
            }
            onDrop={handleUnscheduleDrop}
          />

          {/* Calendar grid */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/30 backdrop-blur"
          >
            {/* Weekday header */}
            <div className="grid grid-cols-7 border-b border-zinc-800 bg-zinc-950/60">
              {WEEKDAYS_MON_LONG.map((wd, i) => (
                <div
                  key={wd}
                  className={cn(
                    "px-1 py-2 text-center text-[9px] font-bold uppercase tracking-widest sm:px-2 sm:text-[10px]",
                    i >= 5 ? "text-pink-400/70" : "text-zinc-500"
                  )}
                >
                  <span className="sm:hidden">{WEEKDAYS_MON_SHORT[i]}</span>
                  <span className="hidden sm:inline">{wd}</span>
                </div>
              ))}
            </div>
            {/* Day cells */}
            <div className="grid grid-cols-7">
              {days.map((d, idx) => {
                const key = ymd(d);
                const cellClips = clipsByDay.get(key) ?? [];
                const isToday = key === todayKey;
                const inMonth = isSameMonth(d, viewDate);
                const isPrime = isPrimeTime(d);
                const isHover = hoverCell === key;
                const isTapTarget = tapSelectedId !== null;
                return (
                  <motion.div
                    key={key}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.25, delay: idx * 0.005 }}
                    onDragOver={(e) => handleCellDragOver(e, key)}
                    onDragLeave={() => handleCellDragLeave(key)}
                    onDrop={(e) => handleCellDrop(e, d)}
                    onClick={() => handleCellTap(d)}
                    className={cn(
                      "group relative min-h-[68px] border-b border-r border-zinc-800/80 p-1 transition sm:min-h-[110px] sm:p-1.5",
                      inMonth ? "bg-zinc-950/40" : "bg-zinc-950/10",
                      isHover &&
                        "bg-violet-500/10 ring-2 ring-inset ring-violet-500/50",
                      isToday && "bg-violet-500/[0.06]",
                      isTapTarget &&
                        inMonth &&
                        "cursor-pointer ring-1 ring-inset ring-violet-500/20 hover:bg-violet-500/[0.08] active:bg-violet-500/15"
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span
                        className={cn(
                          "inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums sm:h-5 sm:min-w-5",
                          isToday
                            ? "bg-violet-600 text-white shadow shadow-violet-500/40"
                            : inMonth
                            ? "text-zinc-300"
                            : "text-zinc-700"
                        )}
                      >
                        {d.getDate()}
                      </span>
                      {isPrime && inMonth && (
                        <span
                          className="rounded-full bg-amber-500/15 px-0.5 text-[7px] font-bold uppercase tracking-widest text-amber-400 sm:px-1 sm:text-[8px]"
                          title="Prime time önerisi"
                        >
                          🔥
                        </span>
                      )}
                    </div>
                    <div className="space-y-0.5 sm:space-y-1">
                      <AnimatePresence initial={false}>
                        {cellClips.slice(0, 3).map((c) => (
                          <ScheduledChip
                            key={c.id}
                            clip={c}
                            isDragging={draggingId === c.id}
                            isBusy={busyIds.has(c.id)}
                            onDragStart={(e) => handleDragStart(e, c.id)}
                            onDragEnd={handleDragEnd}
                            onClear={() => scheduleClip(c.id, null, null)}
                          />
                        ))}
                      </AnimatePresence>
                      {cellClips.length > 3 && (
                        <span className="block text-[8px] font-bold text-zinc-500 sm:text-[9px]">
                          +{cellClips.length - 3}
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-800/50 bg-zinc-900/30 px-3 py-2 text-[10px] text-zinc-500 sm:gap-3 sm:px-4 sm:py-2.5 sm:text-[11px]">
          <span className="font-semibold text-zinc-400">Platform:</span>
          {PLATFORM_KEYS.map((p) => (
            <span key={p} className="inline-flex items-center gap-1 sm:gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", PLATFORM_META[p].bar)} />
              <span className="hidden sm:inline">{PLATFORM_META[p].label}</span>
              <span className="sm:hidden">{PLATFORM_META[p].icon}</span>
            </span>
          ))}
          <span className="ml-auto inline-flex items-center gap-1">
            <span className="text-amber-400">🔥</span>
            <span className="hidden sm:inline">= AI prime-time</span>
            <span className="sm:hidden">prime</span>
          </span>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Rail — desktop sidebar + mobile drawer (single component, two layouts)
// ---------------------------------------------------------------------------

function Rail(props: {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  unscheduled: CalendarClip[];
  draggingId: string | null;
  tapSelectedId: string | null;
  busyIds: Set<string>;
  isDropTarget: boolean;
  onClipTap: (id: string) => void;
  onClipDragStart: (e: React.DragEvent, id: string) => void;
  onClipDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (e: React.DragEvent) => void;
}) {
  const body = (
    <>
      <div className="mb-2 flex items-center justify-between px-1">
        <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">
          Bekleyen Klipler
        </h3>
        <span className="rounded-full bg-zinc-800 px-1.5 py-0.5 text-[10px] font-bold text-zinc-400">
          {props.unscheduled.length}
        </span>
      </div>

      {props.unscheduled.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 px-3 py-6 text-center">
          <p className="text-xs text-zinc-500">Hepsi planlandı. 🎉</p>
        </div>
      ) : (
        <div className="max-h-[70vh] space-y-1.5 overflow-y-auto pr-1">
          {props.unscheduled.map((c) => (
            <ClipCard
              key={c.id}
              clip={c}
              isDragging={props.draggingId === c.id}
              isSelected={props.tapSelectedId === c.id}
              isBusy={props.busyIds.has(c.id)}
              onTap={() => props.onClipTap(c.id)}
              onDragStart={(e) => props.onClipDragStart(e, c.id)}
              onDragEnd={props.onClipDragEnd}
            />
          ))}
        </div>
      )}

      <div className="mt-3 rounded-xl bg-zinc-900/60 px-3 py-2 text-[11px] text-zinc-500">
        💡 <span className="hidden sm:inline">Sürükle</span>
        <span className="sm:hidden">Klibe dokun, sonra güne dokun</span>
        <span className="hidden sm:inline"> — varsayılan 09:00&apos;a planlanır.</span>
      </div>
    </>
  );

  return (
    <>
      {/* Desktop static */}
      <aside
        onDragOver={props.onDragOver}
        onDragLeave={props.onDragLeave}
        onDrop={props.onDrop}
        className={cn(
          "hidden self-start rounded-2xl border bg-zinc-900/40 p-3 transition lg:block",
          props.isDropTarget
            ? "border-violet-500/60 bg-violet-500/5"
            : "border-zinc-800"
        )}
      >
        {body}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {props.mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={props.onCloseMobile}
              className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="fixed inset-y-0 right-0 z-50 w-80 max-w-[88vw] overflow-y-auto border-l border-zinc-800 bg-zinc-950 p-3 lg:hidden"
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Bekleyen Klipler</h2>
                <button
                  type="button"
                  onClick={props.onCloseMobile}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-400 hover:text-white"
                  aria-label="Kapat"
                >
                  ✕
                </button>
              </div>
              {body}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number;
  accent: "violet" | "emerald" | "zinc";
}) {
  const accentCls =
    accent === "violet"
      ? "text-violet-300"
      : accent === "emerald"
      ? "text-emerald-300"
      : "text-zinc-300";
  return (
    <div className="flex items-baseline gap-1 sm:gap-1.5">
      <span className={cn("text-base font-black tabular-nums sm:text-lg", accentCls)}>
        {value}
      </span>
      <span className="text-[9px] uppercase tracking-widest text-zinc-500 sm:text-[10px]">
        {label}
      </span>
    </div>
  );
}

function ClipCard({
  clip,
  isDragging,
  isSelected,
  isBusy,
  onTap,
  onDragStart,
  onDragEnd,
}: {
  clip: CalendarClip;
  isDragging: boolean;
  isSelected: boolean;
  isBusy: boolean;
  onTap: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
}) {
  const score = clip.viralScore ?? 0;
  return (
    <button
      type="button"
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onTap}
      className={cn(
        "group relative block w-full cursor-grab rounded-xl border p-2 text-left transition active:cursor-grabbing active:scale-[0.98]",
        isSelected
          ? "border-violet-500 bg-violet-500/15 shadow-lg shadow-violet-500/20 ring-1 ring-violet-500/30"
          : isDragging
          ? "border-violet-500/60 bg-zinc-900/70 opacity-50"
          : "border-zinc-800 bg-zinc-900/70 hover:border-violet-500/40 hover:bg-zinc-900",
        isBusy && "pointer-events-none opacity-50"
      )}
      title={isSelected ? "Bir güne dokun" : "Seç veya sürükle"}
    >
      <div className="flex items-start gap-2">
        <div
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-black",
            score >= 80
              ? "bg-gradient-to-br from-violet-500 to-pink-500 text-white"
              : score >= 60
              ? "bg-amber-500/20 text-amber-300"
              : "bg-zinc-800 text-zinc-400"
          )}
        >
          {score || "?"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-xs font-semibold text-zinc-200">
            {clip.title || "Başlıksız klip"}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-zinc-500">
            {clip.projectTitle || "Proje"} · {Math.round(clip.duration)}s
          </p>
        </div>
      </div>
      {isSelected && (
        <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-violet-500 text-[10px] font-black text-white">
          ✓
        </span>
      )}
    </button>
  );
}

function ScheduledChip({
  clip,
  isDragging,
  isBusy,
  onDragStart,
  onDragEnd,
  onClear,
}: {
  clip: CalendarClip;
  isDragging: boolean;
  isBusy: boolean;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  onClear: () => void;
}) {
  const platform = (clip.scheduledPlatform as Platform | null) ?? "tiktok";
  const meta = PLATFORM_META[platform] ?? PLATFORM_META.tiktok;
  const score = clip.viralScore ?? 0;
  const time = clip.scheduledFor
    ? new Date(clip.scheduledFor).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "group/chip relative cursor-grab overflow-hidden rounded-md bg-zinc-900/80 px-1 py-0.5 ring-1 ring-zinc-800 transition active:cursor-grabbing sm:px-1.5 sm:py-1",
        clip.publishedAt && "opacity-60 ring-emerald-500/30",
        isBusy && "pointer-events-none"
      )}
      title={`${meta.label} · ${time} · viral ${score}`}
    >
      <motion.div
        layout
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: isDragging ? 0.4 : 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.15 }}
        className="pointer-events-none"
      >
        <div className={cn("absolute inset-y-0 left-0 w-0.5", meta.bar)} />
        <div className="flex items-center gap-1 pl-1 sm:pl-1.5">
          <span className="hidden text-[9px] font-bold text-zinc-500 sm:inline">
            {time}
          </span>
          <span className="truncate text-[9px] font-semibold text-zinc-200 sm:text-[10px]">
            {clip.title || "Klip"}
          </span>
        </div>
      </motion.div>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClear();
        }}
        className="absolute right-0.5 top-0.5 hidden h-3.5 w-3.5 items-center justify-center rounded-full bg-zinc-800 text-[9px] text-zinc-400 hover:bg-red-500 hover:text-white group-hover/chip:flex"
        title="Planlamayı kaldır"
        aria-label="Planlamayı kaldır"
      >
        ×
      </button>
    </div>
  );
}
