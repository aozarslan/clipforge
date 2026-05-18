"use client";

/**
 * Client-side locale provider. Hydrates ONCE from the cookie at app shell
 * level and exposes `useT()` for translation in client components.
 *
 * Locale switching:
 *   const { setLocale } = useLocale();
 *   setLocale("en");
 *   // → writes cookie + reloads server components via router.refresh()
 */

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_LOCALE,
  LOCALE_META,
  SUPPORTED_LOCALES,
  translate,
  type Locale,
  type TranslationKey,
} from "@/lib/i18n";

interface LocaleContextValue {
  locale: Locale;
  t: (key: TranslationKey) => string;
  setLocale: (next: Locale) => void;
  meta: typeof LOCALE_META[Locale];
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

export function useLocale(): LocaleContextValue {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    // Sane default — no provider yet (e.g. during error boundary)
    return {
      locale: DEFAULT_LOCALE,
      t: (key) => translate(DEFAULT_LOCALE, key),
      setLocale: () => {},
      meta: LOCALE_META[DEFAULT_LOCALE],
    };
  }
  return ctx;
}

/**
 * Shorthand — components often only need the translator.
 *
 *   const t = useT();
 *   <button>{t("action.save")}</button>
 */
export function useT(): (key: TranslationKey) => string {
  return useLocale().t;
}

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const router = useRouter();
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  const setLocale = useCallback(
    (next: Locale) => {
      if (!SUPPORTED_LOCALES.includes(next)) return;
      // Persist preference for 1 year — middleware reads this on next request
      document.cookie = `locale=${next}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;
      setLocaleState(next);
      // Refresh server components so they pick up the new locale header
      router.refresh();
    },
    [router]
  );

  const value: LocaleContextValue = {
    locale,
    t: useCallback((key) => translate(locale, key), [locale]),
    setLocale,
    meta: LOCALE_META[locale],
  };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
