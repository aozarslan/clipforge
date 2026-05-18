// This file configures the Sentry SDK for the browser / client components.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/
//
// Install: npm install @sentry/nextjs
// Then run: npx @sentry/wizard@latest -i nextjs

// @ts-expect-error — @sentry/nextjs not installed yet; run: npm install @sentry/nextjs
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  // Performance monitoring
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,

  // Session replays — only on errors in production
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: process.env.NODE_ENV === "production" ? 0.05 : 0,

  integrations: [
    Sentry.replayIntegration({
      maskAllText: true,
      blockAllMedia: false,
    }),
  ],

  // Don't capture expected errors
  ignoreErrors: [
    "ResizeObserver loop limit exceeded",
    "Non-Error promise rejection captured",
    /^AbortError/,
  ],

  enabled: process.env.NODE_ENV === "production",
  debug: false,
});
