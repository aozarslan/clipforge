"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

export interface ReferralData {
  code: string;
  referrals: Array<{
    id: string;
    code: string;
    inviteeId: string | null;
    status: string;
    rewardedAt: string | null;
    creditsAwarded: number;
    createdAt: string;
  }>;
  stats: {
    total: number;
    rewarded: number;
    pendingPaid: number;
    totalRewardedCredits: number;
  };
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  pending_signup: {
    label: "Bekleniyor",
    cls: "bg-zinc-700/40 text-zinc-300",
  },
  pending_paid: {
    label: "Kayıt oldu",
    cls: "bg-amber-500/15 text-amber-300",
  },
  rewarded: {
    label: "Ödül verildi",
    cls: "bg-emerald-500/15 text-emerald-300",
  },
  expired: {
    label: "Süresi dolmuş",
    cls: "bg-zinc-800 text-zinc-500",
  },
};

export default function ReferralClient({ initial }: { initial: ReferralData }) {
  const toast = useToast();
  const [data] = useState<ReferralData>(initial);

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    return `${window.location.origin}/signup?ref=${data.code}`;
  }, [data.code]);

  function copy(text: string, label: string) {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast.success(`${label} kopyalandı`);
  }

  function share() {
    if (typeof navigator === "undefined") return;
    if (navigator.share) {
      navigator.share({
        title: "ClipForge — viral klip üretici",
        text: `${data.code} kodu ile kaydolun, hem siz hem ben 10 kredi kazanın.`,
        url: inviteUrl,
      }).catch(() => {});
    } else {
      copy(inviteUrl, "Davet linki");
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-emerald-500/8 blur-3xl" />
        <div className="absolute bottom-0 -left-24 h-72 w-72 rounded-full bg-violet-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-3xl space-y-4 p-3 sm:space-y-6 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-2"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            Referans Programı
          </div>
          <h1 className="bg-gradient-to-r from-white via-emerald-100 to-violet-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
            Davet et, kredi kazan
          </h1>
          <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Davet ettiğin kişi ilk ödemeli aboneliğine geçtiğinde, hem sen +10
            kredi, hem o +10 kredi kazanır. Limit yok — kaç kişi davet edersen
            o kadar kazanırsın.
          </p>
        </motion.header>

        {/* Stats hero */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat
            label="Toplam davet"
            value={data.stats.total}
            tone="violet"
          />
          <Stat
            label="Kayıt oldu, bekliyor"
            value={data.stats.pendingPaid}
            tone="amber"
          />
          <Stat
            label="Kazanılan kredi"
            value={data.stats.totalRewardedCredits}
            tone="emerald"
          />
        </div>

        {/* Code card */}
        <motion.section
          initial={{ opacity: 0, scale: 0.97 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="rounded-3xl border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 p-4 sm:p-6"
        >
          <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
            🎁 Kişisel kodun
          </p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4">
            <div className="flex-1 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 sm:px-5 sm:py-4">
              <p className="break-all font-mono text-2xl font-black tracking-widest text-emerald-200 sm:text-3xl">
                {data.code || "—"}
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-widest text-zinc-500">
                365 gün geçerli
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-col">
              <button
                type="button"
                onClick={() => copy(data.code, "Kod")}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition active:scale-95 hover:border-zinc-700 hover:text-white"
              >
                Kodu kopyala
              </button>
              <button
                type="button"
                onClick={() => copy(inviteUrl, "Davet linki")}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 transition active:scale-95 hover:border-zinc-700 hover:text-white"
              >
                Linki kopyala
              </button>
              <button
                type="button"
                onClick={share}
                className="col-span-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-2 text-xs font-bold text-white shadow shadow-emerald-500/20 transition active:scale-95 hover:from-emerald-400 hover:to-teal-400"
              >
                Paylaş
              </button>
            </div>
          </div>
          <p className="mt-4 break-all text-[11px] text-zinc-500">
            Bu link:{" "}
            <span className="font-mono text-zinc-300">{inviteUrl || "…"}</span>
          </p>
        </motion.section>

        {/* Referrals list */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold text-white">Davetlerin</h2>
          {data.referrals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              Henüz davet yok. Kodunu paylaşmaya başla.
            </div>
          ) : (
            <ul className="divide-y divide-zinc-800/60 overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/40">
              {data.referrals.map((r) => {
                const status = STATUS_META[r.status] ?? {
                  label: r.status,
                  cls: "bg-zinc-700/40 text-zinc-300",
                };
                return (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-zinc-900/60"
                  >
                    <div className="flex-1">
                      <p className="font-mono text-xs font-bold text-zinc-100">
                        {r.code}
                      </p>
                      <p className="text-[10px] text-zinc-500">
                        {new Date(r.createdAt).toLocaleDateString("tr-TR")}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest",
                        status.cls
                      )}
                    >
                      {status.label}
                    </span>
                    {r.creditsAwarded > 0 && (
                      <span className="font-bold text-emerald-300">
                        +{r.creditsAwarded} kredi
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "violet" | "amber" | "emerald";
}) {
  const cls =
    tone === "violet"
      ? "text-violet-300"
      : tone === "amber"
      ? "text-amber-300"
      : "text-emerald-300";
  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
      <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
        {label}
      </p>
      <motion.p
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className={cn("mt-1 text-3xl font-black tabular-nums", cls)}
      >
        {value}
      </motion.p>
    </div>
  );
}
