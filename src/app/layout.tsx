import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import QueryProvider from "@/components/providers/QueryProvider";
import { DEFAULT_LOCALE, LOCALE_META, SUPPORTED_LOCALES, type Locale } from "@/lib/i18n";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
  display: "swap",
});

// ---------------------------------------------------------------------------
// Base metadata — pages override specific fields via their own `export const metadata`
// ---------------------------------------------------------------------------

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "ClipForge — Uzun Videoları Viral Kliplere Dönüştür",
    template: "%s — ClipForge",
  },
  description:
    "AI destekli klip motoru. YouTube veya video yükle, viral anları otomatik bul, TikTok/Reels/Shorts için optimize et. Ücretsiz dene.",
  keywords: [
    "video klipleme",
    "viral klip",
    "AI video",
    "TikTok klip",
    "YouTube Shorts",
    "Instagram Reels",
    "içerik üretici araçları",
    "otomatik klip",
  ],
  authors: [{ name: "ClipForge" }],
  creator: "ClipForge",
  openGraph: {
    type: "website",
    locale: "tr_TR",
    url: APP_URL,
    siteName: "ClipForge",
    title: "ClipForge — Uzun Videoları Viral Kliplere Dönüştür",
    description:
      "AI destekli klip motoru. 3 dakikada viral klipler oluştur. Ücretsiz dene.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "ClipForge — AI Video Klip Motoru",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ClipForge — Uzun Videoları Viral Kliplere Dönüştür",
    description: "AI destekli klip motoru. 3 dakikada viral klipler oluştur.",
    images: ["/og-image.png"],
    creator: "@clipforge",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090b",
  width: "device-width",
  initialScale: 1,
};

// ---------------------------------------------------------------------------
// Root layout
// ---------------------------------------------------------------------------

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Locale comes from middleware (sets `x-locale` header on every request).
  // Falls back to TR if unset (e.g. early in cold start).
  const headerStore = await headers();
  const rawLocale = headerStore.get("x-locale") ?? DEFAULT_LOCALE;
  const locale: Locale = (SUPPORTED_LOCALES as readonly string[]).includes(rawLocale)
    ? (rawLocale as Locale)
    : DEFAULT_LOCALE;

  return (
    <html
      lang={LOCALE_META[locale].bcp47}
      className={`${geist.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-zinc-950 text-white">
        <QueryProvider initialLocale={locale}>{children}</QueryProvider>
      </body>
    </html>
  );
}
