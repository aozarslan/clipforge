import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { ProjectStatus, Prisma } from "@prisma/client";
import {
  STATUS_BUCKETS,
  bucketLabel,
  type StatusBucket,
} from "@/components/project/projectStatus";
import ProjectsSelectableGrid from "./ProjectsSelectableGrid";
import { computeMultiProjectHealth } from "@/lib/project-health";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const PAGE_SIZE = 24;
const BUCKETS: StatusBucket[] = ["all", "processing", "completed", "failed"];

interface SearchParams {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
}

/** Coerce a string|string[]|undefined search param to a single string. */
function single(v: string | string[] | undefined): string | undefined {
  if (!v) return undefined;
  return Array.isArray(v) ? v[0] : v;
}

function parseBucket(raw: string | undefined): StatusBucket {
  if (raw && raw in STATUS_BUCKETS) return raw as StatusBucket;
  return "all";
}

function parsePage(raw: string | undefined): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(Math.floor(n), 9999);
}

/** Build a `?…` query string for a navigation Link. */
function buildHref(opts: { q?: string; status?: StatusBucket; page?: number }): string {
  const params = new URLSearchParams();
  if (opts.q) params.set("q", opts.q);
  if (opts.status && opts.status !== "all") params.set("status", opts.status);
  if (opts.page && opts.page > 1) params.set("page", String(opts.page));
  const s = params.toString();
  return s ? `/projects?${s}` : "/projects";
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const user = await requireAuth();
  const params = await searchParams;
  const q = single(params.q)?.trim() ?? "";
  const bucket = parseBucket(single(params.status));
  const page = parsePage(single(params.page));

  // Build Prisma where clause
  const statusFilter = STATUS_BUCKETS[bucket];
  const where: Prisma.ProjectWhereInput = {
    userId: user.id,
    ...(statusFilter && { status: { in: statusFilter as unknown as ProjectStatus[] } }),
    ...(q && {
      title: { contains: q, mode: "insensitive" as const },
    }),
  };

  const [totalCount, projects] = await Promise.all([
    prisma.project.count({ where }),
    prisma.project.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      select: {
        id: true,
        title: true,
        status: true,
        duration: true,
        createdAt: true,
        _count: { select: { clips: true } },
        clips: {
          take: 1,
          where: { thumbnailKey: { not: null } },
          select: { thumbnailKey: true },
          orderBy: { viralScore: "desc" },
        },
      },
    }),
  ]);

  // Health scores for each visible project — batched so it's N parallel DB
  // queries instead of N×6 (each computeProjectHealth is one query).
  const healthMap = await computeMultiProjectHealth(projects.map((p) => p.id));
  const projectsWithHealth = projects.map((p) => {
    const h = healthMap.get(p.id);
    return {
      ...p,
      healthScore: h?.score ?? null,
      healthBand: h?.band ?? null,
    };
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <div className="flex items-end justify-between gap-3">
          <h1 className="text-xl font-bold text-white">Tüm Projeler</h1>
          <Link
            href="/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white shadow shadow-violet-500/20 transition hover:bg-violet-500"
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
            </svg>
            Yeni Proje
          </Link>
        </div>
        <p className="text-sm text-zinc-500">
          {totalCount > 0
            ? `${totalCount} proje${q ? ` — "${q}" sonuçları` : ""}`
            : "Henüz proje yok"}
        </p>
      </div>

      {/* Filters: search + status chips */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Search form (GET so it's bookmarkable) */}
        <form method="GET" action="/projects" className="relative w-full sm:max-w-xs">
          {bucket !== "all" && <input type="hidden" name="status" value={bucket} />}
          <svg
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
          </svg>
          <input
            type="text"
            name="q"
            defaultValue={q}
            placeholder="Başlık ara…"
            className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-9 pr-3 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
          />
        </form>

        {/* Status filter chips */}
        <div className="flex flex-wrap gap-1.5">
          {BUCKETS.map((b) => {
            const active = bucket === b;
            return (
              <Link
                key={b}
                href={buildHref({ q: q || undefined, status: b, page: 1 })}
                className={
                  active
                    ? "rounded-full bg-violet-600 px-3 py-1.5 text-xs font-medium text-white"
                    : "rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
                }
              >
                {bucketLabel(b)}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Grid or empty state */}
      {projects.length === 0 ? (
        <EmptyResult q={q} bucket={bucket} />
      ) : (
        <ProjectsSelectableGrid projects={projectsWithHealth} />
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
          <p className="text-xs text-zinc-500">
            Sayfa {page} / {totalPages}
          </p>
          <div className="flex gap-2">
            {hasPrev ? (
              <Link
                href={buildHref({ q: q || undefined, status: bucket, page: page - 1 })}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
              >
                ← Önceki
              </Link>
            ) : (
              <span className="cursor-not-allowed rounded-lg border border-zinc-800/50 bg-zinc-900/30 px-3 py-1.5 text-xs font-medium text-zinc-700">
                ← Önceki
              </span>
            )}
            {hasNext ? (
              <Link
                href={buildHref({ q: q || undefined, status: bucket, page: page + 1 })}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-white"
              >
                Sonraki →
              </Link>
            ) : (
              <span className="cursor-not-allowed rounded-lg border border-zinc-800/50 bg-zinc-900/30 px-3 py-1.5 text-xs font-medium text-zinc-700">
                Sonraki →
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty result state
// ---------------------------------------------------------------------------

function EmptyResult({ q, bucket }: { q: string; bucket: StatusBucket }) {
  const filtered = q || bucket !== "all";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 px-6 py-12 text-center">
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-800/80">
        <span className="text-xl">{filtered ? "🔍" : "🎬"}</span>
      </div>
      <h3 className="mb-2 text-sm font-semibold text-zinc-200">
        {filtered ? "Sonuç bulunamadı" : "Henüz proje oluşturmadın"}
      </h3>
      <p className="mx-auto mb-5 max-w-sm text-xs text-zinc-500">
        {filtered
          ? "Farklı bir arama veya filtre dene."
          : "İlk videonu yükleyerek başla — AI saniyeler içinde viral klipler üretir."}
      </p>
      {filtered ? (
        <Link
          href="/projects"
          className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
        >
          Filtreyi temizle
        </Link>
      ) : (
        <Link
          href="/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white shadow shadow-violet-500/20 hover:bg-violet-500"
        >
          Yeni Proje Oluştur →
        </Link>
      )}
    </div>
  );
}
