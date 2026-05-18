import Link from "next/link";
import { requireAuth } from "@/lib/auth";
import { PLAN_LIMITS } from "@/lib/constants";
import SettingsClient from "./SettingsClient";
import SettingsHelpSection from "./SettingsHelpSection";
import { LocaleSwitcher } from "@/components/settings/LocaleSwitcher";
import { BrandKitSection } from "@/components/settings/BrandKitSection";
import { SocialConnectionsSection } from "@/components/settings/SocialConnectionsSection";

export const metadata = { title: "Ayarlar — ClipForge" };

const PLAN_LABEL: Record<string, string> = {
  FREE: "Ücretsiz",
  STARTER: "Starter",
  PRO: "Pro",
  AGENCY: "Agency",
};

const PLAN_COLOR: Record<string, string> = {
  FREE: "bg-zinc-700 text-zinc-300",
  STARTER: "bg-blue-600/20 text-blue-400",
  PRO: "bg-violet-600/20 text-violet-400",
  AGENCY: "bg-amber-600/20 text-amber-400",
};

export default async function SettingsPage() {
  const user = await requireAuth();

  const creditsRemaining = Math.max(0, user.creditsLimit - user.creditsUsed);
  const creditsPercent =
    user.creditsLimit > 0
      ? Math.round((creditsRemaining / user.creditsLimit) * 100)
      : 0;

  const limits = PLAN_LIMITS[user.plan];

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6">
      <div>
        <h1 className="text-xl font-bold text-white">Ayarlar</h1>
        <p className="mt-1 text-sm text-zinc-500">Hesap bilgilerini ve aboneliğini yönet.</p>
      </div>

      {/* Account Info */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-300">Hesap Bilgileri</h2>

        <div className="space-y-3">
          <div>
            <p className="text-xs text-zinc-500 mb-1">Ad Soyad</p>
            <p className="text-sm text-zinc-200">{user.name ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">E-posta</p>
            <p className="text-sm text-zinc-200">{user.email}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-1">Üyelik tarihi</p>
            <p className="text-sm text-zinc-200">
              {user.createdAt.toLocaleDateString("tr-TR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
        </div>
      </section>

      {/* Plan & Credits */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-300">Plan & Krediler</h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${PLAN_COLOR[user.plan]}`}
          >
            {PLAN_LABEL[user.plan]}
          </span>
        </div>

        {/* Credits progress */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="text-zinc-400">Aylık kredi</span>
            <span className="tabular-nums text-zinc-300">
              {creditsRemaining} / {user.creditsLimit}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{ width: `${creditsPercent}%` }}
            />
          </div>
          <p className="mt-1 text-[11px] text-zinc-600">
            Maks. {limits.maxDurationMinutes} dk video · {limits.maxClipsPerProject} klip/proje
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/pricing"
            className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500"
          >
            {user.plan === "FREE" ? "Planı Yükselt" : "Planları Gör"}
          </Link>
          {user.plan !== "FREE" && user.stripeSubId && (
            <SettingsClient />
          )}
        </div>
      </section>

      {/* Brand Kit */}
      <BrandKitSection />

      {/* Social media connections (TikTok, Instagram, etc.) */}
      <SocialConnectionsSection />

      {/* Language switcher */}
      <LocaleSwitcher />

      {/* Help / onboarding */}
      <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-zinc-300">Yardım</h2>
        <p className="text-xs text-zinc-500">
          ClipForge&apos;u nasıl kullanacağını unuttun mu? Tanıtım turunu tekrar açabilirsin.
        </p>
        <SettingsHelpSection />
      </section>

      {/* Danger zone */}
      <section className="rounded-xl border border-red-900/40 bg-zinc-900/50 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-red-400">Tehlikeli Bölge</h2>
        <div className="flex flex-wrap gap-2">
          <SettingsClient showSignOut />
        </div>
      </section>
    </div>
  );
}
