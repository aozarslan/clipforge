// Sentry config for the Node.js server (API routes, Server Components).

// @ts-expect-error — @sentry/nextjs not installed yet; run: npm install @sentry/nextjs
import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,

  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,

  // Capture unhandled promise rejections
  integrations: [
    Sentry.prismaIntegration(),
  ],

  // Don't report 4xx user errors as Sentry issues
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  beforeSend(event: any, hint: any) {
    const err = hint.originalException;
    if (err instanceof Error) {
      // Suppress expected redirect pseudo-errors from Next.js
      if (err.message === "NEXT_REDIRECT" || err.message === "NEXT_NOT_FOUND") {
        return null;
      }
    }
    return event;
  },

  enabled: process.env.NODE_ENV === "production",
  debug: false,
});
