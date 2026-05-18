"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import type { ClipData } from "./types";

interface Props {
  clipId: string;
  /** Called after a successful chat action so the parent can refresh derived state. */
  onClipUpdate: (changes: Partial<ClipData>) => void;
}

type Role = "user" | "ai";

interface Msg {
  id: string;
  role: Role;
  text: string;
  actions?: { tool: string; summary: string }[];
}

interface ChatResponse {
  reply: string;
  actions: { tool: string; summary: string }[];
  clip: {
    id: string;
    caption: { text: string };
    hook: { text: string };
    hashtags: string[];
  };
}

const QUICK_PROMPTS = [
  "Caption'a emoji ekle",
  "Hook'u daha agresif yap",
  "Fitness hashtag'leri ekle",
  "Hashtag'leri komedi için yeniden yaz",
  "Caption'ı kısalt, daha vurucu yap",
  "Son 3 saniyeyi at",
  "Başını 2 saniye kısalt",
];

/**
 * Conversational AI editor surface for a single clip.
 *
 * The user types/speaks an instruction in Turkish; GPT-4o interprets and
 * executes tools (caption edit, hashtag swap, auto-emoji, etc.). UI updates
 * the parent ClipCard state on each successful action.
 *
 * Pitched as "AI digital employee" — social media managers can describe edits
 * naturally instead of clicking through forms.
 */
export default function AIChat({ clipId, onClipUpdate }: Props) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const chatMutation = useMutation({
    mutationFn: async (message: string): Promise<ChatResponse> => {
      const res = await fetch(`/api/clips/${clipId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error ?? "Chat hatası");
      return data.data as ChatResponse;
    },
    onSuccess: (data) => {
      const replyMsg: Msg = {
        id: crypto.randomUUID(),
        role: "ai",
        text: data.reply,
        actions: data.actions,
      };
      setMessages((prev) => [...prev, replyMsg]);
      // Propagate changes up so ClipCard refreshes its caption/hook/hashtags
      onClipUpdate({
        caption: data.clip.caption,
        hook: { text: data.clip.hook.text },
        hashtags: data.clip.hashtags,
      });
    },
    onError: (err) => {
      const msg: Msg = {
        id: crypto.randomUUID(),
        role: "ai",
        text: err instanceof Error ? err.message : "Bir hata oluştu, tekrar dene.",
      };
      setMessages((prev) => [...prev, msg]);
    },
  });

  // Auto-scroll to bottom on new message
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, chatMutation.isPending]);

  // Focus input on open
  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 100);
      return () => clearTimeout(t);
    }
  }, [open]);

  function send(text?: string) {
    const value = (text ?? input).trim();
    if (!value || chatMutation.isPending) return;
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), role: "user", text: value }]);
    setInput("");
    chatMutation.mutate(value);
  }

  return (
    <>
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2.5 rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/10 to-pink-500/10 px-3 py-2.5 text-left transition hover:from-violet-500/15 hover:to-pink-500/15"
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-sm">
          🤖
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold text-white">AI Editör'e konuş</span>
          <span className="text-[11px] text-zinc-400">
            "Caption'a emoji ekle, hook'u daha agresif yap…"
          </span>
        </span>
        <svg className="h-4 w-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      {/* Drawer / Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="chat-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end justify-end bg-black/60 backdrop-blur-sm sm:items-stretch"
            onClick={() => setOpen(false)}
          >
            <motion.aside
              key="chat-drawer"
              initial={{ x: 32, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: 32, opacity: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[85vh] w-full max-w-md flex-col rounded-t-2xl border border-zinc-800 bg-zinc-950 shadow-2xl sm:h-full sm:max-w-sm sm:rounded-none sm:border-l"
            >
              {/* Header */}
              <header className="flex items-center justify-between border-b border-zinc-800 px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-violet-500 to-pink-500 text-sm">
                    🤖
                  </span>
                  <div>
                    <h2 className="text-sm font-semibold text-white">AI Editör</h2>
                    <p className="text-[10px] text-zinc-500">Bu klibe ne yapmamı istersin?</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-900 hover:text-white"
                  aria-label="Kapat"
                >
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </header>

              {/* Messages */}
              <div
                ref={scrollRef}
                className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
              >
                {messages.length === 0 && !chatMutation.isPending && (
                  <div className="space-y-3 pb-4">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-3 text-xs text-zinc-400">
                      Selam! 👋 Bu klibi nasıl düzenlemek istediğini söyle. Birden
                      fazla değişikliği aynı anda yapabilirim — örneğin{" "}
                      <span className="text-zinc-200">
                        "caption'a emoji ekle ve fitness hashtag'leri yaz"
                      </span>{" "}
                      gibi.
                    </div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
                      Hızlı komutlar
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_PROMPTS.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => send(p)}
                          className="rounded-full border border-zinc-800 bg-zinc-900/80 px-3 py-1 text-[11px] text-zinc-300 transition hover:border-violet-500/40 hover:bg-violet-500/10 hover:text-white"
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m) => (
                  <Bubble key={m.id} msg={m} />
                ))}

                {chatMutation.isPending && (
                  <div className="flex items-center gap-2 px-2">
                    <span className="inline-flex items-center gap-1">
                      <Dot delay={0} />
                      <Dot delay={120} />
                      <Dot delay={240} />
                    </span>
                    <span className="text-[11px] text-zinc-500">AI düşünüyor…</span>
                  </div>
                )}
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send();
                }}
                className="border-t border-zinc-800 bg-zinc-900/40 p-3"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    placeholder="Bir şey iste… (Shift+Enter = yeni satır)"
                    rows={2}
                    maxLength={800}
                    className="flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    disabled={!input.trim() || chatMutation.isPending}
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
                      input.trim() && !chatMutation.isPending
                        ? "bg-violet-600 text-white hover:bg-violet-500"
                        : "bg-zinc-800 text-zinc-600"
                    )}
                    aria-label="Gönder"
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.125A59.769 59.769 0 0121.485 12 59.768 59.768 0 013.27 20.875L5.999 12zm0 0h7.5" />
                    </svg>
                  </button>
                </div>
                <p className="mt-1.5 text-[10px] text-zinc-600">
                  Birden çok komutu virgülle ayırarak tek mesajda yazabilirsin
                </p>
              </form>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bubble + indicator
// ---------------------------------------------------------------------------

function Bubble({ msg }: { msg: Msg }) {
  const isUser = msg.role === "user";
  return (
    <div className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[88%] rounded-2xl px-3 py-2 text-sm leading-snug",
          isUser
            ? "bg-violet-600 text-white"
            : "border border-zinc-800 bg-zinc-900/80 text-zinc-100"
        )}
      >
        <p className="whitespace-pre-wrap">{msg.text}</p>
        {msg.actions && msg.actions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {msg.actions.map((a, i) => (
              <span
                key={i}
                className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300 ring-1 ring-emerald-500/30"
              >
                ✓ {a.summary}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Dot({ delay }: { delay: number }) {
  return (
    <span
      className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-violet-400"
      style={{ animationDelay: `${delay}ms` }}
    />
  );
}
