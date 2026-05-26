import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import BatchProgressSection from "./BatchProgressSection";
import OnboardingModal from "@/components/onboarding/OnboardingModal";
import ProjectCard from "@/components/project/ProjectCard";
import QuickActions from "./QuickActions";
import TipsCarousel from "./TipsCarousel";
import ActivityFeed from "@/components/dashboard/ActivityFeed";
import InsightsWidget from "@/components/dashboard/InsightsWidget";

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-400">
          {icon}
        </span>
      </div>
      <p className="text-2xl font-bold tabular-nums text-white">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-zinc-600">{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyState() {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 via-zinc-900/60 to-zinc-900 px-6 py-12 text-center">
      {/* Background glow */}
      <div className="pointer-events-none absolute -top-20 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-violet-600/20 blur-[100px]" />

      <div className="relative">
        <div className="mb-5 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-violet-500/10 ring-1 ring-violet-500/30">
          <span className="text-3xl">🎬</span>
        </div>

        <h3 className="mb-2 text-xl font-bold text-white">İlk klibini oluştur</h3>
        <p className="mx-auto mb-6 max-w-md text-sm leading-relaxed text-zinc-400">
          YouTube linki yapıştır veya video yükle. AI saniyeler içinde en viral
          anları yakalayıp 3-15 hazır klip üretir — Türkçe caption, hook,
          hashtag dahil.
        </p>

        <div className="mb-6 flex flex-wrap justify-center gap-2 text-xs text-zinc-500">
          <span className="rounded-full bg-zinc-800/80 px-3 py-1">⚡ ~5 dk işlem</span>
          <span className="rounded-full bg-zinc-800/80 px-3 py-1">🎯 Viral skor</span>
          <span className="rounded-full bg-zinc-800/80 px-3 py-1">🇹🇷 Türkçe çıktı</span>
          <span className="rounded-full bg-zinc-800/80 px-3 py-1">📱 TikTok / Reels / Shorts</span>
        </div>

        <Link
          href="/new"
          className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500 hover:shadow-violet-500/50"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Yeni Proje Oluştur
        </Link>

        <p className="mt-6 text-[11px] text-zinc-600">
          Örnek: 30 dakikalık bir podcast → ~10 viral kısa klip
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function DashboardPage() {
  const user = await requireAuth();

  // Fetch stats + recent projects in parallel
  const twentyFourHoursAgo = new Date();
  twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

  const [totalProjects, totalClips, recentProjects, activeBatches] = await Promise.all([
    prisma.project.count({ where: { userId: user.id } }),
    prisma.clip.count({
      where: { project: { userId: user.id } },
    }),
    prisma.project.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 12,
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
    // Active batches from the last 24h that have at least one non-terminal project
    prisma.batch.findMany({
      where: {
        userId: user.id,
        createdAt: { gte: twentyFourHoursAgo },
        projects: {
          some: {
            status: { notIn: ["COMPLETED", "FAILED"] },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        createdAt: true,
        projects: {
          select: {
            id: true,
            title: true,
            status: true,
            progress: true,
            _count: { select: { clips: true } },
          },
        },
      },
    }),
  ]);

  const creditsRemaining = Math.max(0, user.creditsLimit - user.creditsUsed);
  const firstName = user.name?.split(" ")[0] ?? user.email.split("@")[0];

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6">
      {/* Welcome */}
      <div>
        <h1 className="text-xl font-bold text-white">
          Merhaba, {firstName} 👋
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Projelerini yönet ve yeni viral klipler oluştur.
        </p>
      </div>

      {/* Active batch progress */}
      {activeBatches.length > 0 && (
        <BatchProgressSection initialBatches={activeBatches} />
      )}

      {/* AI-powered top-3 personalised recommendations */}
      <InsightsWidget />

      {/* Quick actions widget — 4 entry points */}
      <QuickActions />

      {/* Tips carousel — rotating pro-tips, sells app depth */}
      <TipsCarousel />

      {/* Personal activity feed — what the system has been doing on your behalf */}
      <ActivityFeed limit={10} />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          label="Toplam Proje"
          value={totalProjects}
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.375 19.5h17.25m-17.25 0a1.125 1.125 0 01-1.125-1.125M3.375 19.5h1.5C5.496 19.5 6 18.996 6 18.375m-3.75 0V5.625m0 12.75v-1.5c0-.621.504-1.125 1.125-1.125m18.375 2.625V5.625m0 12.75c0 .621-.504 1.125-1.125 1.125m1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125m0 3.75h-1.5A1.125 1.125 0 0118 18.375M20.625 4.5H3.375m17.25 0c.621 0 1.125.504 1.125 1.125M20.625 4.5h-1.5A1.125 1.125 0 0018 5.625m3.75 0v1.5c0 .621-.504 1.125-1.125 1.125M3.375 4.5c-.621 0-1.125.504-1.125 1.125M3.375 4.5h1.5C5.496 4.5 6 5.004 6 5.625m-3.75 0v1.5c0 .621.504 1.125 1.125 1.125m0 0h1.5m-1.5 0c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125m1.5-3.75C5.496 8.25 6 8.754 6 9.375v1.5m0-5.25v5.25m0-5.25C6 5.004 6.504 4.5 7.125 4.5h9.75c.621 0 1.125.504 1.125 1.125m1.125 2.625h1.5m-1.5 0A1.125 1.125 0 0118 7.875v1.5m1.5-3.75C19.496 5.004 19 4.5 18.375 4.5" />
            </svg>
          }
        />
        <StatCard
          label="Toplam Klip"
          value={totalClips}
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
          }
        />
        <StatCard
          label="Kalan Kredi"
          value={creditsRemaining}
          sub={`/ ${user.creditsLimit} aylık limit`}
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      </div>

      {/* Recent projects */}
      <div>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-200">Son Projeler</h2>
          {totalProjects > 12 && (
            <Link href="/projects" className="text-xs text-zinc-500 transition hover:text-zinc-300">
              Tümünü gör →
            </Link>
          )}
        </div>

        {recentProjects.length === 0 ? (
          <EmptyState />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {recentProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </div>

      {/* First-visit onboarding (auto-opens for users with 0 projects) */}
      <OnboardingModal hasProjects={totalProjects > 0} />
    </div>
  );
}
