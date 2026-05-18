"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

type Category = "genel" | "podcast" | "komedi" | "fitness" | "egitim" | "is" | "yemek";

interface DemoResult {
  hook: string;
  caption: string;
  emojiCaption: string;
  hashtags: string[];
}

const CATEGORIES: { id: Category; label: string; emoji: string }[] = [
  { id: "genel", label: "Genel", emoji: "✨" },
  { id: "podcast", label: "Podcast", emoji: "🎙️" },
  { id: "komedi", label: "Komedi", emoji: "😂" },
  { id: "fitness", label: "Fitness", emoji: "💪" },
  { id: "egitim", label: "Eğitim", emoji: "📚" },
  { id: "is", label: "İş", emoji: "💼" },
  { id: "yemek", label: "Yemek", emoji: "🍕" },
];

const SAMPLE_PROMPTS: Record<Category, string> = {
  genel:
    "Bugün arkadaşımla konuşurken bir şey fark ettim — insanlar başarı için hep daha fazla çalışmak gerektiğini söylüyor ama aslında doğru olan daha az ama doğru şeyi yapmak.",
  podcast:
    "Bilim adamları yeni bir çalışmada zihin haritası tekniğinin öğrenme hızını 3 kat artırdığını gösterdi. Ben de geçen ay bunu uygulamaya başladığımdan beri kitap okuma hızım iki kat arttı.",
  komedi:
    "Annem bana 'sen 30 yaşına geldin hâlâ evlilik düşünmüyorsun' dedi. Ben de 'anne ben hâlâ kendi giysilerimi yıkayamıyorum' dedim. Salonda 5 dakika sessizlik oldu.",
  fitness:
    "Çoğu insan hata yapıyor — squat yaparken dizler ayak parmaklarını geçmesin diyorlar. Aslında doğru biyomekanik için tam tersi gerekiyor. İşte gerçek squat formu.",
  egitim:
    "Pomodoro tekniği size 25 dakikalık yoğun çalışma seansları söylüyor. Ama aslında beyin için 90 dakikalık ultradian ritim çok daha verimli. Nasıl uygulanır?",
  is:
    "Geçen ay startup'ımı kapattım. 200 bin dolar yaktım ve hiçbir şey öğrenmedim sanıyordum. Ama 3 ay sonra fark ettim ki en pahalı dersi almıştım.",
  yemek:
    "İtalyan annelerin sırrı: pastaya zeytinyağı sosa karıştırmadan önce 1 yemek kaşığı pasta haşlama suyu eklemek. Sos pastaya kremamsı sarılır.",
};

export default function DemoClient() {
  const [text, setText] = useState("");
  const [category, setCategory] = useState<Category>("genel");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (): Promise<DemoResult> => {
      const res = await fetch("/api/demo/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, category }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "AI üretemedi");
      return data.data as DemoResult;
    },
  });

  async function copy(field: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      // No-op
    }
  }

  const result = mutation.data;

  return (
    <main className="min-h-screen px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-3xl space-y-8">
        {/* Brand bar */}
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-sm font-semibold text-zinc-200 transition hover:text-white"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-xs font-black">
              CF
            </span>
            ClipForge
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            Ücretsiz Kayıt
          </Link>
        </header>

        {/* Hero */}
        <div className="text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
            🤖 AI Demo · Kayıt yok · Anında
          </p>
          <h1 className="text-3xl font-bold leading-tight text-white sm:text-4xl">
            30 saniyede{" "}
            <span className="bg-gradient-to-r from-violet-400 to-pink-400 bg-clip-text text-transparent">
              viral içerik
            </span>{" "}
            üret
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-zinc-400">
            Bir metin yapıştır — AI sana hook, caption, emoji versiyonu ve trend
            hashtag üretsin. <strong className="text-zinc-200">Hiç kayıt gerektirmez.</strong>{" "}
            Beğenirsen tam video pipeline'ı için ücretsiz hesap aç.
          </p>
        </div>

        {/* Input card */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 shadow-2xl">
          {/* Category picker */}
          <div className="mb-4">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              1. Kategori seç
            </p>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    category === c.id
                      ? "border-violet-500 bg-violet-500/15 text-white"
                      : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                  )}
                >
                  <span>{c.emoji}</span>
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text input */}
          <div className="mb-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                2. Metnini yapıştır
              </p>
              <button
                type="button"
                onClick={() => setText(SAMPLE_PROMPTS[category])}
                className="text-[10px] text-violet-400 underline-offset-2 hover:underline"
              >
                Örnek metin doldur
              </button>
            </div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Bir podcast transkripti, fikir, hikaye, ürün açıklaması... (en az 20 karakter, en fazla 2000)"
              rows={6}
              maxLength={2000}
              className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
            />
            <div className="mt-1 flex justify-between text-[10px] text-zinc-600">
              <span>{text.length < 20 ? `En az 20 karakter (${text.length}/20)` : `${text.length} / 2000`}</span>
              <span>Rate limit: 5 / 10 dakika</span>
            </div>
          </div>

          {/* Generate button */}
          <button
            type="button"
            onClick={() => mutation.mutate()}
            disabled={text.trim().length < 20 || mutation.isPending}
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition",
              text.trim().length >= 20 && !mutation.isPending
                ? "bg-gradient-to-r from-violet-600 to-pink-600 text-white shadow-lg shadow-violet-500/30 hover:from-violet-500 hover:to-pink-500"
                : "bg-zinc-800 text-zinc-600"
            )}
          >
            {mutation.isPending ? (
              <>
                <Spinner />
                AI yazıyor…
              </>
            ) : (
              <>
                <SparkleIcon />
                Üret
              </>
            )}
          </button>

          {mutation.isError && (
            <p className="mt-2 text-center text-xs text-red-400">
              {mutation.error instanceof Error ? mutation.error.message : "Hata"}
            </p>
          )}
        </div>

        {/* Result */}
        <AnimatePresence>
          {result && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="space-y-3"
            >
              <h2 className="text-center text-lg font-bold text-white">
                ✨ AI çıktısı — sana özel
              </h2>

              {/* Hook */}
              <ResultCard
                label="🎯 Hook (scroll-stopper)"
                value={result.hook}
                onCopy={() => copy("hook", result.hook)}
                copied={copiedField === "hook"}
                accent="violet"
              />

              {/* Caption */}
              <ResultCard
                label="📝 Caption"
                value={result.caption}
                onCopy={() => copy("caption", result.caption)}
                copied={copiedField === "caption"}
                accent="zinc"
              />

              {/* Emoji version */}
              <ResultCard
                label="😊 Emoji versiyon"
                value={result.emojiCaption}
                onCopy={() => copy("emoji", result.emojiCaption)}
                copied={copiedField === "emoji"}
                accent="pink"
              />

              {/* Hashtags */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-emerald-400">
                    #️⃣ Trend Hashtag ({result.hashtags.length})
                  </p>
                  <button
                    type="button"
                    onClick={() => copy("hashtags", result.hashtags.map((h) => "#" + h).join(" "))}
                    className="text-[10px] text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
                  >
                    {copiedField === "hashtags" ? "Kopyalandı ✓" : "Tümünü kopyala"}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {result.hashtags.map((h) => (
                    <span
                      key={h}
                      className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
                    >
                      #{h}
                    </span>
                  ))}
                </div>
              </div>

              {/* CTA */}
              <div className="mt-6 rounded-2xl border border-violet-500/40 bg-gradient-to-br from-violet-500/10 via-zinc-900 to-pink-500/10 p-6 text-center">
                <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-violet-400">
                  Bu sadece başlangıç
                </p>
                <h3 className="mb-1 text-xl font-bold text-white">
                  Tam pipeline çok daha güçlü
                </h3>
                <p className="mx-auto mb-4 max-w-md text-sm text-zinc-400">
                  Video yükle → AI viral anları seçer → 9:16 dikey crop + altyazı + hook + caption + hashtag + IG poster + paylaşılabilir link. Hepsi 3 dakikada.
                </p>
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition hover:bg-violet-500"
                >
                  Ücretsiz başla →
                </Link>
                <p className="mt-3 text-[10px] text-zinc-600">
                  3 ücretsiz video / ay · Kayıt 30 saniye · Kredi kartı gerekmez
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Tech note for SEO + trust */}
        {!result && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-4 text-center">
            <p className="text-xs text-zinc-500">
              <strong className="text-zinc-300">Nasıl çalışıyor?</strong> Metnini OpenAI
              GPT-4o-mini'ye yolluyoruz, Türk sosyal medya viral mekaniklerine göre
              hook + caption üretiyor. Hashtag suggestion'ı bizim curated TR trend
              dictionary'mizden geliyor.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// ResultCard component
// ---------------------------------------------------------------------------

function ResultCard({
  label,
  value,
  onCopy,
  copied,
  accent,
}: {
  label: string;
  value: string;
  onCopy: () => void;
  copied: boolean;
  accent: "violet" | "pink" | "zinc";
}) {
  const accentCls =
    accent === "violet"
      ? "text-violet-400"
      : accent === "pink"
      ? "text-pink-400"
      : "text-zinc-400";

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className={cn("text-[10px] font-semibold uppercase tracking-widest", accentCls)}>
          {label}
        </p>
        <button
          type="button"
          onClick={onCopy}
          className="text-[10px] text-zinc-500 underline-offset-2 hover:text-zinc-300 hover:underline"
        >
          {copied ? "Kopyalandı ✓" : "Kopyala"}
        </button>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
        {value}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <path d="M9.937 15.5A2 2 0 008.5 14.063l-6.135-1.582a.5.5 0 010-.962L8.5 9.936A2 2 0 009.937 8.5l1.582-6.135a.5.5 0 01.963 0L14.063 8.5A2 2 0 0015.5 9.937l6.135 1.581a.5.5 0 010 .964L15.5 14.063a2 2 0 00-1.437 1.437l-1.582 6.135a.5.5 0 01-.963 0z" />
    </svg>
  );
}
