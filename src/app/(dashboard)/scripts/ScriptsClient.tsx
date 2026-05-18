"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

type Duration = "short" | "medium" | "long";
type Tone = "viral" | "egitici" | "samimi" | "iddiali" | "mizahi" | "gizem";
type Audience = "genc" | "profesyonel" | "girisimci" | "anne_baba" | "ogrenci" | "herkes";

interface ScriptResult {
  hook: string;
  beats: string[];
  cta: string;
  estimatedDuration: number;
  readingPace: string;
  performanceTip: string;
  expectedViralPattern: string;
  fullScript: string;
}

const DURATION_OPTIONS: { value: Duration; label: string; desc: string; icon: string }[] = [
  { value: "short", label: "30 saniye", desc: "Hızlı vuruş", icon: "⚡" },
  { value: "medium", label: "60 saniye", desc: "Klasik viral", icon: "🎯" },
  { value: "long", label: "90 saniye", desc: "Derin anlatım", icon: "📖" },
];

const TONE_OPTIONS: { value: Tone; label: string; icon: string }[] = [
  { value: "viral", label: "Viral", icon: "🔥" },
  { value: "egitici", label: "Eğitici", icon: "📚" },
  { value: "samimi", label: "Samimi", icon: "💬" },
  { value: "iddiali", label: "İddialı", icon: "🎯" },
  { value: "mizahi", label: "Mizahi", icon: "😂" },
  { value: "gizem", label: "Gizem", icon: "🔍" },
];

const AUDIENCE_OPTIONS: { value: Audience; label: string }[] = [
  { value: "herkes", label: "Herkes" },
  { value: "genc", label: "Gen-Z / Genç" },
  { value: "profesyonel", label: "Profesyonel" },
  { value: "girisimci", label: "Girişimci" },
  { value: "anne_baba", label: "Anne-baba" },
  { value: "ogrenci", label: "Öğrenci" },
];

const SAMPLE_TOPICS = [
  "İnsanlar finansal özgürlük için yanlış sırayla adım atıyor",
  "ChatGPT'yi günde 6 saat kullanıyorum, 3 ay sonra fark ettiğim şey",
  "Türkiye'de girişimci olmanın yurt dışındakinden farklı tek şeyi",
  "30 yaşımda öğrendiğim ve keşke 20'mde bilsem dediğim 1 şey",
  "Sosyal medya algoritması neyi seviyor — kimse açıkça söylemiyor",
];

export default function ScriptsClient() {
  const toast = useToast();
  const searchParams = useSearchParams();

  const [topic, setTopic] = useState("");
  const [duration, setDuration] = useState<Duration>("medium");
  const [tone, setTone] = useState<Tone>("viral");
  const [audience, setAudience] = useState<Audience>("herkes");
  const [result, setResult] = useState<ScriptResult | null>(null);
  const [readMode, setReadMode] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Pre-fill topic when arriving via Trend Radar deep link (?topic=...)
  useEffect(() => {
    const t = searchParams.get("topic");
    if (t) {
      setTopic(t.slice(0, 500));
    }
  }, [searchParams]);

  const genMutation = useMutation({
    mutationFn: async (): Promise<ScriptResult> => {
      const res = await fetch("/api/scripts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, duration, tone, audience }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "AI üretemedi");
      return data.data as ScriptResult;
    },
    onSuccess: (data) => {
      setResult(data);
      toast.success("Senaryo hazır", { description: `~${data.estimatedDuration} saniye, ${data.readingPace}` });
    },
    onError: (err) => {
      toast.error("Senaryo üretilemedi", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  async function copy(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      toast.error("Kopyalanamadı");
    }
  }

  return (
    <div className="relative mx-auto max-w-4xl space-y-8 p-6">
      {/* Background mesh */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 left-20 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="absolute -top-10 right-10 h-72 w-72 rounded-full bg-fuchsia-500/8 blur-3xl" />
      </div>

      {/* Header */}
      <div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
          <span>✨</span>
          Yeni Teknoloji · Rakipte yok
        </div>
        <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">
          AI{" "}
          <span className="bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400 bg-clip-text text-transparent">
            Senaryo Yazarı
          </span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
          Konu yaz → AI sana viral mekanikli senaryo üretir. Telefonla okuyup
          kaydedersin, ClipForge klibe çevirir.{" "}
          <strong className="text-zinc-200">&ldquo;Hangi konuyu konuşacağım&rdquo;</strong> problemini öldürür.
        </p>
      </div>

      {/* Input form */}
      <div className="space-y-5 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 shadow-2xl">
        {/* Topic input */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              1. Ne hakkında konuşmak istiyorsun?
            </label>
            <span className="text-[10px] text-zinc-600">{topic.length} / 500</span>
          </div>
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Örn: Türk gençleri yurtdışına gitmek istiyor ama gerçek sorun şu..."
            rows={3}
            maxLength={500}
            className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            <span className="text-[10px] text-zinc-600">Örnekler:</span>
            {SAMPLE_TOPICS.slice(0, 3).map((sample, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setTopic(sample)}
                className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[10px] text-zinc-400 transition hover:border-violet-500/40 hover:text-zinc-200"
              >
                {sample.slice(0, 40)}…
              </button>
            ))}
          </div>
        </div>

        {/* Duration */}
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            2. Süre
          </label>
          <div className="grid grid-cols-3 gap-2">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setDuration(opt.value)}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left transition",
                  duration === opt.value
                    ? "border-violet-500 bg-violet-500/15"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{opt.icon}</span>
                  <span className="text-sm font-semibold text-white">{opt.label}</span>
                </div>
                <p className="mt-0.5 text-[10px] text-zinc-500">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Tone */}
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            3. Ton
          </label>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {TONE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTone(opt.value)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 transition",
                  tone === opt.value
                    ? "border-violet-500 bg-violet-500/15"
                    : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                )}
              >
                <span className="text-lg">{opt.icon}</span>
                <span className="text-[11px] font-medium text-zinc-200">{opt.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Audience */}
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            4. Hedef kitle
          </label>
          <div className="flex flex-wrap gap-1.5">
            {AUDIENCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setAudience(opt.value)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                  audience === opt.value
                    ? "border-violet-500 bg-violet-500/15 text-white"
                    : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Generate button */}
        <button
          type="button"
          onClick={() => genMutation.mutate()}
          disabled={topic.trim().length < 5 || genMutation.isPending}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition",
            topic.trim().length >= 5 && !genMutation.isPending
              ? "bg-gradient-to-r from-violet-600 to-pink-600 text-white shadow-lg shadow-violet-500/30 hover:from-violet-500 hover:to-pink-500"
              : "bg-zinc-800 text-zinc-600"
          )}
        >
          {genMutation.isPending ? (
            <>
              <Spinner />
              Senaryo yazılıyor…
            </>
          ) : (
            <>
              <SparkleIcon />
              Senaryo Üret
            </>
          )}
        </button>
      </div>

      {/* Result */}
      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-5"
          >
            {/* Meta strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/[0.06] to-pink-500/[0.04] p-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <Meta icon="⏱️" label="Süre" value={`~${result.estimatedDuration}s`} />
                <Meta icon="📊" label="Hız" value={result.readingPace} />
                <Meta icon="🧬" label="Mekanik" value={result.expectedViralPattern} />
              </div>
              <button
                type="button"
                onClick={() => setReadMode((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  readMode
                    ? "bg-violet-600 text-white hover:bg-violet-500"
                    : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-600 hover:text-white"
                )}
              >
                {readMode ? "📝 Edit modu" : "🎥 Okuma modu"}
              </button>
            </div>

            {readMode ? (
              <ReadMode result={result} />
            ) : (
              <>
                {/* Structured view */}
                <ScriptSection
                  label="HOOK (İlk 3 saniye)"
                  accent="violet"
                  value={result.hook}
                  copied={copiedKey === "hook"}
                  onCopy={() => copy("hook", result.hook)}
                />

                {result.beats.map((beat, i) => (
                  <ScriptSection
                    key={i}
                    label={`VURUŞ ${i + 1}`}
                    accent="zinc"
                    value={beat}
                    copied={copiedKey === `beat-${i}`}
                    onCopy={() => copy(`beat-${i}`, beat)}
                  />
                ))}

                <ScriptSection
                  label="CTA (Çağrı)"
                  accent="pink"
                  value={result.cta}
                  copied={copiedKey === "cta"}
                  onCopy={() => copy("cta", result.cta)}
                />

                {/* Performance tip */}
                {result.performanceTip && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-4">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-400">
                      🎬 Kayıt İpucu
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-200">
                      {result.performanceTip}
                    </p>
                  </div>
                )}

                {/* Bottom actions */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copy("all", result.fullScript)}
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                  >
                    📋 {copiedKey === "all" ? "Kopyalandı" : "Tüm senaryo"}
                  </button>
                  <Link
                    href="/new"
                    className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-violet-500"
                  >
                    🎥 Şimdi kaydet ve yükle →
                  </Link>
                  <button
                    type="button"
                    onClick={() => genMutation.mutate()}
                    className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                  >
                    🔄 Yeniden üret
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Help block */}
      {!result && (
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-5">
          <h3 className="mb-2 text-sm font-semibold text-zinc-200">💡 Nasıl çalışır?</h3>
          <ol className="space-y-1.5 text-xs leading-relaxed text-zinc-400">
            <li>
              <strong className="text-zinc-300">1.</strong> Konunu yaz + parametreleri seç
            </li>
            <li>
              <strong className="text-zinc-300">2.</strong> AI sana viral mekanikli senaryo üretir (hook + vuruşlar + CTA)
            </li>
            <li>
              <strong className="text-zinc-300">3.</strong> "Okuma modu"na geçip telefonunla kameraya bakıp oku + kaydet
            </li>
            <li>
              <strong className="text-zinc-300">4.</strong> Videoyu `/new`'den yükle → ClipForge klibe çevirir
            </li>
          </ol>
          <p className="mt-3 text-[11px] text-zinc-600">
            Bu, içerik üretiminin en zor adımını ortadan kaldırır: <em>"konuya karar verme + senaryo yazma"</em>.
          </p>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Read mode (teleprompter-like, big text)
// ---------------------------------------------------------------------------

function ReadMode({ result }: { result: ScriptResult }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="space-y-6 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-zinc-950 via-zinc-900 to-violet-950/30 p-8"
    >
      <div className="space-y-6">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-violet-400">
            HOOK
          </p>
          <p className="text-2xl font-bold leading-tight text-white sm:text-3xl">
            {result.hook}
          </p>
        </div>

        {result.beats.map((beat, i) => (
          <div key={i}>
            <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              VURUŞ {i + 1}
            </p>
            <p className="text-xl leading-relaxed text-zinc-100 sm:text-2xl">
              {beat}
            </p>
          </div>
        ))}

        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-pink-400">
            CTA
          </p>
          <p className="text-2xl font-semibold leading-tight text-white sm:text-3xl">
            {result.cta}
          </p>
        </div>
      </div>

      <p className="border-t border-zinc-800 pt-4 text-center text-[11px] text-zinc-600">
        🎥 Telefonu önüne koy, kameraya bak, bu metni oku
      </p>
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------

function ScriptSection({
  label,
  accent,
  value,
  copied,
  onCopy,
}: {
  label: string;
  accent: "violet" | "pink" | "zinc";
  value: string;
  copied: boolean;
  onCopy: () => void;
}) {
  const accentColor =
    accent === "violet"
      ? "text-violet-400"
      : accent === "pink"
      ? "text-pink-400"
      : "text-zinc-500";

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-2 flex items-center justify-between">
        <p className={cn("text-[10px] font-semibold uppercase tracking-widest", accentColor)}>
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
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">{value}</p>
    </div>
  );
}

function Meta({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span>{icon}</span>
      <span className="text-zinc-500">{label}:</span>
      <span className="font-medium text-zinc-200">{value}</span>
    </div>
  );
}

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
