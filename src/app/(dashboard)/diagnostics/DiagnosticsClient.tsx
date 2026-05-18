"use client";

import { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface ServiceStatus {
  name: string;
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

interface HealthResponse {
  ok: boolean;
  timestamp: string;
  services: ServiceStatus[];
}

interface SignalsResponse {
  since: string;
  overview: {
    totalUsers: number;
    totalProjects: number;
    totalClips: number;
    totalEvents: number;
  };
  eventCounts: Array<{ event: string; count: number }>;
  dailySeries: Array<{ day: string; count: number }>;
  topUsers: Array<{ userId: string; email: string; plan: string; count: number }>;
}

const SERVICE_LABELS: Record<string, { label: string; icon: string }> = {
  postgres: { label: "PostgreSQL", icon: "🐘" },
  redis: { label: "Redis", icon: "🔴" },
  openai: { label: "OpenAI API", icon: "🤖" },
  "r2-config": { label: "Cloudflare R2", icon: "☁️" },
  "supabase-config": { label: "Supabase", icon: "⚡" },
};

export default function DiagnosticsClient() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [signals, setSignals] = useState<SignalsResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [signalsLoading, setSignalsLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [signalsError, setSignalsError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
      setLastUpdate(new Date());
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : "Health check failed");
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const refreshSignals = useCallback(async () => {
    setSignalsLoading(true);
    setSignalsError(null);
    try {
      const res = await fetch("/api/admin/signals?since=7d", { cache: "no-store" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Sinyal sorgu hatası");
      setSignals(data.data as SignalsResponse);
    } catch (err) {
      setSignalsError(err instanceof Error ? err.message : "Sinyal sorgu hatası");
    } finally {
      setSignalsLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    refreshHealth();
    refreshSignals();
  }, [refreshHealth, refreshSignals]);

  // Auto-refresh every 15s
  useEffect(() => {
    if (!autoRefresh) return;
    const t = setInterval(() => {
      refreshHealth();
    }, 15_000);
    return () => clearInterval(t);
  }, [autoRefresh, refreshHealth]);

  const allOk = health?.ok ?? false;

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-3 sm:space-y-8 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-400">
            🛠 Admin
          </p>
          <h1 className="mt-1 text-xl font-bold text-white sm:text-2xl">
            Tanılama Paneli
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Servis sağlığı + memetic engine sinyalleri
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <a
            href="/diagnostics/memetic"
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-violet-200 transition active:scale-95 hover:border-violet-400 hover:bg-violet-500/20 sm:px-3 sm:text-xs"
          >
            🧬 <span className="hidden xs:inline">Memetic</span>
            <span className="hidden sm:inline"> Engine</span> →
          </a>
          <a
            href="/diagnostics/prompts"
            className="inline-flex items-center gap-1.5 rounded-lg border border-pink-500/40 bg-pink-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-pink-200 transition active:scale-95 hover:border-pink-400 hover:bg-pink-500/20 sm:px-3 sm:text-xs"
          >
            📊 <span className="hidden xs:inline">Prompt</span> Performance →
          </a>
          <label className="flex items-center gap-2 text-[11px] text-zinc-400 sm:text-xs">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-violet-500"
            />
            <span className="hidden sm:inline">15sn otomatik yenile</span>
            <span className="sm:hidden">Auto</span>
          </label>
          <button
            type="button"
            onClick={() => {
              refreshHealth();
              refreshSignals();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white sm:px-3 sm:text-xs"
          >
            <RefreshIcon />
            <span className="hidden sm:inline">Şimdi yenile</span>
          </button>
        </div>
      </div>

      {/* Overall status banner */}
      <div
        className={cn(
          "rounded-2xl border p-5 transition-colors",
          healthLoading
            ? "border-zinc-800 bg-zinc-900/40"
            : allOk
            ? "border-emerald-500/30 bg-emerald-500/[0.04]"
            : "border-red-500/30 bg-red-500/[0.04]"
        )}
      >
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex h-12 w-12 items-center justify-center rounded-full",
              healthLoading
                ? "bg-zinc-800"
                : allOk
                ? "bg-emerald-500/20"
                : "bg-red-500/20"
            )}
          >
            <span className="text-2xl">
              {healthLoading ? "⏳" : allOk ? "✅" : "🚨"}
            </span>
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-bold text-white">
              {healthLoading
                ? "Kontrol ediliyor…"
                : allOk
                ? "Tüm servisler sağlıklı"
                : "Bir veya daha fazla servis sorunlu"}
            </h2>
            <p className="text-xs text-zinc-500">
              Son güncelleme: {lastUpdate.toLocaleTimeString("tr-TR")}
            </p>
          </div>
        </div>
      </div>

      {/* Services grid */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">
          Servisler
        </h2>
        {healthError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-400">
            {healthError}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(health?.services ?? [
              { name: "postgres", ok: false },
              { name: "redis", ok: false },
              { name: "openai", ok: false },
              { name: "r2-config", ok: false },
              { name: "supabase-config", ok: false },
            ]).map((service, i) => (
              <ServiceCard
                key={service.name}
                service={service}
                loading={healthLoading}
                delay={i * 0.05}
              />
            ))}
          </div>
        )}
      </section>

      {/* Memetic signals overview */}
      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-400">
          📊 Memetic Engine Sinyalleri — son 7 gün
        </h2>
        {signalsError ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-400">
            {signalsError}
            {signalsError.includes("Yetki") && (
              <p className="mt-1 text-xs text-amber-500/70">
                Plan AGENCY veya admin email değilse bu veriler görüntülenemez.
              </p>
            )}
          </div>
        ) : signalsLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl bg-zinc-900/60"
              />
            ))}
          </div>
        ) : signals ? (
          <>
            {/* Overview cards */}
            <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <OverviewCard label="Kullanıcı" value={signals.overview.totalUsers} icon="👥" />
              <OverviewCard label="Proje" value={signals.overview.totalProjects} icon="📁" />
              <OverviewCard label="Klip" value={signals.overview.totalClips} icon="🎬" />
              <OverviewCard
                label="Olay (7g)"
                value={signals.overview.totalEvents}
                icon="📡"
              />
            </div>

            {/* Event counts */}
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
              <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Top olaylar
              </p>
              {signals.eventCounts.length === 0 ? (
                <p className="text-xs text-zinc-600">Henüz olay yok</p>
              ) : (
                <div className="space-y-2">
                  {signals.eventCounts.slice(0, 10).map((e) => (
                    <EventBar
                      key={e.event}
                      event={e.event}
                      count={e.count}
                      max={signals.eventCounts[0].count}
                    />
                  ))}
                </div>
              )}
            </div>
          </>
        ) : null}
      </section>

      {/* Help block */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-5">
        <h3 className="mb-2 text-sm font-semibold text-zinc-200">🆘 Sorun varsa</h3>
        <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-400">
          <li>
            <strong className="text-zinc-300">Redis kırmızı:</strong> Upstash command limit dolmuş olabilir → plan upgrade veya UTC reset bekle
          </li>
          <li>
            <strong className="text-zinc-300">Postgres kırmızı:</strong> Supabase Frankfurt erişim sorunu → DB Connect modal&apos;dan connection string&apos;i kontrol et
          </li>
          <li>
            <strong className="text-zinc-300">OpenAI kırmızı:</strong> API key süresi dolmuş veya billing limit
          </li>
          <li>
            <strong className="text-zinc-300">R2/Supabase config kırmızı:</strong> .env değişkeni eksik
          </li>
        </ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ServiceCard({
  service,
  loading,
  delay,
}: {
  service: ServiceStatus;
  loading: boolean;
  delay: number;
}) {
  const info = SERVICE_LABELS[service.name] ?? { label: service.name, icon: "❓" };
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay }}
      className={cn(
        "rounded-xl border p-4 transition",
        loading
          ? "border-zinc-800 bg-zinc-900/40"
          : service.ok
          ? "border-emerald-500/20 bg-emerald-500/[0.03] hover:border-emerald-500/40"
          : "border-red-500/30 bg-red-500/[0.04]"
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">{info.icon}</span>
          <span className="text-sm font-semibold text-white">{info.label}</span>
        </div>
        <StatusDot ok={service.ok} loading={loading} />
      </div>
      <div className="flex items-center justify-between text-[11px] text-zinc-500">
        <span>
          {loading
            ? "kontrol ediliyor…"
            : service.ok
            ? "Sağlıklı"
            : service.error?.slice(0, 60) ?? "Erişim yok"}
        </span>
        {service.latencyMs != null && (
          <span className="tabular-nums">{service.latencyMs}ms</span>
        )}
      </div>
    </motion.div>
  );
}

function StatusDot({ ok, loading }: { ok: boolean; loading: boolean }) {
  if (loading) {
    return (
      <span className="relative inline-flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-500 opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-zinc-500" />
      </span>
    );
  }
  if (ok) {
    return (
      <span className="relative inline-flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
      </span>
    );
  }
  return <span className="inline-flex h-2 w-2 rounded-full bg-red-500" />;
}

function OverviewCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: string;
}) {
  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
          {label}
        </span>
        <span className="text-base">{icon}</span>
      </div>
      <p className="text-2xl font-bold tabular-nums text-white">
        {value.toLocaleString("tr-TR")}
      </p>
    </div>
  );
}

function EventBar({
  event,
  count,
  max,
}: {
  event: string;
  count: number;
  max: number;
}) {
  const pct = max > 0 ? (count / max) * 100 : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-mono text-zinc-300">{event}</span>
        <span className="tabular-nums text-zinc-500">{count.toLocaleString("tr-TR")}</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

function RefreshIcon() {
  return (
    <svg
      className="h-3 w-3"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}
