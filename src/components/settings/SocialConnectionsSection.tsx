"use client";

/**
 * Sosyal medya hesap bağlama paneli.
 *
 * v0: TikTok OAuth (ground-truth analytics için)
 * v1: Instagram Graph API
 * v2: YouTube Data API
 *
 * Reinforcement loop — bağlı hesaplardan gelen gerçek view sayıları AI viral
 * skoruyla karşılaştırılır → prompt fine-tuning için ground truth dataset.
 */

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/components/providers/ToastProvider";

interface SocialAccount {
  id: string;
  platform: string;
  externalId: string;
  username: string | null;
  avatarUrl: string | null;
  status: string;
  expiresAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

const PLATFORM_META: Record<string, { name: string; icon: string; description: string }> = {
  tiktok: {
    name: "TikTok",
    icon: "🎵",
    description:
      "Klip performansını gerçek view sayılarıyla eşle. AI viral skoru ne kadar doğru?",
  },
  instagram: {
    name: "Instagram",
    icon: "📷",
    description: "Reels performans verisi (yakında).",
  },
  youtube: {
    name: "YouTube",
    icon: "▶️",
    description: "Shorts view + retention analytics (yakında).",
  },
};

const AVAILABLE_PLATFORMS = ["tiktok"] as const;
const COMING_SOON_PLATFORMS = ["instagram", "youtube"] as const;

export function SocialConnectionsSection() {
  const toast = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [loading, setLoading] = useState(true);

  // Show success/error from OAuth redirect
  useEffect(() => {
    const connected = searchParams.get("social_connected");
    const error = searchParams.get("social_error");
    if (connected) {
      toast.success(
        `${PLATFORM_META[connected]?.icon ?? "✓"} ${PLATFORM_META[connected]?.name ?? connected} bağlandı`
      );
      router.replace("/settings");
    } else if (error) {
      const errorLabels: Record<string, string> = {
        oturum_yok: "Önce giriş yap",
        kullanici_iptal: "İşlem iptal edildi",
        eksik_parametre: "Eksik parametre",
        guvenlik_hatasi: "Güvenlik hatası — tekrar dene",
        yapilandirma_eksik: "Sistem henüz yapılandırılmadı",
        token_alinmadi: "Token alınamadı",
        aglar_hatasi: "Ağ hatası",
        kayit_basarisiz: "Hesap kaydedilemedi",
      };
      toast.error("Bağlantı başarısız", { description: errorLabels[error] ?? error });
      router.replace("/settings");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Load connected accounts
  useEffect(() => {
    fetch("/api/social")
      .then((r) => r.json())
      .then((res) => {
        if (res.success) setAccounts(res.data.accounts);
      })
      .finally(() => setLoading(false));
  }, []);

  const disconnectMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/social?id=${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return id;
    },
    onSuccess: (id) => {
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      toast.success("Hesap bağlantısı kaldırıldı");
    },
    onError: (err) => {
      toast.error("Kaldırılamadı", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  return (
    <section className="space-y-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div>
        <div className="mb-1 flex items-center gap-2">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-400">
            🔗 Sosyal Medya Hesapları
          </p>
          <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
            REINFORCEMENT
          </span>
        </div>
        <h2 className="text-sm font-bold text-white">Ground truth analytics</h2>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">
          Hesabını bağla → gerçek view sayıları AI viral skoruyla karşılaştırılır → AI öğrenir, sonraki kliplerin daha iyi olur.
        </p>
      </div>

      {/* Active platforms */}
      {loading ? (
        <div className="h-20 animate-pulse rounded-xl bg-zinc-900/60" />
      ) : (
        <div className="space-y-2">
          {AVAILABLE_PLATFORMS.map((platform) => {
            const meta = PLATFORM_META[platform];
            const connected = accounts.filter((a) => a.platform === platform);
            return (
              <div key={platform}>
                {connected.length === 0 ? (
                  <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950 p-3">
                    <span className="text-2xl">{meta.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white">{meta.name}</p>
                      <p className="text-[11px] leading-tight text-zinc-500">{meta.description}</p>
                    </div>
                    <a
                      href={`/api/social/${platform}/connect`}
                      className="shrink-0 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
                    >
                      Bağla
                    </a>
                  </div>
                ) : (
                  connected.map((acc) => (
                    <div
                      key={acc.id}
                      className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3"
                    >
                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900">
                        {acc.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={acc.avatarUrl}
                            alt={acc.username ?? ""}
                            className="h-full w-full rounded-full object-cover"
                          />
                        ) : (
                          <span className="text-base">{meta.icon}</span>
                        )}
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3 items-center justify-center rounded-full bg-zinc-900">
                          <span className="text-[8px]">{meta.icon}</span>
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-white">
                            {acc.username ? `@${acc.username}` : meta.name}
                          </p>
                          <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-emerald-300">
                            Bağlı
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-500">
                          {meta.name} ·{" "}
                          {acc.lastSyncedAt
                            ? `son senkron ${new Date(acc.lastSyncedAt).toLocaleDateString("tr-TR")}`
                            : "ilk senkron bekleniyor"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => disconnectMutation.mutate(acc.id)}
                        disabled={disconnectMutation.isPending}
                        className="shrink-0 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-red-500/40 hover:text-red-400 disabled:opacity-50"
                      >
                        Kaldır
                      </button>
                    </div>
                  ))
                )}
              </div>
            );
          })}

          {/* Coming soon */}
          {COMING_SOON_PLATFORMS.map((platform) => {
            const meta = PLATFORM_META[platform];
            return (
              <div
                key={platform}
                className="flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-950/40 p-3 opacity-60"
              >
                <span className="text-2xl grayscale">{meta.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-zinc-300">{meta.name}</p>
                  <p className="text-[11px] leading-tight text-zinc-500">{meta.description}</p>
                </div>
                <span className="shrink-0 rounded-lg bg-zinc-800 px-2.5 py-1 text-[10px] font-semibold text-zinc-400">
                  Yakında
                </span>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-zinc-600">
        💡 Bağlanan hesabın view sayıları ClipForge AI&apos;ının daha iyi öğrenmesini sağlar. Veri sadece senin hesabının analizinde kullanılır, hiçbir üçüncü tarafla paylaşılmaz.
      </p>
    </section>
  );
}
