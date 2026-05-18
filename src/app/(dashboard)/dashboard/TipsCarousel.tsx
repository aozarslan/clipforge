"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface Tip {
  emoji: string;
  title: string;
  body: string;
}

const TIPS: Tip[] = [
  {
    emoji: "🤖",
    title: "AI Editör'e konuş",
    body: "Bir klip aç → 'AI Editör'e konuş' bar'ı. 'Caption'a emoji ekle, hashtag'leri fitness için yaz' gibi tek mesajda birden çok şey yaptırabilirsin.",
  },
  {
    emoji: "⌘",
    title: "Cmd+K = hızlı navigasyon",
    body: "Mac'te ⌘K, Windows'ta Ctrl+K — komut paleti açılır. Sayfa değiştir, onboarding tetikle, ayarları aç. Klavyeden çıkma.",
  },
  {
    emoji: "📦",
    title: "Toplu indir (ajans için)",
    body: "Proje sayfasında 'Toplu indir' → ZIP. İçinde tüm klipler + metadata.csv. Müşteriye tek dosya gönder.",
  },
  {
    emoji: "🔥",
    title: "AI Viral Analiz",
    body: "Her klipte 'AI Viral Analizi' bar'ı aç → GPT-4o sana 3 güçlü yön + 2 risk + 1 öneri verir. Ajans müşteri pitch'i için güçlü argüman.",
  },
  {
    emoji: "🎨",
    title: "1080×1080 poster üretimi",
    body: "Klipte 'Paylaş' → 'Poster indir' tıkla. Branded IG-feed hazır görsel. Canva'ya gerek yok.",
  },
  {
    emoji: "🏷️",
    title: "Türk trend hashtag",
    body: "Klipte 'Trend +6' butonu — kategoriye göre (komedi/spor/podcast) TR'de gerçekten trend olan hashtag'leri ekler.",
  },
  {
    emoji: "📱",
    title: "Live subtitle preview",
    body: "/new sayfası → altyazı stilini seçerken yanında canlı 9:16 önizleme. Render etmeden nasıl görüneceğini gör.",
  },
  {
    emoji: "🚀",
    title: "Quick Start şablonları",
    body: "Yeni proje açarken 6 hazır şablondan birini seç (Podcast / Komedi / Fitness vb.) — dil + altyazı otomatik ayarlanır.",
  },
];

/**
 * Rotating tips carousel — auto-advances every 8s, manual arrows to nav.
 * Sells the depth of the product without overwhelming new users.
 */
export default function TipsCarousel() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setIdx((i) => (i + 1) % TIPS.length);
    }, 8000);
    return () => clearInterval(t);
  }, []);

  const tip = TIPS[idx];

  return (
    <section className="relative overflow-hidden rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-500/5 via-zinc-900/40 to-pink-500/5 p-5">
      {/* Background orbs */}
      <div className="pointer-events-none absolute -top-10 right-10 h-32 w-32 rounded-full bg-violet-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-pink-500/10 blur-3xl" />

      <div className="relative">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-400">
            💡 Pro İpucu · {idx + 1}/{TIPS.length}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIdx((i) => (i - 1 + TIPS.length) % TIPS.length)}
              aria-label="Önceki ipucu"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setIdx((i) => (i + 1) % TIPS.length)}
              aria-label="Sonraki ipucu"
              className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
            >
              <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={idx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="flex items-start gap-3"
          >
            <span className="text-2xl">{tip.emoji}</span>
            <div className="min-w-0">
              <h3 className="mb-1 text-sm font-semibold text-white">{tip.title}</h3>
              <p className="text-xs leading-relaxed text-zinc-400">{tip.body}</p>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Progress dots */}
        <div className="mt-4 flex justify-center gap-1">
          {TIPS.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setIdx(i)}
              aria-label={`İpucu ${i + 1}`}
              className={`h-1 rounded-full transition-all ${
                i === idx ? "w-6 bg-violet-500" : "w-1.5 bg-zinc-700 hover:bg-zinc-600"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
