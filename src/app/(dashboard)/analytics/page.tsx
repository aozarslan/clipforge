import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { VIRAL_SCORE } from "@/lib/constants";
import AnalyticsCharts from "./AnalyticsCharts";

// ---------------------------------------------------------------------------
// Types shared with the client component
// ---------------------------------------------------------------------------

export interface DailyPoint {
  date: string; // "MM/DD"
  clips: number;
  projects: number;
}

export interface ContentTypePoint {
  type: string;
  count: number;
}

export interface ScoreBucket {
  range: string;
  count: number;
}

export interface AnalyticsData {
  // Summary cards
  monthProjects: number;
  totalClips: number;
  avgViralScore: number | null;
  topContentType: string | null;
  // Chart data
  dailyActivity: DailyPoint[];
  contentTypes: ContentTypePoint[];
  scoreBuckets: ScoreBucket[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function toDateKey(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function buildLast30Days(): Map<string, DailyPoint> {
  const map = new Map<string, DailyPoint>();
  const now = new Date();
  for (let i = 29; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = toDateKey(d);
    map.set(key, { date: key, clips: 0, projects: 0 });
  }
  return map;
}

// ---------------------------------------------------------------------------
// Data fetching
// ---------------------------------------------------------------------------

async function fetchAnalytics(userId: string): Promise<AnalyticsData> {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now);
  thirtyDaysAgo.setDate(now.getDate() - 29);
  thirtyDaysAgo.setHours(0, 0, 0, 0);

  // --- Summary queries ---
  const [monthProjects, totalClips, viralAgg, recentClips, recentProjects] =
    await Promise.all([
      // This month's processed videos (COMPLETED only)
      prisma.project.count({
        where: {
          userId,
          status: "COMPLETED",
          createdAt: { gte: monthStart },
        },
      }),

      // All-time clip count
      prisma.clip.count({
        where: { project: { userId } },
      }),

      // Average viral score (non-null only)
      prisma.clip.aggregate({
        where: {
          project: { userId },
          viralScore: { not: null },
        },
        _avg: { viralScore: true },
      }),

      // Clips in last 30 days — for daily chart + content type + score buckets
      prisma.clip.findMany({
        where: {
          project: { userId },
          createdAt: { gte: thirtyDaysAgo },
        },
        select: {
          createdAt: true,
          viralScore: true,
          hook: true,
        },
        orderBy: { createdAt: "asc" },
      }),

      // Projects in last 30 days — for daily chart
      prisma.project.findMany({
        where: {
          userId,
          createdAt: { gte: thirtyDaysAgo },
        },
        select: { createdAt: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);

  // --- Daily activity chart (last 30 days) ---
  const dailyMap = buildLast30Days();

  for (const clip of recentClips) {
    const key = toDateKey(clip.createdAt);
    const entry = dailyMap.get(key);
    if (entry) entry.clips += 1;
  }
  for (const proj of recentProjects) {
    const key = toDateKey(proj.createdAt);
    const entry = dailyMap.get(key);
    if (entry) entry.projects += 1;
  }

  const dailyActivity = Array.from(dailyMap.values());

  // --- Content type distribution (from hook.content_type) ---
  const ctMap = new Map<string, number>();
  for (const clip of recentClips) {
    const hook = clip.hook as Record<string, unknown> | null;
    const ct =
      typeof hook?.content_type === "string" ? hook.content_type : "other";
    ctMap.set(ct, (ctMap.get(ct) ?? 0) + 1);
  }

  const contentTypes: ContentTypePoint[] = Array.from(ctMap.entries())
    .map(([type, count]) => ({ type: formatContentType(type), count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const topContentType =
    contentTypes.length > 0 ? contentTypes[0].type : null;

  // --- Viral score buckets (0-20, 21-40, 41-60, 61-80, 81-100) ---
  const buckets = [
    { range: "0–20", min: 0, max: 20, count: 0 },
    { range: "21–40", min: 21, max: 40, count: 0 },
    { range: "41–60", min: 41, max: 60, count: 0 },
    { range: "61–80", min: 61, max: 80, count: 0 },
    { range: "81–100", min: 81, max: 100, count: 0 },
  ];
  for (const clip of recentClips) {
    if (clip.viralScore == null) continue;
    const bucket = buckets.find(
      (b) => clip.viralScore! >= b.min && clip.viralScore! <= b.max
    );
    if (bucket) bucket.count += 1;
  }
  const scoreBuckets: ScoreBucket[] = buckets.map(({ range, count }) => ({
    range,
    count,
  }));

  const avgViralScore =
    viralAgg._avg.viralScore != null
      ? Math.round(viralAgg._avg.viralScore)
      : null;

  return {
    monthProjects,
    totalClips,
    avgViralScore,
    topContentType,
    dailyActivity,
    contentTypes,
    scoreBuckets,
  };
}

function formatContentType(ct: string): string {
  const map: Record<string, string> = {
    educational: "Eğitim",
    motivational: "Motivasyon",
    entertainment: "Eğlence",
    news: "Haber",
    tutorial: "Rehber",
    storytelling: "Hikaye",
    interview: "Röportaj",
    review: "İnceleme",
    other: "Diğer",
  };
  return map[ct] ?? ct;
}

// ---------------------------------------------------------------------------
// Stat card
// ---------------------------------------------------------------------------

function StatCard({
  label,
  value,
  sub,
  accent,
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-medium text-zinc-500">{label}</span>
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-800 text-zinc-400">
          {icon}
        </span>
      </div>
      <p className={`text-2xl font-bold tabular-nums ${accent ?? "text-white"}`}>
        {value}
      </p>
      {sub && <p className="mt-1 text-xs text-zinc-600">{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Viral score badge
// ---------------------------------------------------------------------------

function viralLabel(score: number | null): {
  label: string;
  color: string;
} {
  if (score == null) return { label: "—", color: "text-zinc-500" };
  if (score >= VIRAL_SCORE.HIGH) return { label: "Yüksek", color: "text-emerald-400" };
  if (score >= VIRAL_SCORE.MEDIUM) return { label: "Orta", color: "text-yellow-400" };
  return { label: "Düşük", color: "text-zinc-400" };
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export default async function AnalyticsPage() {
  const user = await requireAuth();
  const data = await fetchAnalytics(user.id);
  const { label: viralLbl, color: viralColor } = viralLabel(data.avgViralScore);

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-white">Analitik</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Son 30 günün performansı
        </p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Bu Ay İşlenen Video"
          value={data.monthProjects}
          sub="tamamlanan proje"
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.375 19.5h17.25M3.375 4.5h17.25M12 15.75v-7.5M8.625 12l3.375 3.75 3.375-3.75" />
            </svg>
          }
        />
        <StatCard
          label="Toplam Klip"
          value={data.totalClips}
          sub="tüm zamanlar"
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 9.75v9A2.25 2.25 0 004.5 18.75z" />
            </svg>
          }
        />
        <StatCard
          label="Ort. Viral Skor"
          value={data.avgViralScore ?? "—"}
          sub={viralLbl}
          accent={viralColor}
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941" />
            </svg>
          }
        />
        <StatCard
          label="En Çok İçerik Türü"
          value={data.topContentType ?? "—"}
          sub="son 30 gün"
          accent="text-violet-400"
          icon={
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z" />
            </svg>
          }
        />
      </div>

      {/* Charts */}
      <AnalyticsCharts data={data} />
    </div>
  );
}
