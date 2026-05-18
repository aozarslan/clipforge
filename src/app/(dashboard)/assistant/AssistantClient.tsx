"use client";

/**
 * AI Assistant chat UI. Single-thread conversation, auto-scrolls, shows tool
 * call indicators while GPT is querying user data.
 *
 * Quick-start prompts (chips) seed common questions for first-time users.
 */

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface Message {
  role: "user" | "assistant";
  content: string;
  toolCalls?: Array<{ name: string }>;
}

const QUICK_PROMPTS = [
  { icon: "🔥", text: "Bu ay en iyi hook pattern'im hangisi?" },
  { icon: "📊", text: "Yayınladığım kliplerin toplam görüntülenmesi?" },
  { icon: "📅", text: "Önümüzdeki 14 gün hangi prime-time'lar boş?" },
  { icon: "💬", text: "Feedback dağılımım nasıl, eleştirilen target ne?" },
  { icon: "🎯", text: "En son 5 viral klibim hangisi?" },
];

const TOOL_LABEL: Record<string, { icon: string; label: string }> = {
  get_my_recent_clips: { icon: "🎬", label: "Klipleri tarıyor" },
  get_top_hook_patterns: { icon: "🎯", label: "Hook pattern'leri analiz ediyor" },
  get_my_analytics_summary: { icon: "📊", label: "Analytics topluyor" },
  get_unfilled_calendar_slots: { icon: "📅", label: "Takvimi kontrol ediyor" },
  get_feedback_breakdown: { icon: "💬", label: "Feedback dağılımı çıkarıyor" },
};

export default function AssistantClient() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, busy]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next: Message[] = [...messages, { role: "user", content: text.trim() }];
    setMessages(next);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/content-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Cevap alınamadı");
      setMessages((cur) => [
        ...cur,
        {
          role: "assistant",
          content: json.data.reply,
          toolCalls: json.data.toolCalls,
        },
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hata");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-[calc(100vh-3.5rem)] flex-col bg-zinc-950 text-zinc-100">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/4 h-80 w-80 rounded-full bg-violet-600/8 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-pink-500/8 blur-3xl" />
      </div>

      <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col p-3 sm:p-6">
        {/* Hero (only when conversation empty) */}
        {messages.length === 0 && (
          <motion.header
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="space-y-2 pb-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-violet-300">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-75" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-violet-500" />
              </span>
              AI Asistan
            </div>
            <h1 className="bg-gradient-to-r from-white via-violet-100 to-pink-200 bg-clip-text text-2xl font-black tracking-tight text-transparent sm:text-3xl md:text-4xl">
              Verinle konuş
            </h1>
            <p className="max-w-2xl text-xs text-zinc-400 sm:text-sm">
              GPT-4 senin kliplerini, hook tercihlerini, analytics&apos;ini
              biliyor. Sor — verinden gelen cevabı ver.
            </p>
          </motion.header>
        )}

        {/* Messages */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-3 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900/30 p-3 sm:p-4"
          style={{ minHeight: "240px" }}
        >
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 py-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 text-2xl shadow-lg shadow-violet-500/20">
                🤖
              </div>
              <p className="text-xs text-zinc-500">
                Bir soru seç veya kendin yaz
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q.text}
                    type="button"
                    onClick={() => send(q.text)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-[11px] text-zinc-300 transition active:scale-95 hover:border-violet-500/40 hover:text-white"
                  >
                    <span>{q.icon}</span>
                    {q.text}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={cn("flex gap-2", m.role === "user" && "justify-end")}
                >
                  {m.role === "assistant" && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-sm">
                      🤖
                    </div>
                  )}
                  <div
                    className={cn(
                      "max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm",
                      m.role === "user"
                        ? "bg-violet-600 text-white"
                        : "bg-zinc-800/80 text-zinc-100"
                    )}
                  >
                    {m.toolCalls && m.toolCalls.length > 0 && (
                      <div className="mb-1.5 flex flex-wrap gap-1">
                        {m.toolCalls.map((tc, idx) => {
                          const meta = TOOL_LABEL[tc.name];
                          return (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded-full bg-zinc-900/80 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-violet-300"
                            >
                              {meta?.icon ?? "🔧"} {meta?.label ?? tc.name}
                            </span>
                          );
                        })}
                      </div>
                    )}
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          )}

          {busy && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex gap-2"
            >
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-sm">
                🤖
              </div>
              <div className="rounded-2xl bg-zinc-800/80 px-3 py-2.5">
                <div className="flex gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.3s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.15s]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400" />
                </div>
              </div>
            </motion.div>
          )}
        </div>

        {error && (
          <p className="mt-2 rounded-xl border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">
            ⚠️ {error}
          </p>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="mt-3 flex items-end gap-2"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Verine bir soru sor…"
            rows={2}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            className="flex-1 resize-none rounded-2xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
            disabled={busy}
            maxLength={2000}
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="rounded-2xl bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-violet-500/20 transition active:scale-95 hover:from-violet-500 hover:to-pink-500 disabled:opacity-50"
          >
            {busy ? "…" : "Sor"}
          </button>
        </form>
      </div>
    </div>
  );
}
