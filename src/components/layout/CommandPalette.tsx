"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface Command {
  id: string;
  label: string;
  hint?: string;
  group: "navigation" | "action" | "settings";
  icon: string;
  keywords?: string;
  action: () => void;
}

/**
 * Cmd+K (or Ctrl+K) global command palette. Inspired by Linear / Vercel /
 * Raycast — turns navigation + frequent actions into a single keystroke.
 *
 * Commands are static for v1; future versions can lazy-fetch recent projects
 * via the API for instant jump-to-project.
 *
 * Why this matters: influencers and agency users spend hours in the app.
 * Power-user shortcuts compound into real time savings — and they're a
 * standout demo moment ("klavyeden bile çıkmadan tüm uygulamayı yönet").
 */
export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands: Command[] = useMemo(
    () => [
      // Navigation
      {
        id: "nav-dashboard",
        label: "Dashboard'a git",
        hint: "Ana sayfa",
        group: "navigation",
        icon: "🏠",
        keywords: "home anasayfa",
        action: () => router.push("/dashboard"),
      },
      {
        id: "nav-projects",
        label: "Tüm Projeler",
        hint: "Liste, arama, filter",
        group: "navigation",
        icon: "📁",
        keywords: "list liste",
        action: () => router.push("/projects"),
      },
      {
        id: "nav-analytics",
        label: "Analitik",
        hint: "Performans grafikleri",
        group: "navigation",
        icon: "📊",
        keywords: "analytics istatistik",
        action: () => router.push("/analytics"),
      },
      {
        id: "nav-settings",
        label: "Ayarlar",
        hint: "Hesap, plan, kredi",
        group: "navigation",
        icon: "⚙️",
        keywords: "settings hesap account",
        action: () => router.push("/settings"),
      },
      {
        id: "nav-pricing",
        label: "Planlar",
        hint: "Yükseltme + fiyatlar",
        group: "navigation",
        icon: "💎",
        keywords: "pricing fiyat plan",
        action: () => router.push("/pricing"),
      },
      {
        id: "nav-help",
        label: "Yardım & SSS",
        hint: "Pipeline + sık sorular + özellikler",
        group: "navigation",
        icon: "💡",
        keywords: "help yardım sss faq",
        action: () => router.push("/help"),
      },
      // Actions
      {
        id: "action-new",
        label: "Yeni Proje Oluştur",
        hint: "Video yükle veya YouTube linki",
        group: "action",
        icon: "✨",
        keywords: "new create upload yeni yükle",
        action: () => router.push("/new"),
      },
      {
        id: "action-onboarding",
        label: "Onboarding'i Aç",
        hint: "Tanıtım turu",
        group: "action",
        icon: "🎓",
        keywords: "tour tutorial yardım help",
        action: () => router.push("/dashboard?onboarding=1"),
      },
      // Settings shortcuts
      {
        id: "settings-reset-onboarding",
        label: "Onboarding flag'ini sıfırla",
        hint: "Tekrar gör (gelişmiş)",
        group: "settings",
        icon: "🔄",
        keywords: "reset onboarding localStorage",
        action: () => {
          try {
            window.localStorage.removeItem("clipforge:onboarded:v1");
          } catch {
            // No-op
          }
          router.push("/dashboard?onboarding=1");
        },
      },
    ],
    [router]
  );

  // Filter commands by query
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => {
      const hay = `${c.label} ${c.hint ?? ""} ${c.keywords ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [query, commands]);

  // Group filtered by `group`
  const groups = useMemo(() => {
    const order: Command["group"][] = ["action", "navigation", "settings"];
    const labels: Record<Command["group"], string> = {
      action: "Aksiyonlar",
      navigation: "Sayfalar",
      settings: "Gelişmiş",
    };
    const result: { label: string; items: Command[] }[] = [];
    for (const g of order) {
      const items = filtered.filter((c) => c.group === g);
      if (items.length > 0) result.push({ label: labels[g], items });
    }
    return result;
  }, [filtered]);

  // Flat list for keyboard nav
  const flatList = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  // Reset highlight when query changes
  useEffect(() => {
    setHighlight(0);
  }, [query]);

  // Open on Cmd+K / Ctrl+K (global)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === "Escape" && open) {
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Focus input on open
  useEffect(() => {
    if (open) {
      setQuery("");
      setHighlight(0);
      // Delay until after the AnimatePresence mount paints
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
  }, [open]);

  function executeAt(idx: number) {
    const cmd = flatList[idx];
    if (!cmd) return;
    cmd.action();
    setOpen(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlight((h) => Math.min(flatList.length - 1, h + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlight((h) => Math.max(0, h - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      executeAt(highlight);
    }
  }

  // Build a flat-index map so we can highlight inside groups.
  let runningIdx = -1;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="cmdk-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[15vh] backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <motion.div
            key="cmdk-card"
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl shadow-black/60"
          >
            {/* Input */}
            <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-3.5">
              <svg className="h-4 w-4 text-zinc-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Bir komut yaz veya seç…"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 outline-none"
              />
              <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-96 overflow-y-auto p-2">
              {flatList.length === 0 ? (
                <div className="py-8 text-center text-sm text-zinc-500">
                  Sonuç bulunamadı
                </div>
              ) : (
                groups.map((g) => (
                  <div key={g.label} className="mb-2 last:mb-0">
                    <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-600">
                      {g.label}
                    </p>
                    {g.items.map((cmd) => {
                      runningIdx++;
                      const isActive = runningIdx === highlight;
                      const idx = runningIdx;
                      return (
                        <button
                          key={cmd.id}
                          type="button"
                          onMouseEnter={() => setHighlight(idx)}
                          onClick={() => executeAt(idx)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition",
                            isActive ? "bg-violet-500/15" : "hover:bg-zinc-900"
                          )}
                        >
                          <span className="text-base">{cmd.icon}</span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span
                              className={cn(
                                "text-sm font-medium",
                                isActive ? "text-white" : "text-zinc-200"
                              )}
                            >
                              {cmd.label}
                            </span>
                            {cmd.hint && (
                              <span className="text-[11px] text-zinc-500">
                                {cmd.hint}
                              </span>
                            )}
                          </span>
                          {isActive && (
                            <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-500">
                              ↵
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            {/* Footer hint */}
            <div className="flex items-center justify-between border-t border-zinc-800 bg-zinc-900/40 px-3 py-2 text-[10px] text-zinc-600">
              <span>
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 font-semibold">
                  ↑↓
                </kbd>{" "}
                hareket et,{" "}
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 font-semibold">
                  ↵
                </kbd>{" "}
                seç
              </span>
              <span>
                <kbd className="rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 font-semibold">
                  {typeof navigator !== "undefined" && /Mac/i.test(navigator.platform) ? "⌘" : "Ctrl"}
                </kbd>
                <kbd className="ml-0.5 rounded border border-zinc-700 bg-zinc-900 px-1 py-0.5 font-semibold">
                  K
                </kbd>{" "}
                aç/kapa
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
