"use client";

/**
 * Onboarding Wizard — 3-step modal that captures niche / audience / goal,
 * then POSTs to /api/onboarding to mark user as onboarded + generate
 * starter templates.
 *
 * Mount in the dashboard root layout. Self-fetches user state and only
 * renders if `user.onboardedAt` is null.
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

interface Props {
  /** Show or not — passed from server component based on user.onboardedAt */
  open: boolean;
  /** Called after the user completes or skips */
  onComplete: () => void;
}

const NICHE_SUGGESTIONS = [
  "B2B SaaS founder",
  "Yemek vloggeri",
  "Eğitmen / Kursiyer",
  "E-ticaret satıcısı",
  "Fitness koçu",
  "Borsa / finans yorumcusu",
  "Mizah / sketch",
  "Seyahat içerik üreticisi",
];

const GOAL_SUGGESTIONS = [
  "Takipçi büyütmek",
  "Müşteri kazanmak",
  "Marka bilinirliği",
  "Eğitim satışı",
  "Email listesi büyütmek",
];

export default function OnboardingWizard({ open, onComplete }: Props) {
  const [step, setStep] = useState(0);
  const [niche, setNiche] = useState("");
  const [audience, setAudience] = useState("");
  const [goal, setGoal] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset on close (so reopening starts fresh)
  useEffect(() => {
    if (!open) {
      setStep(0);
      setError(null);
    }
  }, [open]);

  async function submit(skipTemplates: boolean) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          niche: niche.trim(),
          audience: audience.trim() || "Genel kitle",
          goal: goal.trim() || "Takipçi büyütmek",
          skipTemplateCreation: skipTemplates,
        }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error ?? "Hata");
      onComplete();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hata");
    } finally {
      setSubmitting(false);
    }
  }

  const next = () => setStep((s) => Math.min(2, s + 1));
  const prev = () => setStep((s) => Math.max(0, s - 1));

  const canProceed =
    (step === 0 && niche.trim().length >= 2) ||
    (step === 1 && audience.trim().length >= 2) ||
    step === 2;

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            className="fixed inset-x-3 top-1/2 z-50 mx-auto w-auto max-w-lg -translate-y-1/2 rounded-3xl border border-zinc-800 bg-zinc-950 p-5 shadow-2xl sm:inset-x-0 sm:p-7"
          >
            {/* Progress dots */}
            <div className="mb-5 flex items-center gap-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 flex-1 rounded-full transition",
                    i <= step ? "bg-violet-500" : "bg-zinc-800"
                  )}
                />
              ))}
            </div>

            {/* Step content */}
            <AnimatePresence mode="wait">
              {step === 0 && (
                <motion.div
                  key="step-0"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-3"
                >
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-violet-400">
                    <span>1 / 3</span>
                    <span>·</span>
                    <span>Niche</span>
                  </div>
                  <h2 className="text-xl font-black text-white sm:text-2xl">
                    İçeriğin hangi alanda?
                  </h2>
                  <p className="text-xs text-zinc-400">
                    AI bütün önerilerini buna göre kişiselleştirecek.
                  </p>
                  <input
                    autoFocus
                    value={niche}
                    onChange={(e) => setNiche(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && canProceed) next();
                    }}
                    placeholder="Örn: B2B SaaS founder"
                    maxLength={120}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {NICHE_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setNiche(s)}
                        className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 transition active:scale-95 hover:border-violet-500/40 hover:text-violet-300"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {step === 1 && (
                <motion.div
                  key="step-1"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-3"
                >
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-violet-400">
                    <span>2 / 3</span>
                    <span>·</span>
                    <span>Audience</span>
                  </div>
                  <h2 className="text-xl font-black text-white sm:text-2xl">
                    Hedef kitlen kim?
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Yaş, ilgi, hangi platformda. Tek cümle yeterli.
                  </p>
                  <textarea
                    autoFocus
                    value={audience}
                    onChange={(e) => setAudience(e.target.value)}
                    rows={2}
                    maxLength={200}
                    placeholder="Örn: 25-35 yaş, startup kurucu / yatırımcı, LinkedIn + Twitter"
                    className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                </motion.div>
              )}

              {step === 2 && (
                <motion.div
                  key="step-2"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-3"
                >
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-violet-400">
                    <span>3 / 3</span>
                    <span>·</span>
                    <span>Goal</span>
                  </div>
                  <h2 className="text-xl font-black text-white sm:text-2xl">
                    Hangi sonucu istiyorsun?
                  </h2>
                  <p className="text-xs text-zinc-400">
                    AI üretilen her klipte bu hedefe doğru kürekleyecek.
                  </p>
                  <input
                    autoFocus
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Örn: Email listesini ayda 500 kişi büyütmek"
                    maxLength={200}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {GOAL_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setGoal(s)}
                        className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 transition active:scale-95 hover:border-violet-500/40 hover:text-violet-300"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {error && (
              <p className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 p-2 text-xs text-red-300">
                ⚠️ {error}
              </p>
            )}

            {/* Footer */}
            <div className="mt-6 flex items-center justify-between gap-2">
              {step > 0 ? (
                <button
                  type="button"
                  onClick={prev}
                  disabled={submitting}
                  className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 transition active:scale-95 hover:border-zinc-700 hover:text-white"
                >
                  ← Geri
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => submit(true)}
                  disabled={submitting || niche.trim().length < 2}
                  className="text-xs text-zinc-500 hover:text-zinc-300 disabled:opacity-50"
                >
                  Şimdi atla
                </button>
              )}

              {step < 2 ? (
                <button
                  type="button"
                  onClick={next}
                  disabled={!canProceed}
                  className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white transition active:scale-95 hover:bg-violet-500 disabled:opacity-50"
                >
                  Devam →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => submit(false)}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-pink-600 px-4 py-2 text-xs font-bold text-white shadow shadow-violet-500/30 transition active:scale-95 hover:from-violet-500 hover:to-pink-500 disabled:opacity-50"
                >
                  {submitting ? "Üretiliyor…" : "🎯 Şablonları üret"}
                </button>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
