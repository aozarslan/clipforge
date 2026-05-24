"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import type { PlanType } from "@prisma/client";

// ---------------------------------------------------------------------------
// Plan data
// ---------------------------------------------------------------------------

type Period = "monthly" | "yearly";

interface Feature {
  text: string;
  included: boolean;
}

interface PlanConfig {
  id: PlanType;
  name: string;
  monthlyPrice: number;      // TL tam sayı (aylık)
  yearlyPrice: number;       // TL tam sayı (yıllık ödemede aylık görünen)
  yearlyTotal: number;       // TL tam sayı (yıllık toplam)
  discountLabel?: string;    // "3 ay bedava" | "2 ay bedava"
  highlighted?: boolean;
  popularBadge?: boolean;
  ctaLabel: string;
  description: string;
  features: Feature[];
}

const PLANS: PlanConfig[] = [
  {
    id: "FREE",
    name: "Free",
    monthlyPrice: 0,
    yearlyPrice: 0,
    yearlyTotal: 0,
    ctaLabel: "Ücretsiz Başla",
    description: "Denemek için ideal",
    features: [
      { text: "3 video/ay", included: true },
      { text: "10 dakika maks.", included: true },
      { text: "3 klip/video", included: true },
      { text: "720p çıktı kalitesi", included: true },
      { text: "Watermark yok", included: false },
      { text: "Altyazı burn-in", included: false },
      { text: "Öncelikli işlem", included: false },
      { text: "API erişimi", included: false },
    ],
  },
  {
    id: "STARTER",
    name: "Starter",
    monthlyPrice: 599,
    yearlyPrice: 449,    // ₺449/ay (yıllık ödemede)
    yearlyTotal: 5390,   // ₺5.390/yıl toplam
    discountLabel: "3 AY BEDAVA",
    ctaLabel: "Planı Seç",
    description: "İçerik üreticileri için",
    features: [
      { text: "15 video/ay", included: true },
      { text: "30 dakika maks.", included: true },
      { text: "8 klip/video", included: true },
      { text: "1080p çıktı kalitesi", included: true },
      { text: "Watermark yok", included: true },
      { text: "Altyazı burn-in", included: true },
      { text: "Öncelikli işlem", included: false },
      { text: "API erişimi", included: false },
    ],
  },
  {
    id: "PRO",
    name: "Pro",
    monthlyPrice: 1499,
    yearlyPrice: 1124,    // ₺1.124/ay (yıllık ödemede)
    yearlyTotal: 13490,   // ₺13.490/yıl toplam
    discountLabel: "3 AY BEDAVA",
    highlighted: true,
    popularBadge: true,
    ctaLabel: "Planı Seç",
    description: "Ciddi içerik üreticileri için",
    features: [
      { text: "50 video/ay", included: true },
      { text: "2 saat maks.", included: true },
      { text: "15 klip/video", included: true },
      { text: "1080p çıktı kalitesi", included: true },
      { text: "Watermark yok", included: true },
      { text: "Altyazı burn-in", included: true },
      { text: "Öncelikli işlem", included: true },
      { text: "API erişimi", included: false },
    ],
  },
  {
    id: "AGENCY",
    name: "Agency",
    monthlyPrice: 4499,
    yearlyPrice: 3749,    // ₺3.749/ay (yıllık ödemede)
    yearlyTotal: 44990,   // ₺44.990/yıl toplam
    discountLabel: "2 AY BEDAVA",
    ctaLabel: "Planı Seç",
    description: "Ajanslar ve ekipler için",
    features: [
      { text: "999 video/ay", included: true },
      { text: "4 saat maks.", included: true },
      { text: "25 klip/video", included: true },
      { text: "4K çıktı kalitesi", included: true },
      { text: "Watermark yok", included: true },
      { text: "Altyazı burn-in", included: true },
      { text: "Öncelikli işlem", included: true },
      { text: "API erişimi", included: true },
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: "Ödeme güvenli mi?",
    a: "Tüm ödemeler iyzico altyapısı üzerinden güvenle işlenir. iyzico, Türkiye'nin lider ödeme sağlayıcısı olup PCI DSS Seviye 1 uyumludur. Kart bilgileriniz asla bizde saklanmaz.",
  },
  {
    q: "İstediğim zaman iptal edebilir miyim?",
    a: "Evet, dilediğiniz an iptal edebilirsiniz. Aboneliğiniz iptal edildiğinde mevcut ödeme döneminin sonuna kadar tüm özelliklerinizi kullanmaya devam edersiniz.",
  },
  {
    q: "Plan yükseltme veya düşürme nasıl yapılır?",
    a: "Hesap ayarlarınızdan istediğiniz zaman planınızı değiştirebilirsiniz. Yükseltmeler anında aktif olur. Plan düşürme bir sonraki yenileme döneminde geçerli olur.",
  },
  {
    q: "Fatura alabilir miyim?",
    a: "Evet. Her başarılı ödemede iyzico üzerinden otomatik e-fatura düzenlenir ve kayıtlı e-posta adresinize gönderilir. Kurumsal fatura da talep edilebilir.",
  },
  {
    q: "Para iadesi politikanız nedir?",
    a: "İlk 7 gün içinde memnun kalmazsanız, koşulsuz tam iade yapıyoruz. destek@clipforge.ai adresine yazmanız yeterlidir, 24 saat içinde dönüş sağlarız.",
  },
  {
    q: "Kredilerim ne zaman yenilenir?",
    a: "Kredileriniz her ay abonelik başlangıç tarihinizde otomatik sıfırlanır. Kullanılmayan krediler bir sonraki aya devretmez.",
  },
];

// ---------------------------------------------------------------------------
// Icons
// ---------------------------------------------------------------------------

function CheckIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-emerald-400"
      fill="none" viewBox="0 0 24 24"
      stroke="currentColor" strokeWidth={2.5}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg
      className="h-4 w-4 shrink-0 text-zinc-700"
      fill="none" viewBox="0 0 24 24"
      stroke="currentColor" strokeWidth={2}
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Plan card
// ---------------------------------------------------------------------------

function PlanCard({
  plan,
  period,
  currentPlan,
  selectedPlan,
  onSelect,
  isLoading,
}: {
  plan: PlanConfig;
  period: Period;
  currentPlan: PlanType | null;
  selectedPlan: PlanType | null;
  onSelect: (id: PlanType) => void;
  isLoading: boolean;
}) {
  const isFree = plan.id === "FREE";
  const isCurrent = currentPlan === plan.id;
  const isThisLoading = isLoading && selectedPlan === plan.id;

  return (
    <motion.div
      whileHover={{ y: -6, scale: 1.02 }}
      transition={{ type: "spring", stiffness: 260, damping: 18 }}
      className={cn(
        "relative flex flex-col rounded-2xl border p-6",
        "transition-shadow duration-300",
        plan.highlighted
          ? "border-violet-500 bg-gradient-to-b from-violet-950/40 to-zinc-900/80 shadow-[0_0_50px_rgba(139,92,246,0.18)]"
          : "border-zinc-800 bg-zinc-900/60"
      )}
    >
      {/* Popular badge */}
      {plan.popularBadge && (
        <div className="absolute -top-3.5 left-0 right-0 flex justify-center">
          <span className="rounded-full bg-gradient-to-r from-violet-600 to-violet-500 px-3.5 py-0.5 text-xs font-bold text-white shadow-md">
            ⚡ En Popüler
          </span>
        </div>
      )}

      {/* Current plan indicator */}
      {isCurrent && (
        <div className="absolute right-4 top-4">
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
            Mevcut Plan
          </span>
        </div>
      )}

      {/* Plan name + description */}
      <div className="mb-5">
        <p className="mb-0.5 text-xs font-medium uppercase tracking-widest text-zinc-500">
          {plan.name}
        </p>
        <p className="text-xs text-zinc-600">{plan.description}</p>
      </div>

      {/* Price */}
      <div className="mb-6">
        {isFree ? (
          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-bold text-white">₺0</span>
            <span className="text-sm text-zinc-500">/ay</span>
          </div>
        ) : period === "yearly" ? (
          <>
            {/* Campaign badge */}
            {plan.discountLabel && (
              <span className="mb-2 inline-block rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-emerald-400 ring-1 ring-emerald-500/30">
                {plan.discountLabel}
              </span>
            )}
            {/* Strikethrough monthly price */}
            <p className="mb-0.5 text-sm text-zinc-600 line-through">
              ₺{plan.monthlyPrice.toLocaleString("tr-TR")}/ay
            </p>
            {/* Big yearly_monthly price */}
            <div className="flex items-baseline gap-1">
              <span className="text-4xl font-bold text-white">
                ₺{plan.yearlyPrice.toLocaleString("tr-TR")}
              </span>
              <span className="text-sm text-zinc-500">/ay</span>
            </div>
            {/* Yearly total */}
            <p className="mt-1 text-xs text-zinc-500">
              Yıllık ₺{plan.yearlyTotal.toLocaleString("tr-TR")} ödeme
            </p>
          </>
        ) : (
          <div className="flex items-baseline gap-1">
            <span className="text-4xl font-bold text-white">
              ₺{plan.monthlyPrice.toLocaleString("tr-TR")}
            </span>
            <span className="text-sm text-zinc-500">/ay</span>
          </div>
        )}
      </div>

      {/* Divider */}
      <div className={cn("mb-5 h-px", plan.highlighted ? "bg-violet-800/50" : "bg-zinc-800")} />

      {/* Feature list */}
      <ul className="mb-6 flex-1 space-y-2.5">
        {plan.features.map((feat, i) => (
          <li key={i} className="flex items-center gap-2.5">
            {feat.included ? <CheckIcon /> : <XIcon />}
            <span
              className={cn(
                "text-sm",
                feat.included ? "text-zinc-300" : "text-zinc-600 line-through decoration-zinc-800"
              )}
            >
              {feat.text}
            </span>
          </li>
        ))}
      </ul>

      {/* CTA */}
      <button
        onClick={() => onSelect(plan.id)}
        disabled={isCurrent || isLoading}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition-all",
          isCurrent
            ? "cursor-default border border-zinc-700 text-zinc-500"
            : plan.highlighted
            ? "bg-violet-600 text-white hover:bg-violet-500 active:scale-[0.98] disabled:opacity-60"
            : isFree
            ? "border border-zinc-700 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800 active:scale-[0.98] disabled:opacity-60"
            : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700 active:scale-[0.98] disabled:opacity-60"
        )}
      >
        {isThisLoading ? (
          <>
            <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Yükleniyor…
          </>
        ) : isCurrent ? (
          "Mevcut Planınız"
        ) : (
          plan.ctaLabel
        )}
      </button>

      {/* Iyzico trust badge — only on paid plans, satisfies Iyzico's brand
          guideline that requires their "ile öde" mark next to the CTA. */}
      {!isFree && !isCurrent && (
        <div className="mt-2 flex items-center justify-center gap-1.5 text-[10px] text-zinc-600">
          <span>Güvenli ödeme:</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/iyzico/checkout_iyzico_ile_ode/TR/Tr_Colored_Horizontal/iyzico_ile_ode_colored_horizontal.svg"
            alt="iyzico ile öde"
            width={70}
            height={20}
            className="h-4 w-auto opacity-80"
          />
        </div>
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------------
// FAQ accordion
// ---------------------------------------------------------------------------

function FaqItem({ q, a }: { q: string; a: string }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-b border-zinc-800/70 last:border-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 py-4 text-left text-sm font-medium text-zinc-200 transition hover:text-white"
        aria-expanded={open}
      >
        <span>{q}</span>
        <svg
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200",
            open && "rotate-180"
          )}
          fill="none" viewBox="0 0 24 24"
          stroke="currentColor" strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <p className="pb-4 text-sm leading-relaxed text-zinc-500">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------------------
// iyzico checkout modal
// ---------------------------------------------------------------------------

function CheckoutModal({
  html,
  planName,
  onClose,
}: {
  html: string;
  planName: string;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      {/* Backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Sheet */}
      <motion.div
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 40 }}
        transition={{ type: "spring", damping: 28, stiffness: 280 }}
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-t-2xl border border-zinc-800 bg-zinc-950 sm:rounded-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600/20">
              <svg className="h-3.5 w-3.5 text-violet-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-100">{planName} Planı</p>
              <p className="text-[10px] text-zinc-500">iyzico ile güvenli ödeme</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* iyzico form container */}
        <div className="max-h-[70vh] overflow-y-auto p-5">
          <div
            id="iyzipay-checkout-form"
            className="min-h-[350px]"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </div>
      </motion.div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main client component
// ---------------------------------------------------------------------------

interface Props {
  currentPlan: PlanType | null;
  isLoggedIn: boolean;
}

export default function PricingClient({ currentPlan, isLoggedIn }: Props) {
  const router = useRouter();
  const [period, setPeriod] = useState<Period>("monthly");
  const [selectedPlan, setSelectedPlan] = useState<PlanType | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [checkoutHtml, setCheckoutHtml] = useState<string | null>(null);
  const [checkoutPlanName, setCheckoutPlanName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSelect(planId: PlanType) {
    if (planId === "FREE") {
      router.push(isLoggedIn ? "/dashboard" : "/login");
      return;
    }

    if (!isLoggedIn) {
      router.push("/login?next=/pricing");
      return;
    }

    if (planId === currentPlan) return;

    setSelectedPlan(planId);
    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planType: planId, billingPeriod: period }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error ?? "Bir hata oluştu. Lütfen tekrar deneyin.");
        return;
      }

      const planName = PLANS.find((p) => p.id === planId)?.name ?? planId;
      setCheckoutPlanName(planName);
      setCheckoutHtml(data.data.checkoutFormContent);
    } catch {
      setError("Bağlantı hatası. Lütfen internet bağlantınızı kontrol edin.");
    } finally {
      setIsLoading(false);
      setSelectedPlan(null);
    }
  }

  // Highlighted plan for sticky mobile CTA
  const proPlan = PLANS.find((p) => p.id === "PRO")!;
  const proPrice = period === "yearly" ? proPlan.yearlyPrice : proPlan.monthlyPrice;
  // yearlyPrice on PRO = 1124 (monthly equivalent when billed annually)

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-12 pt-16 text-center md:pb-16 md:pt-24">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <span className="mb-4 inline-block rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-semibold text-violet-400">
            Fiyatlandırma
          </span>
          <h1 className="mb-4 text-4xl font-bold tracking-tight text-white md:text-5xl">
            İçerik üretimini{" "}
            <span className="bg-gradient-to-r from-violet-400 via-pink-400 to-violet-400 bg-clip-text text-transparent">
              otomasyona bırak
            </span>
          </h1>
          <p className="mx-auto mb-10 max-w-lg text-base text-zinc-400">
            İhtiyacına göre plan seç. Sözleşme yok, istediğin zaman iptal et.
          </p>
        </motion.div>

        {/* Period toggle */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.4 }}
          className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-900 p-1"
        >
          {(["monthly", "yearly"] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                "relative flex items-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition-colors",
                period === p ? "text-white" : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {period === p && (
                <motion.span
                  layoutId="period-pill"
                  className="absolute inset-0 rounded-lg bg-violet-600"
                  transition={{ type: "spring", stiffness: 340, damping: 28 }}
                />
              )}
              <span className="relative">
                {p === "monthly" ? "Aylık" : "Yıllık"}
              </span>
              {p === "yearly" && (
                <span
                  className={cn(
                    "relative rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                    period === "yearly"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-500/20 text-emerald-400"
                  )}
                >
                  3 ay bedava 🔥
                </span>
              )}
            </button>
          ))}
        </motion.div>
      </section>

      {/* ── Error banner ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="mx-auto mb-4 max-w-5xl px-4"
          >
            <div className="flex items-center justify-between rounded-xl border border-red-800/50 bg-red-950/50 px-4 py-3">
              <p className="text-sm text-red-400">{error}</p>
              <button
                onClick={() => setError(null)}
                className="ml-4 shrink-0 text-xs text-red-500 underline hover:text-red-400"
              >
                Kapat
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Plan cards ────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-5xl px-4 pb-6 md:pb-20">
        {/* Mobile: vertical stack; sm+: 2 cols; lg: 4 cols */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((plan, i) => (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 32 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.07, duration: 0.45 }}
              className={cn(plan.highlighted && "lg:mt-[-12px]")}
            >
              <PlanCard
                plan={plan}
                period={period}
                currentPlan={currentPlan}
                selectedPlan={selectedPlan}
                onSelect={handleSelect}
                isLoading={isLoading}
              />
            </motion.div>
          ))}
        </div>

        {/* Trust badges */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55 }}
          className="mt-10 hidden flex-wrap items-center justify-center gap-6 text-xs text-zinc-600 md:flex"
        >
          {[
            { icon: "🔒", text: "256-bit SSL şifreleme" },
            { icon: "🛡️", text: "iyzico PCI DSS uyumlu" },
            { icon: "↩️", text: "7 gün iade garantisi" },
            { icon: "✖️", text: "İstediğin zaman iptal" },
          ].map((b) => (
            <span key={b.text} className="flex items-center gap-1.5">
              <span>{b.icon}</span>
              {b.text}
            </span>
          ))}
        </motion.div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────── */}
      <section className="border-t border-zinc-800/60 bg-zinc-900/20">
        <div className="mx-auto max-w-2xl px-4 py-16 md:py-20">
          <motion.h2
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="mb-8 text-center text-xl font-bold text-white"
          >
            Sıkça Sorulan Sorular
          </motion.h2>
          <div className="rounded-2xl border border-zinc-800/60 bg-zinc-900/50 px-5">
            {FAQ_ITEMS.map((item, i) => (
              <FaqItem key={i} q={item.q} a={item.a} />
            ))}
          </div>
        </div>
      </section>

      {/* ── Sticky mobile CTA (Pro plan) ─────────────────────────────── */}
      <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-zinc-800 bg-zinc-950/90 p-4 backdrop-blur-md md:hidden">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-zinc-200">Pro Plan</p>
            <p className="text-[11px] text-zinc-500">
              ₺{proPrice.toLocaleString("tr-TR")}/ay
              {period === "yearly" && (
                <span className="ml-1 text-emerald-400">3 ay bedava 🔥</span>
              )}
            </p>
          </div>
          <button
            onClick={() => handleSelect("PRO")}
            disabled={isLoading || currentPlan === "PRO"}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-60"
          >
            {isLoading && selectedPlan === "PRO" ? (
              <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <>⚡ Hemen Başla</>
            )}
          </button>
        </div>
      </div>

      {/* Bottom padding for sticky bar on mobile */}
      <div className="h-24 md:hidden" />

      {/* ── iyzico checkout modal ─────────────────────────────────────── */}
      <AnimatePresence>
        {checkoutHtml && (
          <CheckoutModal
            html={checkoutHtml}
            planName={checkoutPlanName}
            onClose={() => setCheckoutHtml(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
