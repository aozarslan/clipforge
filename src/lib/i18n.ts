/**
 * Lightweight i18n system for ClipForge.
 *
 * Design choices:
 *   - No external dependency (no react-intl / next-intl) — Server Components
 *     work without provider hydration cost.
 *   - Type-safe keys: TypeScript autocompletes via `TranslationKey` union.
 *   - Server: `t()` reads `x-locale` header set by middleware.
 *   - Client: `useT()` reads from a Provider that's hydrated once at the shell.
 *
 * Adding a new language:
 *   1. Add the locale code to SUPPORTED_LOCALES
 *   2. Provide a translation map (translations object below)
 *   3. Add a flag emoji in LOCALE_META
 *   That's it — every `t("key")` call automatically works in the new locale.
 *
 * Adding a new key:
 *   1. Add to TR (truth source — must always have value)
 *   2. Other locales auto-fallback to TR if key missing
 *   3. TypeScript will flag the missing translation in lint mode
 */

export const SUPPORTED_LOCALES = ["tr", "en"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "tr";

export interface LocaleMeta {
  code: Locale;
  name: string;
  flag: string;
  /** BCP-47 tag for Intl.DateTimeFormat, etc. */
  bcp47: string;
}

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  tr: { code: "tr", name: "Türkçe", flag: "🇹🇷", bcp47: "tr-TR" },
  en: { code: "en", name: "English", flag: "🇬🇧", bcp47: "en-US" },
};

// ---------------------------------------------------------------------------
// Translation strings
// TR is the source of truth — every key MUST exist here.
// Other locales may be partial; missing keys fall back to TR.
// ---------------------------------------------------------------------------

const TR = {
  // Navigation
  "nav.dashboard": "Dashboard",
  "nav.new": "Yeni Proje",
  "nav.projects": "Projeler",
  "nav.scripts": "AI Senaryo",
  "nav.trends": "Trend Radar",
  "nav.inbox": "Bildirimler",
  "nav.discover": "Keşfet",
  "nav.analytics": "Analitik",
  "nav.settings": "Ayarlar",
  "nav.help": "Yardım",
  "nav.diagnostics": "Tanılama",
  "nav.calendar": "Takvim",
  "nav.templates": "Şablonlar",
  "nav.team": "Takım",
  "nav.referral": "Referans",

  // Common actions
  "action.save": "Kaydet",
  "action.cancel": "İptal",
  "action.delete": "Sil",
  "action.edit": "Düzenle",
  "action.share": "Paylaş",
  "action.download": "İndir",
  "action.copy": "Kopyala",
  "action.copied": "Kopyalandı",
  "action.retry": "Tekrar dene",
  "action.continue": "Devam et",
  "action.back": "Geri",

  // Auth
  "auth.login": "Giriş yap",
  "auth.signup": "Ücretsiz başla",
  "auth.logout": "Çıkış yap",
  "auth.email": "E-posta",
  "auth.email_placeholder": "ornek@email.com",
  "auth.password": "Şifre",
  "auth.forgot_password": "Şifremi unuttum",

  // Status / state
  "status.loading": "Yükleniyor…",
  "status.error": "Bir hata oluştu",
  "status.success": "Başarılı",
  "status.empty": "Henüz veri yok",

  // Clip / project status
  "clip.status.uploading": "Yükleniyor",
  "clip.status.queued": "Sırada",
  "clip.status.transcribing": "Transkript",
  "clip.status.analyzing": "Analiz",
  "clip.status.clipping": "Kırpılıyor",
  "clip.status.generating": "İçerik üretiliyor",
  "clip.status.completed": "Tamamlandı",
  "clip.status.failed": "Başarısız",

  // Common errors
  "error.unauthorized": "Oturum açık değil",
  "error.unexpected": "Beklenmedik bir hata oluştu",
  "error.rate_limit": "Çok fazla istek. Biraz bekle.",
  "error.network": "Bağlantı hatası",

  // Toast variants
  "toast.saved": "Kaydedildi",
  "toast.copied_to_clipboard": "Panoya kopyalandı",
} as const;

const EN: Partial<Record<keyof typeof TR, string>> = {
  // Navigation
  "nav.dashboard": "Dashboard",
  "nav.new": "New Project",
  "nav.projects": "Projects",
  "nav.scripts": "AI Scripts",
  "nav.trends": "Trend Radar",
  "nav.inbox": "Inbox",
  "nav.discover": "Discover",
  "nav.analytics": "Analytics",
  "nav.settings": "Settings",
  "nav.help": "Help",
  "nav.diagnostics": "Diagnostics",
  "nav.calendar": "Calendar",
  "nav.templates": "Templates",
  "nav.team": "Team",
  "nav.referral": "Referrals",

  // Actions
  "action.save": "Save",
  "action.cancel": "Cancel",
  "action.delete": "Delete",
  "action.edit": "Edit",
  "action.share": "Share",
  "action.download": "Download",
  "action.copy": "Copy",
  "action.copied": "Copied",
  "action.retry": "Retry",
  "action.continue": "Continue",
  "action.back": "Back",

  // Auth
  "auth.login": "Sign in",
  "auth.signup": "Get started free",
  "auth.logout": "Sign out",
  "auth.email": "Email",
  "auth.email_placeholder": "you@example.com",
  "auth.password": "Password",
  "auth.forgot_password": "Forgot password",

  // Status
  "status.loading": "Loading…",
  "status.error": "Something went wrong",
  "status.success": "Success",
  "status.empty": "No data yet",

  // Clip status
  "clip.status.uploading": "Uploading",
  "clip.status.queued": "Queued",
  "clip.status.transcribing": "Transcribing",
  "clip.status.analyzing": "Analyzing",
  "clip.status.clipping": "Clipping",
  "clip.status.generating": "Generating content",
  "clip.status.completed": "Completed",
  "clip.status.failed": "Failed",

  // Errors
  "error.unauthorized": "Not signed in",
  "error.unexpected": "An unexpected error occurred",
  "error.rate_limit": "Too many requests. Slow down.",
  "error.network": "Network error",

  // Toasts
  "toast.saved": "Saved",
  "toast.copied_to_clipboard": "Copied to clipboard",
};

export type TranslationKey = keyof typeof TR;

const TRANSLATIONS: Record<Locale, Record<string, string>> = {
  tr: TR,
  en: { ...TR, ...EN }, // EN overrides where available, TR fallback
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Server-side translation. Reads `x-locale` header set by middleware.
 *
 * Usage in Server Component:
 *   import { headers } from "next/headers";
 *   const t = await getServerT();
 *   const label = t("nav.dashboard");
 */
export async function getServerT(): Promise<(key: TranslationKey) => string> {
  // Lazy import — headers() only works in server context
  const { headers } = await import("next/headers");
  const headerStore = await headers();
  const locale = (headerStore.get("x-locale") ?? DEFAULT_LOCALE) as Locale;
  return (key) => translate(locale, key);
}

/**
 * Pure translation lookup — works in any context if you know the locale.
 */
export function translate(locale: Locale, key: TranslationKey): string {
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS[DEFAULT_LOCALE];
  return dict[key] ?? TRANSLATIONS[DEFAULT_LOCALE][key] ?? key;
}

/**
 * Helper for date/time formatting in the right locale.
 */
export function formatDate(locale: Locale, date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString(LOCALE_META[locale].bcp47, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatRelative(locale: Locale, date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);

  const rtf = new Intl.RelativeTimeFormat(LOCALE_META[locale].bcp47, {
    numeric: "auto",
  });

  if (sec < 60) return rtf.format(-Math.floor(sec), "second");
  if (sec < 3600) return rtf.format(-Math.floor(sec / 60), "minute");
  if (sec < 86400) return rtf.format(-Math.floor(sec / 3600), "hour");
  if (sec < 2592000) return rtf.format(-Math.floor(sec / 86400), "day");
  if (sec < 31536000) return rtf.format(-Math.floor(sec / 2592000), "month");
  return rtf.format(-Math.floor(sec / 31536000), "year");
}
