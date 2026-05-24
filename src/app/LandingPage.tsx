"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { motion, useInView } from "framer-motion";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Animation helpers
// ---------------------------------------------------------------------------

function FadeUp({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-60px" });
  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 32 }}
      animate={inView ? { opacity: 1, y: 0 } : {}}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Animated hero grid background
// ---------------------------------------------------------------------------

function GridBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Grid lines */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            "linear-gradient(to right, #a78bfa 1px, transparent 1px), linear-gradient(to bottom, #a78bfa 1px, transparent 1px)",
          backgroundSize: "64px 64px",
        }}
      />
      {/* Radial gradient overlay — fades grid at edges */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,rgba(139,92,246,0.15),transparent)]" />
      {/* Gradient orbs */}
      <motion.div
        animate={{ scale: [1, 1.15, 1], opacity: [0.3, 0.5, 0.3] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        className="absolute -left-32 top-0 h-[600px] w-[600px] rounded-full bg-violet-600/20 blur-[120px]"
      />
      <motion.div
        animate={{ scale: [1, 1.1, 1], opacity: [0.2, 0.35, 0.2] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut", delay: 2 }}
        className="absolute -right-32 top-20 h-[500px] w-[500px] rounded-full bg-pink-600/15 blur-[100px]"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Navbar
// ---------------------------------------------------------------------------

function Navbar({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/5 bg-zinc-950/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600">
            <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
            </svg>
          </div>
          <span className="text-sm font-bold tracking-tight text-white">ClipForge</span>
        </Link>

        {/* Nav links */}
        <nav className="hidden items-center gap-6 text-sm text-zinc-400 md:flex">
          <Link href="#features" className="transition hover:text-white">Özellikler</Link>
          <Link href="#how-it-works" className="transition hover:text-white">Nasıl Çalışır</Link>
          <Link href="/pricing" className="transition hover:text-white">Fiyatlar</Link>
        </nav>

        {/* CTA */}
        <div className="flex items-center gap-3">
          {isLoggedIn ? (
            <Link
              href="/dashboard"
              className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Dashboard →
            </Link>
          ) : (
            <>
              <Link href="/login" className="hidden text-sm text-zinc-400 transition hover:text-white md:block">
                Giriş Yap
              </Link>
              <Link
                href="/signup"
                className="rounded-lg bg-violet-600 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-violet-500"
              >
                Ücretsiz Başla
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

function HeroSection({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <section className="relative flex min-h-screen items-center justify-center overflow-hidden bg-zinc-950 pt-14">
      <GridBackground />

      <div className="relative z-10 mx-auto max-w-4xl px-4 py-24 text-center">
        {/* Launch badge */}
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.5 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet-500/25 bg-violet-500/10 px-3 py-1"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
          <span className="text-xs font-medium text-violet-300">
            AI-powered klip motoru · Türkiye&apos;nin #1
          </span>
        </motion.div>

        {/* Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="mb-5 text-5xl font-extrabold leading-[1.1] tracking-tight text-white md:text-6xl lg:text-7xl"
        >
          Uzun Videolarını{" "}
          <span className="relative inline-block">
            <span className="bg-gradient-to-r from-violet-400 via-pink-400 to-violet-400 bg-clip-text text-transparent">
              Viral Kliplere
            </span>
            {/* Underline accent */}
            <motion.span
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 0.7, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="absolute -bottom-1 left-0 right-0 h-0.5 origin-left rounded-full bg-gradient-to-r from-violet-500 to-pink-500"
            />
          </span>{" "}
          Dönüştür
        </motion.h1>

        {/* Subheadline */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto mb-10 max-w-xl text-lg text-zinc-400 md:text-xl"
        >
          AI destekli araç — en iyi anları otomatik bulur, keser, altyazı ve hashtag ekler.{" "}
          <span className="text-zinc-200">TikTok, Reels ve Shorts</span> için optimize.
        </motion.p>

        {/* CTA buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.48, duration: 0.55 }}
          className="flex flex-col items-center justify-center gap-3 sm:flex-row"
        >
          <Link
            href={isLoggedIn ? "/new" : "/signup"}
            className="group flex items-center gap-2 rounded-xl bg-violet-600 px-7 py-3 text-base font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.4)] transition hover:bg-violet-500 hover:shadow-[0_0_32px_rgba(139,92,246,0.55)]"
          >
            Ücretsiz Başla
            <motion.span
              animate={{ x: [0, 4, 0] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
            >
              →
            </motion.span>
          </Link>
          <Link
            href="#how-it-works"
            className="flex items-center gap-2 rounded-xl border border-zinc-700 px-7 py-3 text-base font-medium text-zinc-300 transition hover:border-zinc-600 hover:bg-zinc-800/60 hover:text-white"
          >
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
            </svg>
            Nasıl çalışır?
          </Link>
        </motion.div>

        {/* Social proof */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="mt-8 text-xs text-zinc-600"
        >
          Kredi kartı gerekmez · Kurulum yok · 3 video ücretsiz
        </motion.p>

        {/* Browser frame mockup */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.95, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto mt-14 max-w-3xl"
        >
          {/* Browser chrome */}
          <div className="overflow-hidden rounded-2xl border border-zinc-700/60 bg-zinc-900 shadow-[0_0_80px_rgba(139,92,246,0.15)]">
            {/* Title bar */}
            <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-950/80 px-4 py-3">
              <div className="flex gap-1.5">
                <div className="h-3 w-3 rounded-full bg-red-500/70" />
                <div className="h-3 w-3 rounded-full bg-amber-500/70" />
                <div className="h-3 w-3 rounded-full bg-emerald-500/70" />
              </div>
              <div className="flex flex-1 items-center justify-center">
                <div className="flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1">
                  <svg className="h-3 w-3 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                  </svg>
                  <span className="text-[11px] text-zinc-500">app.clipforge.ai/project/demo</span>
                </div>
              </div>
            </div>

            {/* App content mockup */}
            <div className="bg-zinc-950 p-4 md:p-6">
              {/* Top bar */}
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-5 rounded-md bg-violet-600" />
                  <div className="h-3 w-20 rounded-full bg-zinc-800" />
                </div>
                <div className="h-6 w-24 rounded-lg bg-violet-600/30" />
              </div>

              {/* Clip grid */}
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {[
                  { score: 94, active: true },
                  { score: 87, active: false },
                  { score: 91, active: false },
                  { score: 78, active: false },
                ].map((clip, i) => (
                  <motion.div
                    key={i}
                    whileHover={{ scale: 1.04 }}
                    className={cn(
                      "relative overflow-hidden rounded-xl border",
                      clip.active ? "border-violet-500/60" : "border-zinc-800"
                    )}
                    style={{ aspectRatio: "9/16" }}
                  >
                    {/* Gradient bg simulating video */}
                    <div className={cn(
                      "h-full w-full bg-gradient-to-b",
                      i === 0 ? "from-violet-900/40 to-zinc-900" :
                      i === 1 ? "from-blue-900/30 to-zinc-900" :
                      i === 2 ? "from-pink-900/30 to-zinc-900" :
                      "from-emerald-900/20 to-zinc-900"
                    )}>
                      {/* Fake subtitle lines */}
                      <div className="absolute inset-x-2 bottom-3 space-y-1">
                        <div className="h-1 rounded bg-white/60" />
                        <div className="h-1 w-3/4 rounded bg-white/40" />
                      </div>
                    </div>

                    {/* Score badge */}
                    <div className={cn(
                      "absolute left-1 top-1 rounded px-1 py-0.5 text-[8px] font-bold",
                      clip.score >= 90 ? "bg-emerald-500/80 text-white" :
                      "bg-amber-500/80 text-white"
                    )}>
                      {clip.score}
                    </div>

                    {/* Platforms */}
                    <div className="absolute right-1 top-1 flex flex-col gap-0.5">
                      {["TK", "IG"].map((p) => (
                        <span key={p} className="rounded bg-black/60 px-0.5 py-px text-[6px] font-bold text-zinc-300">
                          {p}
                        </span>
                      ))}
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Bottom stats bar */}
              <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-800/60 bg-zinc-900/60 px-4 py-2.5">
                <span className="text-[10px] text-zinc-600">4 viral klip hazır</span>
                <div className="flex gap-1.5">
                  <div className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span className="text-[10px] text-emerald-500">Tamamlandı</span>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Scroll indicator */}
      <motion.div
        animate={{ y: [0, 8, 0] }}
        transition={{ duration: 2, repeat: Infinity }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2"
      >
        <svg className="h-5 w-5 text-zinc-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </motion.div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Demo (Before → After)
// ---------------------------------------------------------------------------

function DemoSection() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <section className="bg-zinc-950 py-24">
      <div className="mx-auto max-w-6xl px-4">
        <FadeUp className="mb-14 text-center">
          <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest text-violet-400">
            Demo
          </span>
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            Saniyeler içinde dönüşüm
          </h2>
          <p className="mt-3 text-zinc-500">
            1 saatlik podcast → 15 viral klip. Otomatik.
          </p>
        </FadeUp>

        <div ref={ref} className="flex flex-col items-center gap-6 lg:flex-row lg:gap-8">
          {/* Before — long video */}
          <motion.div
            initial={{ opacity: 0, x: -40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm lg:w-auto lg:flex-1"
          >
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Uzun Video
            </p>
            {/* 16:9 video mock */}
            <div className="relative overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
              <div className="aspect-video w-full bg-gradient-to-br from-zinc-800 to-zinc-900">
                {/* Mock video content */}
                <div className="flex h-full flex-col items-center justify-center gap-3">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border border-zinc-700 bg-zinc-800">
                    <svg className="h-6 w-6 text-zinc-500" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                    </svg>
                  </div>
                  <div className="space-y-1.5 text-center">
                    <div className="mx-auto h-2 w-32 rounded-full bg-zinc-700" />
                    <div className="mx-auto h-2 w-20 rounded-full bg-zinc-800" />
                  </div>
                </div>
                {/* Duration badge */}
                <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-lg bg-black/80 px-2 py-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                  <span className="text-xs font-mono font-bold text-white">1:23:47</span>
                </div>
              </div>
            </div>
            <p className="mt-2 text-center text-[11px] text-zinc-600">
              Podcast, webinar, müşteri görüşmesi…
            </p>
          </motion.div>

          {/* Center transform arrow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.5 }}
            animate={inView ? { opacity: 1, scale: 1 } : {}}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-col items-center gap-3 shrink-0"
          >
            {/* Animated pulse ring */}
            <div className="relative flex h-16 w-16 items-center justify-center">
              <motion.div
                animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="absolute h-full w-full rounded-full bg-violet-600/30"
              />
              <motion.div
                animate={{ scale: [1, 1.2, 1], opacity: [0.6, 0, 0.6] }}
                transition={{ duration: 2, repeat: Infinity, delay: 0.4 }}
                className="absolute h-full w-full rounded-full bg-violet-600/20"
              />
              <div className="relative flex h-12 w-12 items-center justify-center rounded-full bg-violet-600 shadow-[0_0_20px_rgba(139,92,246,0.6)]">
                <svg className="h-5 w-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                </svg>
              </div>
            </div>
            <div className="text-center">
              <p className="text-xs font-bold text-violet-400">ClipForge AI</p>
              <p className="text-[10px] text-zinc-600">~3 dakika</p>
            </div>
            {/* Arrow on desktop */}
            <svg className="hidden h-5 w-5 rotate-90 text-zinc-700 lg:block lg:rotate-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
            </svg>
          </motion.div>

          {/* After — 3 short clips */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={inView ? { opacity: 1, x: 0 } : {}}
            transition={{ duration: 0.6, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-sm lg:w-auto lg:flex-1"
          >
            <p className="mb-2 text-center text-xs font-semibold uppercase tracking-widest text-zinc-600">
              Viral Klipler
            </p>
            <div className="flex justify-center gap-3">
              {[
                { score: 94, delay: 0, label: "Hook #1" },
                { score: 87, delay: 0.1, label: "Insight" },
                { score: 91, delay: 0.2, label: "CTA" },
              ].map((clip) => (
                <motion.div
                  key={clip.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={inView ? { opacity: 1, y: 0 } : {}}
                  transition={{ duration: 0.5, delay: 0.5 + clip.delay }}
                  whileHover={{ y: -4, scale: 1.03 }}
                  className="flex-1"
                >
                  {/* 9:16 aspect */}
                  <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-gradient-to-b from-zinc-800 to-zinc-900" style={{ aspectRatio: "9/16" }}>
                    {/* Mock subtitles */}
                    <div className="absolute inset-x-2 bottom-4 space-y-1">
                      <div className="h-1.5 rounded bg-white/80" />
                      <div className="h-1.5 w-3/4 rounded bg-white/50" />
                    </div>
                    {/* Viral score badge */}
                    <div className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5">
                      <span className="text-[9px] font-bold text-emerald-400">
                        {clip.score}%
                      </span>
                    </div>
                    {/* Platform icons */}
                    <div className="absolute right-1.5 top-1.5 flex flex-col gap-0.5">
                      {["TK", "IG", "YT"].map((p) => (
                        <span key={p} className="rounded bg-zinc-700/80 px-1 py-0.5 text-[7px] font-bold text-zinc-300">
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                  <p className="mt-1.5 text-center text-[10px] text-zinc-600">{clip.label}</p>
                </motion.div>
              ))}
            </div>
            <p className="mt-2 text-center text-[11px] text-zinc-600">
              TikTok · Reels · Shorts hazır
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Features
// ---------------------------------------------------------------------------

const FEATURES = [
  {
    emoji: "🎯",
    title: "AI Viral Analiz",
    desc: "Claude Sonnet viral anları analiz eder, en yüksek engagement potansiyelli bölümleri seçer.",
    gradient: "from-violet-600/20 to-violet-600/5",
    border: "border-violet-500/20",
  },
  {
    emoji: "✂️",
    title: "Otomatik Klip Kesim",
    desc: "FFmpeg ile hassas kesim. Başlangıç ve bitiş noktaları AI tarafından belirlenir.",
    gradient: "from-pink-600/20 to-pink-600/5",
    border: "border-pink-500/20",
  },
  {
    emoji: "✍️",
    title: "Akıllı Altyazı",
    desc: "Whisper ile %94 doğruluk oranında transkript. Altyazı otomatik burn-in edilir.",
    gradient: "from-blue-600/20 to-blue-600/5",
    border: "border-blue-500/20",
  },
  {
    emoji: "📱",
    title: "Platform Optimizasyonu",
    desc: "9:16 crop, blur-bg, altyazı burn-in. TikTok, Reels ve Shorts için tek tıkla hazır.",
    gradient: "from-emerald-600/20 to-emerald-600/5",
    border: "border-emerald-500/20",
  },
  {
    emoji: "#️⃣",
    title: "Hashtag Üretici",
    desc: "Niş + orta + büyük kitleyi hedefleyen hashtag karışımı. Trend analizine göre önerilir.",
    gradient: "from-amber-600/20 to-amber-600/5",
    border: "border-amber-500/20",
  },
  {
    emoji: "⚡",
    title: "Toplu İşlem",
    desc: "BullMQ ile paralel işleme. Birden fazla videoyu aynı anda işle, zaman kaybet.",
    gradient: "from-cyan-600/20 to-cyan-600/5",
    border: "border-cyan-500/20",
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="bg-zinc-950 py-24">
      <div className="mx-auto max-w-6xl px-4">
        <FadeUp className="mb-14 text-center">
          <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest text-violet-400">
            Özellikler
          </span>
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            Bir araçta her şey
          </h2>
          <p className="mt-3 max-w-md mx-auto text-zinc-500">
            İçerik üreticilerin ihtiyaç duyduğu tüm araçlar tek platformda.
          </p>
        </FadeUp>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat, i) => (
            <FadeUp key={feat.title} delay={0.05 * i}>
              <motion.div
                whileHover={{ y: -4, scale: 1.01 }}
                transition={{ type: "spring", stiffness: 260, damping: 20 }}
                className={cn(
                  "h-full rounded-2xl border bg-gradient-to-b p-5 transition-shadow hover:shadow-lg",
                  feat.gradient,
                  feat.border
                )}
              >
                <div className="mb-3 text-3xl">{feat.emoji}</div>
                <h3 className="mb-1.5 text-sm font-bold text-zinc-100">{feat.title}</h3>
                <p className="text-sm leading-relaxed text-zinc-500">{feat.desc}</p>
              </motion.div>
            </FadeUp>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// How it works
// ---------------------------------------------------------------------------

const STEPS = [
  {
    number: "01",
    title: "Video yükle veya YouTube linki yapıştır",
    desc: "MP4, MOV, AVI desteklenir. Ya da direkt YouTube URL'si gir — yt-dlp ile indirilir.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
      </svg>
    ),
  },
  {
    number: "02",
    title: "AI analiz etsin, klipler oluştursun",
    desc: "Whisper transkript çıkarır, Claude Sonnet viral anları seçer, FFmpeg klipler ve altyazılar oluşturur.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />
      </svg>
    ),
  },
  {
    number: "03",
    title: "İndir ve paylaş",
    desc: "Caption, hook ve hashtag önerilerini özelleştir. TikTok, Reels ve Shorts için hazır formatlarla indir.",
    icon: (
      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
      </svg>
    ),
  },
];

function HowItWorksSection() {
  return (
    <section id="how-it-works" className="relative overflow-hidden bg-zinc-900/30 py-24">
      {/* Subtle background */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_40%_at_50%_50%,rgba(139,92,246,0.06),transparent)]" />

      <div className="relative mx-auto max-w-5xl px-4">
        <FadeUp className="mb-16 text-center">
          <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest text-violet-400">
            Nasıl Çalışır
          </span>
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            3 adımda viral içerik
          </h2>
        </FadeUp>

        <div className="relative">
          {/* Connector line — desktop */}
          <div className="absolute left-1/2 top-8 hidden h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-violet-500/30 to-transparent lg:block" />

          <div className="grid gap-8 lg:grid-cols-3">
            {STEPS.map((step, i) => (
              <FadeUp key={step.number} delay={0.1 * i}>
                <motion.div
                  whileHover={{ y: -5 }}
                  transition={{ type: "spring", stiffness: 280, damping: 20 }}
                  className="relative flex flex-col items-center text-center lg:items-start lg:text-left"
                >
                  {/* Step icon + number */}
                  <div className="relative mb-5 flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-violet-400">
                    {step.icon}
                    <span className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-[9px] font-bold text-white">
                      {i + 1}
                    </span>
                  </div>

                  {/* Step number watermark */}
                  <span className="mb-1 text-5xl font-black text-zinc-900 leading-none select-none">
                    {step.number}
                  </span>
                  <h3 className="mb-2 text-base font-bold text-zinc-100">{step.title}</h3>
                  <p className="text-sm leading-relaxed text-zinc-500">{step.desc}</p>
                </motion.div>
              </FadeUp>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Inline pricing preview
// ---------------------------------------------------------------------------

type Period = "monthly" | "yearly";

const PRICING_PLANS = [
  {
    id: "FREE",
    name: "Free",
    price: { monthly: 0, yearly: 0 },
    highlight: false,
    ctaLabel: "Ücretsiz Başla",
    features: ["3 video/ay", "10 dk maks.", "3 klip/video", "720p"],
  },
  {
    id: "STARTER",
    name: "Starter",
    price: { monthly: 599, yearly: 499 },
    highlight: false,
    ctaLabel: "Planı Seç",
    features: ["15 video/ay", "30 dk maks.", "8 klip/video", "1080p + Altyazı"],
  },
  {
    id: "PRO",
    name: "Pro",
    price: { monthly: 1499, yearly: 1249 },
    highlight: true,
    badge: "En Popüler",
    ctaLabel: "Planı Seç",
    features: ["50 video/ay", "2 saat maks.", "15 klip/video", "Öncelikli işlem"],
  },
  {
    id: "AGENCY",
    name: "Agency",
    price: { monthly: 4499, yearly: 3749 },
    highlight: false,
    ctaLabel: "Planı Seç",
    features: ["999 video/ay", "4 saat maks.", "25 klip/video", "API erişimi"],
  },
];

function PricingSection({ isLoggedIn }: { isLoggedIn: boolean }) {
  const [period, setPeriod] = useState<Period>("monthly");

  return (
    <section id="pricing" className="bg-zinc-950 py-24">
      <div className="mx-auto max-w-5xl px-4">
        <FadeUp className="mb-10 text-center">
          <span className="mb-3 inline-block text-xs font-semibold uppercase tracking-widest text-violet-400">
            Fiyatlandırma
          </span>
          <h2 className="text-3xl font-bold text-white md:text-4xl">
            Şeffaf fiyatlandırma
          </h2>
          <p className="mt-3 text-zinc-500">Sözleşme yok. İstediğin zaman iptal.</p>
        </FadeUp>

        {/* Toggle */}
        <FadeUp delay={0.1} className="mb-10 flex justify-center">
          <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900 p-1">
            {(["monthly", "yearly"] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition",
                  period === p ? "bg-violet-600 text-white" : "text-zinc-500 hover:text-zinc-300"
                )}
              >
                {p === "monthly" ? "Aylık" : "Yıllık"}
                {p === "yearly" && (
                  <span className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    period === "yearly" ? "bg-white/20 text-white" : "bg-emerald-500/20 text-emerald-400"
                  )}>
                    %17
                  </span>
                )}
              </button>
            ))}
          </div>
        </FadeUp>

        {/* Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PRICING_PLANS.map((plan, i) => {
            const price = plan.price[period];
            return (
              <FadeUp key={plan.id} delay={0.05 * i}>
                <motion.div
                  whileHover={{ y: -5, scale: 1.02 }}
                  transition={{ type: "spring", stiffness: 260, damping: 20 }}
                  className={cn(
                    "relative flex flex-col rounded-2xl border p-5",
                    plan.highlight
                      ? "border-violet-500 bg-violet-950/30 shadow-[0_0_40px_rgba(139,92,246,0.15)]"
                      : "border-zinc-800 bg-zinc-900/60"
                  )}
                >
                  {plan.badge && (
                    <div className="absolute -top-3 left-0 right-0 flex justify-center">
                      <span className="rounded-full bg-violet-600 px-3 py-0.5 text-[10px] font-bold text-white">
                        {plan.badge}
                      </span>
                    </div>
                  )}
                  <p className="mb-1 text-xs font-semibold text-zinc-400">{plan.name}</p>
                  <div className="mb-4 flex items-baseline gap-1">
                    <span className="text-3xl font-bold text-white">
                      {price === 0 ? "Ücretsiz" : `₺${price.toLocaleString("tr-TR")}`}
                    </span>
                    {price > 0 && <span className="text-xs text-zinc-600">/ay</span>}
                  </div>
                  <ul className="mb-5 flex-1 space-y-1.5">
                    {plan.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-xs text-zinc-400">
                        <svg className="h-3 w-3 shrink-0 text-violet-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                        </svg>
                        {f}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={isLoggedIn ? "/pricing" : "/login?next=/pricing"}
                    className={cn(
                      "flex w-full items-center justify-center rounded-xl py-2 text-xs font-semibold transition",
                      plan.highlight
                        ? "bg-violet-600 text-white hover:bg-violet-500"
                        : plan.id === "FREE"
                        ? "border border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                        : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                    )}
                  >
                    {plan.ctaLabel}
                  </Link>
                </motion.div>
              </FadeUp>
            );
          })}
        </div>

        <FadeUp delay={0.3} className="mt-6 text-center">
          <Link href="/pricing" className="text-xs text-zinc-600 underline transition hover:text-zinc-400">
            Tüm özellikleri karşılaştır →
          </Link>
        </FadeUp>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// CTA Banner
// ---------------------------------------------------------------------------

function CTABanner({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <section className="bg-zinc-950 py-20">
      <FadeUp>
        <div className="mx-auto max-w-2xl px-4 text-center">
          <div className="rounded-3xl border border-violet-500/20 bg-gradient-to-b from-violet-950/40 to-zinc-900/60 px-8 py-12 shadow-[0_0_60px_rgba(139,92,246,0.1)]">
            <div className="mb-3 text-4xl">⚡</div>
            <h2 className="mb-3 text-2xl font-bold text-white md:text-3xl">
              Bugün başla, viral ol
            </h2>
            <p className="mb-8 text-zinc-400">
              3 ücretsiz video ile dene. Kredi kartı gerekmez.
            </p>
            <Link
              href={isLoggedIn ? "/new" : "/signup"}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-8 py-3 text-sm font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.4)] transition hover:bg-violet-500"
            >
              Ücretsiz Başla →
            </Link>
          </div>
        </div>
      </FadeUp>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Footer
// ---------------------------------------------------------------------------

function Footer() {
  return (
    <footer className="border-t border-zinc-800/60 bg-zinc-950">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div className="col-span-full sm:col-span-1 lg:col-span-1">
            <div className="mb-3 flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600">
                <svg className="h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z" />
                </svg>
              </div>
              <span className="text-sm font-bold text-white">ClipForge</span>
            </div>
            <p className="mb-4 text-xs leading-relaxed text-zinc-600">
              AI destekli klip motoru. Uzun içeriklerden viral klipler.
            </p>
            {/* Social icons */}
            <div className="flex gap-3">
              {[
                {
                  label: "Twitter/X",
                  href: "#",
                  icon: (
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                    </svg>
                  ),
                },
                {
                  label: "Instagram",
                  href: "#",
                  icon: (
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
                    </svg>
                  ),
                },
              ].map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 text-zinc-600 transition hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-300"
                >
                  {social.icon}
                </a>
              ))}
            </div>
          </div>

          {/* Product links */}
          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Ürün</h4>
            <ul className="space-y-2">
              {[
                { label: "Özellikler", href: "#features" },
                { label: "Fiyatlandırma", href: "/pricing" },
                { label: "Nasıl Çalışır", href: "#how-it-works" },
                { label: "Dashboard", href: "/dashboard" },
              ].map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-xs text-zinc-600 transition hover:text-zinc-300">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company links */}
          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Şirket</h4>
            <ul className="space-y-2">
              {[
                { label: "Hakkımızda", href: "#" },
                { label: "Blog", href: "#" },
                { label: "Kariyer", href: "#" },
                { label: "İletişim", href: "#" },
              ].map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-xs text-zinc-600 transition hover:text-zinc-300">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal links */}
          <div>
            <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Hukuki</h4>
            <ul className="space-y-2">
              {[
                { label: "Gizlilik Politikası", href: "#" },
                { label: "Kullanım Şartları", href: "#" },
                { label: "KVKK", href: "#" },
                { label: "Çerez Politikası", href: "#" },
              ].map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-xs text-zinc-600 transition hover:text-zinc-300">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-zinc-800/60 pt-6 sm:flex-row">
          <p className="text-xs text-zinc-700">
            © {new Date().getFullYear()} ClipForge. Tüm hakları saklıdır.
          </p>
          <div className="flex flex-col items-center gap-3 text-xs text-zinc-700 sm:flex-row sm:gap-4">
            <span className="flex items-center gap-1">Made in Türkiye 🇹🇷</span>
            {/* Iyzico-supplied logo band — required by Iyzico's brand guidelines.
                White variant for dark footer; using @2x raster for crisp retina. */}
            <a
              href="https://www.iyzico.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center transition hover:opacity-80"
              aria-label="iyzico ile güvenli ödeme"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/iyzico/footer_iyzico_ile_ode/White/logo_band_white@2x.png"
                alt="iyzico ile güvenli ödeme"
                width={200}
                height={28}
                className="h-7 w-auto"
              />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Root export
// ---------------------------------------------------------------------------

interface Props {
  isLoggedIn: boolean;
}

export default function LandingPage({ isLoggedIn }: Props) {
  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <Navbar isLoggedIn={isLoggedIn} />
      <HeroSection isLoggedIn={isLoggedIn} />
      <DemoSection />
      <FeaturesSection />
      <HowItWorksSection />
      <PricingSection isLoggedIn={isLoggedIn} />
      <CTABanner isLoggedIn={isLoggedIn} />
      <Footer />
    </div>
  );
}
