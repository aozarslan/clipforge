"use client";

/**
 * AI Director UI — input topic, niche, duration. Renders the AI plan as a
 * sahne-by-sahne breakdown with copy buttons, B-roll preview link, and a
 * "Voice-over yap" action that pipes into /api/voiceover.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

interface SceneOut {
  timeRange: string;
  shot: string;
  vo: string;
  subtitle: string;
  brollKeywords: string[];
}

interface DirectorPlan {
  title: string;
  logline: string;
  hook: string;
  scenes: SceneOut[];
  musicMood: string;
  musicBpmRange: [number, number];
  caption: string;
  hashtags: string[];
  cta: string;
  durationSec: number;
}

const DURATIONS = [15, 30, 60] as const;

const MOOD_PILL: Record<string, string> = {
  energetic: "bg-amber-500/15 text-amber-300 ring-amber-500/30",
  reflective: "bg-violet-500/15 text-violet-300 ring-violet-500/30",
  comedic: "bg-pink-500/15 text-pink-300 ring-pink-500/30",
  dramatic: "bg-red-500/15 text-red-300 ring-red-500/30",
  educational: "bg-cyan-500/15 text-cyan-300 ring-cyan-500/30",
  lifestyle: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
};

export default function DirectorClient() {
  const toast = useToast();
  const [topic, setTopic] = useState("");
  const [niche, setNiche] = useState("");
  const [duration, setDuration] = useState<15 | 30 | 60>(30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<DirectorPlan | null>(null);
  /** Streamed raw text — preview while waiting for full JSON parse */
  const [streamPreview, setStreamPreview] = useState<string>("");

  async function generate() {
    if (busy || topic.trim().length < 5) return;
    setBusy(true);
    setError(null);
    setPlan(null);
    setStreamPreview("");
    try {
      // Use the streaming endpoint — server pushes tokens via SSE so the
      // user sees progress instead of a 5-10s frozen button.
      const res = await fetch("/api/director/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topic.trim(),
          niche: niche.trim() || undefined,
          durationSec: duration,
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ error: "Hata" }));
        throw new Error(j.error ?? `HTTP ${res.status}`);
      }
      if (!res.body) {
        throw new Error("Stream gövdesi yok");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let donePlan: DirectorPlan | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE frames are separated by blank line. Process each fully-received
        // frame; keep partial in `buffer`.
        let nlIdx: number;
        // eslint-disable-next-line no-cond-assign
        while ((nlIdx = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, nlIdx);
          buffer = buffer.slice(nlIdx + 2);
          const lines = frame.split("\n");
          let event = "message";
          let data = "";
          for (const line of lines) {
            if (line.startsWith("event:")) event = line.slice(6).trim();
            else if (line.startsWith("data:"))
              data += line.slice(5).trim();
          }
          if (!data) continue;
          try {
            const parsed = JSON.parse(data);
            if (event === "delta" && typeof parsed.text === "string") {
              setStreamPreview((prev) => prev + parsed.text);
            } else if (event === "done" && parsed.plan) {
              donePlan = parsed.plan as DirectorPlan;
            } else if (event === "error") {
              throw new Error(parsed.error ?? "Stream hatası");
            }
          } catch (e) {
            // If JSON.parse fails on a fragment, just skip it
            if (event === "error") {
              throw e instanceof Error ? e : new Error(String(e));
            }
          }
        }
      }

      if (!donePlan) {
        throw new Error("Plan üretilemedi — stream done event'i gelmedi");
      }
      setPlan(donePlan);
      setStreamPreview("");
      toast.success("Plan hazır");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hata");
    } finally {
      setBusy(false);
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text);
    toast.success(`${label} kopyalandı`);
  }

  async function voiceover(text: string) {
    if (!text.trim()) return;
    toast.success("Voice-over üretiliyor…");
    try {
      const res = await fetch("/api/voiceover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voice: "tr-female" }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({ error: "Hata" }));
        throw new Error(j.error ?? "Hata");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      void audio.play();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Voice-over hatası");
    }
  }

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-violet-600/10 blur-3xl" />
        <div className="absolute bottom-0 -left-24 h-72 w-72 rounded-full bg-pink-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-4xl space-y-5 p-3 sm:space-y-7 sm:p-6">
        <motion.header
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
            </span>
            AI Director
          </div>
          <h1 className="bg-gradient-to-r from-white via-violet-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
            Konuyu yaz, kameranın önünde durmaya hazır ol
          </h1>
          <p className="mt-2 max-w-2xl text-xs text-zinc-400 sm:text-sm">
            Konu + niche + süre → sahne sahne shot list, voice-over metni,
            B-roll anahtar kelimeleri, müzik mood&apos;u, caption + hashtag.
            1 kredi.
          </p>
        </motion.header>

        {/* Input */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6"
        >
          <div>
            <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Konu
            </label>
            <textarea
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Örn: Yeni başlayanlar için 3 yaygın TikTok hatası"
              rows={2}
              maxLength={300}
              className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Niche (opsiyonel)
              </label>
              <input
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Örn: B2B SaaS founder, yemek vloggeri"
                maxLength={120}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Süre
              </label>
              <div className="flex gap-1 rounded-xl border border-zinc-800 bg-zinc-950 p-1">
                {DURATIONS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDuration(d)}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95",
                      duration === d
                        ? "bg-violet-600 text-white"
                        : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                    )}
                  >
                    {d}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={generate}
            disabled={busy || topic.trim().length < 5}
            className={cn(
              "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition active:scale-[0.98]",
              !busy && topic.trim().length >= 5
                ? "bg-gradient-to-r from-violet-600 to-pink-600 text-white shadow-lg shadow-violet-500/30 hover:from-violet-500 hover:to-pink-500"
                : "bg-zinc-800 text-zinc-600"
            )}
          >
            {busy ? "AI yönetmen düşünüyor…" : "🎬 Plan üret"}
          </button>

          {error && (
            <p className="rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
              ⚠️ {error}
            </p>
          )}
        </motion.div>

        {/* Stream preview — visible while tokens arriving */}
        <AnimatePresence>
          {busy && streamPreview && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl border border-violet-500/30 bg-violet-500/[0.04] p-4"
            >
              <div className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-violet-300">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
                </span>
                Yönetmen akışı… {streamPreview.length} karakter
              </div>
              <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-zinc-400">
                {streamPreview.slice(-1200)}
              </pre>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Plan */}
        <AnimatePresence mode="wait">
          {plan && (
            <motion.div
              key={plan.title}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.4 }}
              className="space-y-4"
            >
              {/* Header card */}
              <div className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/80 to-zinc-950 p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold text-white sm:text-lg">
                      {plan.title || "Başlıksız"}
                    </h2>
                    <p className="mt-1 text-xs text-zinc-400">
                      {plan.logline}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest ring-1",
                      MOOD_PILL[plan.musicMood] ?? MOOD_PILL.lifestyle
                    )}
                  >
                    {plan.musicMood} · {plan.musicBpmRange[0]}-{plan.musicBpmRange[1]} BPM
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-violet-300">
                    🎯 Hook (0-3s)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-zinc-100">
                    {plan.hook}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => copy(plan.hook, "Hook")}
                      className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white"
                    >
                      Hook kopyala
                    </button>
                    <button
                      type="button"
                      onClick={() => voiceover(plan.hook)}
                      className="rounded-lg border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[10px] font-semibold text-violet-200 transition active:scale-95 hover:bg-violet-500/20"
                    >
                      🔊 Voice-over yap
                    </button>
                  </div>
                </div>
              </div>

              {/* Scenes */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-zinc-400">
                  Sahne sahne
                </h3>
                <ol className="space-y-2">
                  {plan.scenes.map((s, i) => (
                    <li
                      key={i}
                      className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-3 sm:p-4"
                    >
                      <div className="flex items-start gap-3">
                        <span className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-zinc-800 px-2 text-xs font-black text-zinc-200">
                          {s.timeRange || `S${i + 1}`}
                        </span>
                        <div className="min-w-0 flex-1 space-y-2">
                          {s.shot && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-violet-400">
                                🎥 Çekim
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-200">
                                {s.shot}
                              </p>
                            </div>
                          )}
                          {s.vo && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                                🎙️ Voice-over
                              </p>
                              <p className="mt-0.5 whitespace-pre-wrap text-xs text-zinc-200">
                                {s.vo}
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => copy(s.vo, "VO")}
                                  className="rounded-md bg-zinc-800 px-2 py-0.5 text-[9px] font-bold text-zinc-300 hover:bg-zinc-700"
                                >
                                  Kopyala
                                </button>
                                <button
                                  type="button"
                                  onClick={() => voiceover(s.vo)}
                                  className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold text-emerald-300 hover:bg-emerald-500/25"
                                >
                                  🔊 Seslendir
                                </button>
                              </div>
                            </div>
                          )}
                          {s.subtitle && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-pink-400">
                                📺 Altyazı
                              </p>
                              <p className="mt-0.5 text-xs text-zinc-200">
                                {s.subtitle}
                              </p>
                            </div>
                          )}
                          {s.brollKeywords.length > 0 && (
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                                🎞️ B-roll
                              </p>
                              <div className="mt-0.5 flex flex-wrap gap-1">
                                {s.brollKeywords.map((k) => (
                                  <a
                                    key={k}
                                    href={`https://www.pexels.com/search/videos/${encodeURIComponent(k)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200 ring-1 ring-amber-500/30 hover:bg-amber-500/20"
                                  >
                                    #{k}
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Caption + Hashtags + CTA */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                    Caption
                  </p>
                  <p className="mt-1 text-sm text-zinc-200">{plan.caption}</p>
                  <button
                    type="button"
                    onClick={() => copy(plan.caption, "Caption")}
                    className="mt-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white"
                  >
                    Kopyala
                  </button>
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                    CTA
                  </p>
                  <p className="mt-1 text-sm text-zinc-200">{plan.cta}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {plan.hashtags.map((h) => (
                      <span
                        key={h}
                        className="rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold text-violet-200 ring-1 ring-violet-500/30"
                      >
                        #{h}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => copy(plan.hashtags.map((h) => `#${h}`).join(" "), "Hashtag'ler")}
                    className="mt-2 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white"
                  >
                    Hashtag&apos;leri kopyala
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
