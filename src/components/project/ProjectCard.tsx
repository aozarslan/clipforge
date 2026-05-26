import Link from "next/link";
import type { ProjectStatus } from "@prisma/client";
import { formatDuration } from "@/lib/utils";
import { STATUS_LABEL, STATUS_DOT } from "./projectStatus";

export interface ProjectCardProject {
  id: string;
  title: string | null;
  status: ProjectStatus;
  duration: number | null;
  createdAt: Date;
  _count: { clips: number };
  clips: { thumbnailKey: string | null }[];
  /** Optional Project Health Score (0-100). Computed on the server. */
  healthScore?: number | null;
  /** Health band — drives badge color */
  healthBand?: "excellent" | "good" | "needs_work" | "poor" | "empty" | null;
}

interface Props {
  project: ProjectCardProject;
}

/**
 * Health badge — small chip in the project card corner. Colour-coded per band.
 * Empty band → no badge (avoids visual noise for brand-new projects).
 */
function HealthBadge({
  score,
  band,
}: {
  score: number;
  band: NonNullable<ProjectCardProject["healthBand"]>;
}) {
  if (band === "empty") return null;
  const cls =
    band === "excellent"
      ? "bg-emerald-500/15 text-emerald-300 ring-emerald-500/40"
      : band === "good"
      ? "bg-violet-500/15 text-violet-300 ring-violet-500/40"
      : band === "needs_work"
      ? "bg-amber-500/15 text-amber-300 ring-amber-500/40"
      : "bg-red-500/15 text-red-300 ring-red-500/40";
  const emoji =
    band === "excellent"
      ? "🚀"
      : band === "good"
      ? "✓"
      : band === "needs_work"
      ? "⚠"
      : "🚨";
  return (
    <span
      className={`absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ring-1 backdrop-blur ${cls}`}
      title={`Health Score ${score} / 100`}
    >
      <span>{emoji}</span>
      <span>{score}</span>
    </span>
  );
}

/**
 * Inline relative-time formatter (no i18n lib dep).
 * "Şimdi", "5 dk önce", "3 sa önce", "2 g önce", or Turkish locale date.
 */
function timeAgo(date: Date): string {
  const diffMs = Date.now() - new Date(date).getTime();
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return "Şimdi";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} dk önce`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} sa önce`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day} g önce`;
  return new Date(date).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}

export default function ProjectCard({ project }: Props) {
  const thumb = project.clips[0]?.thumbnailKey;

  return (
    <Link
      href={`/project/${project.id}`}
      className="group flex flex-col overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/50 transition hover:border-zinc-700 hover:bg-zinc-900"
    >
      {/* Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden bg-zinc-800">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={`/api/r2-proxy?key=${encodeURIComponent(thumb)}`}
            alt={project.title ?? "Proje"}
            className="h-full w-full object-cover transition group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <svg className="h-8 w-8 text-zinc-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9A2.25 2.25 0 0013.5 5.25h-9A2.25 2.25 0 002.25 7.5v9A2.25 2.25 0 004.5 18.75z"
              />
            </svg>
          </div>
        )}
        {/* Duration badge */}
        {project.duration ? (
          <span className="absolute bottom-2 right-2 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
            {formatDuration(project.duration)}
          </span>
        ) : null}
        {/* Health badge — corner pill */}
        {typeof project.healthScore === "number" && project.healthBand && (
          <HealthBadge score={project.healthScore} band={project.healthBand} />
        )}
      </div>

      {/* Info */}
      <div className="flex flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-sm font-medium text-zinc-200 group-hover:text-white">
          {project.title ?? "İsimsiz Proje"}
        </p>
        <div className="mt-auto flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[project.status]}`} />
            <span className="text-[11px] text-zinc-500">{STATUS_LABEL[project.status]}</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-zinc-600">
            {project._count.clips > 0 && <span>{project._count.clips} klip</span>}
            <span>{timeAgo(project.createdAt)}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
