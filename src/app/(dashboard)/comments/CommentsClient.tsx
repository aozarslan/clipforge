"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

type Style = "friendly" | "professional" | "witty";
type Sentiment = "positive" | "neutral" | "negative" | "spam";

interface Reply {
  style: Style;
  text: string;
}

interface Response {
  sentiment: Sentiment;
  replies: Reply[];
  promptVersion: string;
}

const STYLE_META: Record<Style, { label: string; icon: string; color: string }> = {
  friendly: { label: "Samimi", icon: "🤝", color: "from-emerald-500 to-teal-500" },
  professional: { label: "Profesyonel", icon: "💼", color: "from-blue-500 to-indigo-500" },
  witty: { label: "Esprili", icon: "🎭", color: "from-amber-500 to-orange-500" },
};

const SENTIMENT_META: Record<Sentiment, { label: string; color: string; icon: string }> = {
  positive: { label: "Pozitif", color: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300", icon: "😊" },
  neutral: { label: "Nötr", color: "border-zinc-700 bg-zinc-800 text-zinc-300", icon: "😐" },
  negative: { label: "Negatif", color: "border-red-500/40 bg-red-500/10 text-red-300", icon: "😟" },
  spam: { label: "Spam", color: "border-amber-500/40 bg-amber-500/10 text-amber-300", icon: "🚫" },
};

export default function CommentsClient() {
  const toast = useToast();
  const [comment, setComment] = useState("");
  const [context, setContext] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  const gen = useMutation({
    mutationFn: async (): Promise<Response> => {
      const res = await fetch("/api/comments/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment, context: context || undefined }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error);
      return data.data as Response;
    },
    onSuccess: () => toast.success("3 yanıt taslağı hazır"),
    onError: (e) => toast.error("Üretilemedi", { description: e instanceof Error ? e.message : undefined }),
  });

  async function copy(text: string, id: string) {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
    toast.success("Kopyalandı");
  }

  return (
    <div className="relative mx-auto max-w-3xl space-y-5 p-3 sm:space-y-8 sm:p-6">
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-20 left-1/3 h-72 w-72 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-emerald-300">
          <span>💬</span>
          Comment Drafter
        </div>
        <h1 className="text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl md:text-4xl">
          Yoruma{" "}
          <span className="bg-gradient-to-r from-emerald-400 to-teal-400 bg-clip-text text-transparent">
            akıllı yanıt
          </span>
        </h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-zinc-400 sm:text-sm">
          Gelen yorumu yapıştır → AI duygu analizi + 3 farklı tarzda yanıt
          taslağı. Topluluk yönetimi otomasyonu.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.05 }}
        className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 sm:p-6"
      >
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Gelen yorum
          </label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Örn: Bu klip çok güzel olmuş ama altyazılar biraz hızlı geçiyor gibi geldi"
            rows={3}
            maxLength={800}
            className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Klip bağlamı (opsiyonel)
          </label>
          <input
            type="text"
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Klibin konusunu kısaca yaz — daha alakalı yanıt için"
            maxLength={400}
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-emerald-500"
          />
        </div>
        <button
          type="button"
          onClick={() => gen.mutate()}
          disabled={comment.trim().length < 2 || gen.isPending}
          className={cn(
            "flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition active:scale-[0.98]",
            comment.trim().length >= 2 && !gen.isPending
              ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/30 hover:from-emerald-500 hover:to-teal-500"
              : "bg-zinc-800 text-zinc-600"
          )}
        >
          {gen.isPending ? "AI 3 yanıt yazıyor…" : "✨ Yanıt taslağı üret"}
        </button>
      </motion.div>

      <AnimatePresence>
        {gen.data && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            {/* Sentiment chip */}
            <div className="flex items-center gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Duygu analizi:
              </p>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold",
                  SENTIMENT_META[gen.data.sentiment].color
                )}
              >
                {SENTIMENT_META[gen.data.sentiment].icon} {SENTIMENT_META[gen.data.sentiment].label}
              </span>
            </div>

            {/* Reply variants */}
            {gen.data.replies.map((r, i) => {
              const meta = STYLE_META[r.style];
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/60"
                >
                  <div className={cn("flex items-center justify-between bg-gradient-to-r p-2.5", meta.color)}>
                    <div className="flex items-center gap-2 text-white">
                      <span className="text-base">{meta.icon}</span>
                      <span className="text-xs font-bold">{meta.label}</span>
                    </div>
                  </div>
                  <div className="p-4">
                    <p className="mb-3 text-sm leading-relaxed text-zinc-100">{r.text}</p>
                    <button
                      type="button"
                      onClick={() => copy(r.text, `r${i}`)}
                      className="w-full rounded-lg border border-zinc-700 bg-zinc-900 py-2 text-[11px] font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white"
                    >
                      {copied === `r${i}` ? "✓ Kopyalandı" : "📋 Kopyala"}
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
