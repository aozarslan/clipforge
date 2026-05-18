"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

type Tone = "viral" | "storytelling" | "educational" | "provocative" | "humor" | "business";

interface Variant {
  tone: Tone;
  text: string;
  viralScore: number;
  audience: string;
}

interface Response {
  variants: Variant[];
  promptVersion: string;
}

const TONE_META: Record<Tone, { label: string; icon: string; color: string; description: string }> = {
  viral: { label: "Viral", icon: "🔥", color: "from-pink-500 to-violet-500", description: "Scroll-stop tonu" },
  storytelling: { label: "Hikaye", icon: "📖", color: "from-amber-500 to-orange-500", description: "Kişisel anlatım" },
  educational: { label: "Eğitici", icon: "📚", color: "from-blue-500 to-cyan-500", description: "Bilgi yoğun" },
  provocative: { label: "İddialı", icon: "🎯", color: "from-red-500 to-pink-500", description: "Tartışma yaratır" },
  humor: { label: "Mizahi", icon: "😂", color: "from-yellow-500 to-amber-500", description: "Komedi tonu" },
  business: { label: "İş", icon: "💼", color: "from-emerald-500 to-teal-500", description: "Profesyonel" },
};

export default function CaptionsClient() {
  const toast = useToast();
  const [topic, setTopic] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const gen = useMutation({
    mutationFn: async (): Promise<Response> => {
      const res = await fetch("/api/captions/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data as Response;
    },
    onSuccess: () => toast.success("6 caption hazır"),
    onError: (e) => toast.error("Üretilemedi", { description: e instanceof Error ? e.message : undefined }),
  });

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
      toast.success("Kopyalandı");
    } catch {
      toast.error("Kopyalanamadı");
    }
  }

  return (
    <div className="relative mx-auto max-w-4xl space-y-5 p-3 sm:space-y-8 sm:p-6">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 right-20 h-72 w-72 rounded-full bg-pink-500/10 blur-3xl" />
        <div className="absolute -top-10 left-10 h-72 w-72 rounded-full bg-violet-500/10 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-pink-500/30 bg-pink-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-pink-300">
          <span>📝</span>
          Caption Studio
        </div>
        <h1 className="text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl md:text-4xl">
          Tek konu,{" "}
          <span className="bg-gradient-to-r from-pink-400 via-fuchsia-400 to-violet-400 bg-clip-text text-transparent">
            6 farklı ton
          </span>
        </h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
          Konunu yaz → AI sana 6 farklı audience&apos;a hitap eden caption
          variantı üretir. Hangisi senin tarzına uyuyorsa onu seç.
        </p>
      </motion.div>

      {/* Input */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6"
      >
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Konu
          </label>
          <span className="text-[10px] text-zinc-600">{topic.length} / 500</span>
        </div>
        <textarea
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Örn: AI iş hayatımı nasıl değiştirdi, gerçek deneyim"
          rows={3}
          maxLength={500}
          className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-pink-500"
        />
        <button
          type="button"
          onClick={() => gen.mutate()}
          disabled={topic.trim().length < 5 || gen.isPending}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition active:scale-[0.98]",
            topic.trim().length >= 5 && !gen.isPending
              ? "bg-gradient-to-r from-pink-600 to-violet-600 text-white shadow-lg shadow-pink-500/30 hover:from-pink-500 hover:to-violet-500"
              : "bg-zinc-800 text-zinc-600"
          )}
        >
          {gen.isPending ? "AI 6 caption yazıyor…" : "✨ Caption'lar üret"}
        </button>
      </motion.div>

      {/* Results */}
      <AnimatePresence>
        {gen.data && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="grid gap-3 sm:grid-cols-2"
          >
            {gen.data.variants.map((v, i) => {
              const meta = TONE_META[v.tone];
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60"
                >
                  <div className={cn("flex items-center justify-between bg-gradient-to-r p-3", meta.color)}>
                    <div className="flex items-center gap-2 text-white">
                      <span className="text-lg">{meta.icon}</span>
                      <span className="text-sm font-bold">{meta.label}</span>
                    </div>
                    <span className="rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-extrabold text-white backdrop-blur">
                      🔥 {v.viralScore}
                    </span>
                  </div>
                  <div className="p-4">
                    <p className="mb-3 text-sm leading-relaxed text-zinc-100">{v.text}</p>
                    <p className="mb-3 text-[10px] text-zinc-500">👤 {v.audience}</p>
                    <button
                      type="button"
                      onClick={() => copy(v.text, `v${i}`)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 py-2 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                    >
                      {copied === `v${i}` ? "✓ Kopyalandı" : "📋 Kopyala"}
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
