"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ProjectStatus } from "@prisma/client";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BatchProject {
  id: string;
  title: string | null;
  status: ProjectStatus;
  progress: number;
  _count: { clips: number };
}

export interface BatchInfo {
  id: string;
  createdAt: Date | string;
  projects: BatchProject[];
}

interface Props {
  initialBatches: BatchInfo[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TERMINAL: ProjectStatus[] = ["COMPLETED", "FAILED"];

function isTerminal(status: ProjectStatus) {
  return TERMINAL.includes(status);
}

function batchSummary(projects: BatchProject[]) {
  const total = projects.length;
  const completed = projects.filter((p) => p.status === "COMPLETED").length;
  const failed = projects.filter((p) => p.status === "FAILED").length;
  const done = completed + failed;
  const allDone = done === total;
  const overallProgress =
    total > 0 ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / total) : 0;
  return { total, completed, failed, done, allDone, overallProgress };
}

function timeAgo(date: Date | string) {
  const ms = Date.now() - new Date(date).getTime();
  const m = Math.floor(ms / 60000);
  if (m < 1) return "az önce";
  if (m < 60) return `${m} dk önce`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} sa önce`;
  return `${Math.floor(h / 24)} gün önce`;
}

const STATUS_DOT: Partial<Record<ProjectStatus, string>> = {
  UPLOADING: "bg-zinc-500",
  QUEUED: "bg-zinc-500",
  TRANSCRIBING: "bg-blue-500",
  ANALYZING: "bg-blue-500",
  CLIPPING: "bg-violet-500",
  GENERATING: "bg-violet-500",
  COMPLETED: "bg-emerald-500",
  FAILED: "bg-red-500",
};

const STATUS_LABEL: Partial<Record<ProjectStatus, string>> = {
  UPLOADING: "Yükleniyor",
  QUEUED: "Sırada",
  TRANSCRIBING: "Transkript",
  ANALYZING: "Analiz",
  CLIPPING: "Kırpılıyor",
  GENERATING: "İçerik",
  COMPLETED: "Tamamlandı",
  FAILED: "Başarısız",
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function BatchProgressSection({ initialBatches }: Props) {
  const [batches, setBatches] = useState<BatchInfo[]>(initialBatches);
  const batchesRef = useRef(batches);

  // Keep ref in sync with state
  useEffect(() => {
    batchesRef.current = batches;
  });

  // Poll every 3s while any batch has in-progress projects
  useEffect(() => {
    const poll = async () => {
      const current = batchesRef.current;
      const active = current.filter((b) =>
        b.projects.some((p) => !isTerminal(p.status))
      );
      if (active.length === 0) return;

      const results = await Promise.all(
        active.map((b) =>
          fetch(`/api/upload/batch/${b.id}/status`)
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        )
      );

      setBatches((prev) =>
        prev.map((b) => {
          const idx = active.findIndex((a) => a.id === b.id);
          if (idx === -1 || !results[idx]) return b;
          return { ...b, projects: results[idx].projects };
        })
      );
    };

    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, []); // intentionally once — uses ref

  if (batches.length === 0) return null;

  // Only show batches that still have in-progress or were recently active
  const visible = batches.filter(
    (b) => b.projects.some((p) => !isTerminal(p.status))
  );
  if (visible.length === 0) return null;

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-zinc-200">İşlemdeki Batch&apos;ler</h2>
      {visible.map((batch) => (
        <BatchCard key={batch.id} batch={batch} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// BatchCard
// ---------------------------------------------------------------------------

function BatchCard({ batch }: { batch: BatchInfo }) {
  const { total, completed, failed, done, allDone, overallProgress } =
    batchSummary(batch.projects);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-600/20">
          <svg
            className="h-4 w-4 text-violet-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={1.8}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />
          </svg>
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-zinc-200">
              {total} video batch&apos;i
            </span>
            <span className="text-xs text-zinc-600">{timeAgo(batch.createdAt)}</span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">
            {allDone
              ? `${completed} tamamlandı${failed > 0 ? `, ${failed} başarısız` : ""}`
              : `${done}/${total} tamamlandı`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Overall progress ring */}
          <ProgressRing pct={overallProgress} />
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1 text-zinc-600 hover:text-zinc-300 transition"
            aria-label="Toggle details"
          >
            <svg
              className={`h-4 w-4 transition-transform ${collapsed ? "rotate-180" : ""}`}
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mx-4 mb-1 h-0.5 overflow-hidden rounded-full bg-zinc-800">
        <div
          className="h-full rounded-full bg-violet-500 transition-all duration-500"
          style={{ width: `${overallProgress}%` }}
        />
      </div>

      {/* Project list */}
      {!collapsed && (
        <div className="border-t border-zinc-800/60 divide-y divide-zinc-800/40">
          {batch.projects.map((project) => (
            <div key={project.id} className="flex items-center gap-3 px-4 py-2.5">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT[project.status] ?? "bg-zinc-500"}`}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-zinc-300">
                  {project.title ?? "İşleniyor…"}
                </p>
                {!isTerminal(project.status) && (
                  <div className="mt-1 h-0.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-violet-500/60 transition-all duration-500"
                      style={{ width: `${project.progress}%` }}
                    />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 text-right">
                <span className="text-[11px] text-zinc-600">
                  {STATUS_LABEL[project.status]}
                </span>
                {project.status === "COMPLETED" && project._count.clips > 0 && (
                  <Link
                    href={`/project/${project.id}`}
                    className="text-[11px] text-violet-400 hover:text-violet-300 transition"
                  >
                    {project._count.clips} klip →
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tiny progress ring
// ---------------------------------------------------------------------------

function ProgressRing({ pct }: { pct: number }) {
  const r = 10;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  return (
    <svg width="28" height="28" viewBox="0 0 28 28" className="-rotate-90">
      <circle cx="14" cy="14" r={r} fill="none" stroke="#27272a" strokeWidth="2.5" />
      <circle
        cx="14"
        cy="14"
        r={r}
        fill="none"
        stroke="#8b5cf6"
        strokeWidth="2.5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
        className="transition-all duration-500"
      />
      <text
        x="14"
        y="14"
        textAnchor="middle"
        dominantBaseline="central"
        className="rotate-90 origin-center fill-zinc-300"
        style={{ fontSize: "7px", transform: "rotate(90deg)", transformOrigin: "14px 14px" }}
      >
        {pct}
      </text>
    </svg>
  );
}
