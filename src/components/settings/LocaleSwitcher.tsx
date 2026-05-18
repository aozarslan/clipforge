"use client";

/**
 * Locale switcher — Settings sayfasında kullanıcıya UI dili seçtirir.
 *
 * - Cookie yazar (`locale=tr|en`) — middleware bir sonraki request'te okur
 * - `router.refresh()` ile mevcut sayfa server-side yeniden render olur
 * - Header `x-locale` güncellenir, server components yeni dile geçer
 */

import { useLocale } from "@/components/providers/LocaleProvider";
import { LOCALE_META, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/providers/ToastProvider";

export function LocaleSwitcher() {
  const { locale, setLocale, t } = useLocale();
  const toast = useToast();

  function handleSelect(next: Locale) {
    if (next === locale) return;
    setLocale(next);
    toast.success(LOCALE_META[next].flag + " " + LOCALE_META[next].name);
  }

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5">
      <div className="mb-3">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-400">
          🌍 Dil / Language
        </p>
        <h3 className="mt-1 text-sm font-bold text-white">Arayüz dili</h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          {t("status.loading") /* trigger TS to validate keys */ &&
            "Çevirilerini değiştirir. AI çıktıları proje bazında ayrı seçilir."}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SUPPORTED_LOCALES.map((code) => {
          const meta = LOCALE_META[code];
          const active = locale === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => handleSelect(code)}
              className={cn(
                "group flex items-center gap-3 rounded-xl border p-3 text-left transition",
                active
                  ? "border-violet-500/60 bg-violet-500/10 shadow-md shadow-violet-500/20"
                  : "border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900"
              )}
            >
              <span className="text-2xl">{meta.flag}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span
                  className={cn(
                    "text-sm font-semibold",
                    active ? "text-white" : "text-zinc-200"
                  )}
                >
                  {meta.name}
                </span>
                <span className="text-[10px] uppercase tracking-widest text-zinc-500">
                  {meta.bcp47}
                </span>
              </span>
              {active && (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-600 text-white">
                  <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
