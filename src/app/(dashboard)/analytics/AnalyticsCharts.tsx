"use client";

import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
  Legend,
} from "recharts";
import type { AnalyticsData } from "./page";

// ---------------------------------------------------------------------------
// Custom tooltip
// ---------------------------------------------------------------------------

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { name: string; value: number; color: string }[];
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs shadow-xl">
      {label && <p className="mb-1 font-medium text-zinc-400">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }} className="tabular-nums">
          {p.name}: <span className="font-semibold">{p.value}</span>
        </p>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chart card wrapper
// ---------------------------------------------------------------------------

function ChartCard({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
      <div className="mb-4">
        <p className="text-sm font-semibold text-zinc-200">{title}</p>
        {sub && <p className="mt-0.5 text-xs text-zinc-500">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bar fill color based on score bucket index
// ---------------------------------------------------------------------------

const SCORE_COLORS = [
  "#52525b", // 0-20 zinc
  "#6366f1", // 21-40 indigo
  "#8b5cf6", // 41-60 violet
  "#a78bfa", // 61-80 violet light
  "#34d399", // 81-100 emerald
];

// ---------------------------------------------------------------------------
// Main client component
// ---------------------------------------------------------------------------

export default function AnalyticsCharts({ data }: { data: AnalyticsData }) {
  const hasActivity = data.dailyActivity.some(
    (d) => d.clips > 0 || d.projects > 0
  );
  const hasContentTypes = data.contentTypes.length > 0;
  const hasBuckets = data.scoreBuckets.some((b) => b.count > 0);

  return (
    <div className="space-y-4">
      {/* Daily activity — full width */}
      <ChartCard
        title="Günlük Aktivite"
        sub="Son 30 gün — klip ve proje sayısı"
      >
        {hasActivity ? (
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart
              data={data.dailyActivity}
              margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
            >
              <defs>
                <linearGradient id="gradClips" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gradProjects" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: "#71717a", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                interval={4}
              />
              <YAxis
                tick={{ fill: "#71717a", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip content={<ChartTooltip />} />
              <Legend
                iconType="circle"
                iconSize={6}
                wrapperStyle={{ fontSize: 11, paddingTop: 12 }}
                formatter={(v) =>
                  v === "clips" ? "Klip" : "Proje"
                }
              />
              <Area
                type="monotone"
                dataKey="clips"
                name="clips"
                stroke="#8b5cf6"
                strokeWidth={2}
                fill="url(#gradClips)"
                dot={false}
                activeDot={{ r: 3, fill: "#8b5cf6" }}
              />
              <Area
                type="monotone"
                dataKey="projects"
                name="projects"
                stroke="#6366f1"
                strokeWidth={2}
                fill="url(#gradProjects)"
                dot={false}
                activeDot={{ r: 3, fill: "#6366f1" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <EmptyChart message="Son 30 günde aktivite yok" />
        )}
      </ChartCard>

      {/* Bottom row: content types + score distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Content type bar chart */}
        <ChartCard
          title="İçerik Türü Dağılımı"
          sub="Son 30 gün"
        >
          {hasContentTypes ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={data.contentTypes}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <YAxis
                  type="category"
                  dataKey="type"
                  tick={{ fill: "#a1a1aa", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={72}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Bar dataKey="count" name="Klip" radius={[0, 4, 4, 0]} maxBarSize={18}>
                  {data.contentTypes.map((_, i) => (
                    <Cell
                      key={i}
                      fill={i === 0 ? "#8b5cf6" : "#3f3f46"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart message="İçerik türü verisi yok" />
          )}
        </ChartCard>

        {/* Viral score distribution */}
        <ChartCard
          title="Viral Skor Dağılımı"
          sub="Son 30 gün"
        >
          {hasBuckets ? (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart
                data={data.scoreBuckets}
                margin={{ top: 4, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                <XAxis
                  dataKey="range"
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fill: "#71717a", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip
                  content={<ChartTooltip />}
                  cursor={{ fill: "rgba(255,255,255,0.04)" }}
                />
                <Bar dataKey="count" name="Klip" radius={[4, 4, 0, 0]} maxBarSize={40}>
                  {data.scoreBuckets.map((_, i) => (
                    <Cell key={i} fill={SCORE_COLORS[i]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart message="Viral skor verisi yok" />
          )}
        </ChartCard>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-[220px] items-center justify-center">
      <p className="text-xs text-zinc-600">{message}</p>
    </div>
  );
}
