import Link from "next/link";
import { Suspense } from "react";
import DiscoverClient from "./DiscoverClient";

export const metadata = {
  title: "Keşfet — Viral klipler",
  description:
    "ClipForge ile üretilen en viral klipleri keşfet. AI-driven content, Türkçe sosyal medya viral mekaniği.",
  openGraph: {
    title: "ClipForge Keşfet — Viral klip duvarı",
    description: "Türk sosyal medya viral klipleri tek yerde. Kendi kliplerini de üret.",
  },
};

export const dynamic = "force-dynamic";

export default function DiscoverPage() {
  return (
    <main className="relative min-h-screen overflow-x-hidden">
      {/* Background mesh — fixed, low opacity so it doesn't compete with content */}
      <div className="pointer-events-none fixed inset-0 -z-10">
        <div className="absolute -top-40 left-1/4 h-[480px] w-[480px] rounded-full bg-violet-600/15 blur-[140px]" />
        <div className="absolute right-0 top-1/3 h-[420px] w-[420px] rounded-full bg-pink-600/10 blur-[140px]" />
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgb(139 92 246) 1px, transparent 0)",
            backgroundSize: "32px 32px",
          }}
        />
      </div>

      {/* Sticky brand bar */}
      <header className="sticky top-0 z-30 border-b border-zinc-900/80 bg-zinc-950/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="group flex items-center gap-2.5 text-sm font-bold text-white transition"
          >
            <span className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-500 via-violet-600 to-pink-600 text-sm font-black text-white shadow-lg shadow-violet-500/30 transition group-hover:scale-105">
              <span className="absolute inset-0 bg-gradient-to-tr from-white/0 via-white/10 to-white/0" />
              <span className="relative">CF</span>
            </span>
            <span className="tracking-tight">ClipForge</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/demo"
              className="hidden rounded-lg border border-zinc-800 bg-zinc-900/80 px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:border-violet-500/40 hover:bg-zinc-900 hover:text-white sm:inline-flex"
            >
              AI Demo
            </Link>
            <Link
              href="/login"
              className="hidden rounded-lg px-3 py-2 text-xs font-medium text-zinc-400 transition hover:text-white md:inline-flex"
            >
              Giriş yap
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-zinc-950 shadow-lg shadow-white/10 transition hover:bg-zinc-100"
            >
              Ücretsiz başla
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 sm:pt-16">
        {/* Hero */}
        <section className="mx-auto mb-14 max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-violet-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
            </span>
            Canlı Akış
          </div>

          <h1 className="text-balance text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl md:text-6xl">
            Türk sosyal medyasının
            <br />
            <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
              en viral klipleri
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-xl text-balance text-base leading-relaxed text-zinc-400 sm:text-lg">
            ClipForge kullanıcılarının saniyeler içinde AI ile ürettiği klipler.
            Beğen, ilham al, kendininkini yap.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-violet-500/40 transition hover:shadow-violet-500/60"
            >
              <span>🎬</span>
              Kendi klibini üret
              <svg className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </Link>
            <Link
              href="/demo"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-5 py-3 text-sm font-medium text-zinc-200 backdrop-blur transition hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
            >
              <span>🤖</span>
              Önce AI'ı dene
            </Link>
          </div>
        </section>

        {/* Grid */}
        <Suspense
          fallback={
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className="aspect-[9/16] animate-pulse rounded-2xl bg-zinc-900/60"
                />
              ))}
            </div>
          }
        >
          <DiscoverClient />
        </Suspense>

        {/* Bottom CTA — split layout, more presence */}
        <section className="mt-20 overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950">
          <div className="relative grid items-center gap-0 lg:grid-cols-[1fr_400px]">
            {/* Left: copy */}
            <div className="relative z-10 p-8 sm:p-12">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-400">
                ⚡ 3 Dakika · Kayıt ücretsiz
              </p>
              <h2 className="text-balance text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
                Kendi viral{" "}
                <span className="bg-gradient-to-r from-violet-400 to-pink-400 bg-clip-text text-transparent">
                  klip serini
                </span>{" "}
                üret
              </h2>
              <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-400 sm:text-base">
                YouTube linki yapıştır veya video yükle. AI saniyeler içinde sana
                10+ viral klip üretir — Türkçe caption, hook, hashtag dahil.
              </p>

              <div className="mt-7 flex flex-wrap gap-3">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-zinc-950 shadow-xl shadow-white/10 transition hover:bg-zinc-100"
                >
                  Ücretsiz başla
                  <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </Link>
                <Link
                  href="/scripts"
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/60 px-5 py-3 text-sm font-medium text-zinc-200 transition hover:border-zinc-700 hover:text-white"
                >
                  ✍️ AI Senaryo Yazara bak
                </Link>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-zinc-500">
                <span className="flex items-center gap-1.5">
                  <CheckBadge /> 3 ücretsiz video/ay
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckBadge /> 30 sn kayıt
                </span>
                <span className="flex items-center gap-1.5">
                  <CheckBadge /> Kredi kartı yok
                </span>
              </div>
            </div>

            {/* Right: visual mockup */}
            <div className="relative hidden h-full min-h-[320px] overflow-hidden lg:block">
              <div className="absolute inset-0 bg-gradient-to-br from-violet-500/20 via-fuchsia-500/10 to-pink-500/20" />
              <div className="absolute -bottom-20 -right-20 h-80 w-80 rounded-full bg-violet-500/30 blur-3xl" />
              <div className="relative flex h-full items-center justify-center p-8">
                <div className="flex gap-3">
                  <div className="h-56 w-32 -rotate-6 rounded-2xl border border-violet-500/40 bg-zinc-900/80 shadow-2xl backdrop-blur" />
                  <div className="h-64 w-36 rounded-2xl border border-fuchsia-500/40 bg-zinc-900/80 shadow-2xl backdrop-blur" />
                  <div className="h-56 w-32 rotate-6 rounded-2xl border border-pink-500/40 bg-zinc-900/80 shadow-2xl backdrop-blur" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Tiny footer */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-600">
          <span>© {new Date().getFullYear()} ClipForge</span>
          <div className="flex gap-4">
            <Link href="/" className="hover:text-zinc-400">Ana sayfa</Link>
            <Link href="/pricing" className="hover:text-zinc-400">Fiyatlandırma</Link>
            <Link href="/help" className="hover:text-zinc-400">Yardım</Link>
          </div>
        </footer>
      </div>
    </main>
  );
}

function CheckBadge() {
  return (
    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500/20 ring-1 ring-emerald-500/40">
      <svg className="h-2 w-2 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={4}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      </svg>
    </span>
  );
}
