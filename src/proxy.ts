/**
 * Edge proxy — runs before every request that matches `config.matcher`.
 *
 * Next.js 16 renamed `middleware.ts` → `proxy.ts`. The exported function
 * must now be named `proxy` (was `middleware`). Behaviour and `config`
 * matcher are identical.
 *
 * Responsibilities:
 *  1. Security headers on every response (CSP, HSTS, X-Frame-Options, etc.)
 *  2. Request ID for tracing (correlates browser ↔ server logs)
 *  3. Auth gating for /dashboard, /new, /project, etc.
 *  4. Locale detection for future i18n (sets `x-locale` header)
 */

import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

// ---------------------------------------------------------------------------
// Auth gating
// ---------------------------------------------------------------------------

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/new",
  "/project",
  "/projects",
  "/settings",
  "/analytics",
  "/help",
  "/scripts",
  "/trends",
  "/inbox",
  "/diagnostics",
  "/calendar",
  "/captions",
  "/comments",
  "/templates",
  "/team",
  "/referral",
];

function isProtected(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

// ---------------------------------------------------------------------------
// Security headers
// ---------------------------------------------------------------------------

/**
 * Content Security Policy. Restrictive but supports our actual usage:
 *   - script-src: self + inline (Next.js streaming SSR needs it) + Vercel analytics
 *   - img-src: self + data + R2 presigned + YouTube thumbnails (oEmbed)
 *   - connect-src: self + Supabase + Upstash + OpenAI/Anthropic
 *   - frame-src: self only — no embeds
 *
 * Production hardening: tighten unsafe-inline later via nonces.
 */
function buildCsp(): string {
  const supabaseHost = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/^https?:\/\//, "");
  const r2Host = `${process.env.CLOUDFLARE_ACCOUNT_ID ?? ""}.r2.cloudflarestorage.com`;

  const directives = {
    "default-src": ["'self'"],
    "script-src": [
      "'self'",
      "'unsafe-inline'", // Next.js inline scripts (hydration)
      "'unsafe-eval'", // dev/Turbopack only — tighten in prod via nonces
      "https://va.vercel-scripts.com",
    ],
    "style-src": [
      "'self'",
      "'unsafe-inline'", // Tailwind utility class inline styles
      "https://fonts.googleapis.com",
    ],
    "font-src": ["'self'", "data:", "https://fonts.gstatic.com"],
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https:", // permissive for now — R2 presigned URLs change subdomain
    ],
    "media-src": [
      "'self'",
      "blob:",
      "https:", // R2 video streams
    ],
    "connect-src": [
      "'self'",
      supabaseHost ? `https://${supabaseHost}` : "https://*.supabase.co",
      supabaseHost ? `wss://${supabaseHost}` : "wss://*.supabase.co",
      r2Host ? `https://${r2Host}` : "https://*.r2.cloudflarestorage.com",
      "https://*.upstash.io",
      "https://api.openai.com",
      "https://api.anthropic.com",
      "https://www.youtube.com",
      "https://i.ytimg.com",
    ],
    "frame-src": ["'self'"],
    "frame-ancestors": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "object-src": ["'none'"],
    "upgrade-insecure-requests": [],
  } as const;

  return Object.entries(directives)
    .map(([key, values]) =>
      values.length > 0 ? `${key} ${values.join(" ")}` : key
    )
    .join("; ");
}

const CSP_VALUE = buildCsp();
const IS_PROD = process.env.NODE_ENV === "production";

function applySecurityHeaders(response: NextResponse, requestId: string) {
  // Forwards a stable trace ID so client + server logs correlate
  response.headers.set("x-request-id", requestId);

  // Block iframe embedding (clickjacking protection)
  response.headers.set("X-Frame-Options", "DENY");

  // Block MIME-type sniffing attacks
  response.headers.set("X-Content-Type-Options", "nosniff");

  // Don't leak referrer info to third-party
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");

  // Permissions policy — disable APIs we don't use
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(self), geolocation=(), interest-cohort=()"
  );

  // CSP — only in prod since dev needs eval()
  if (IS_PROD) {
    response.headers.set("Content-Security-Policy", CSP_VALUE);

    // HSTS — force HTTPS for 1 year, include subdomains, preload
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  } else {
    // Dev: still send CSP in report-only mode so we catch violations early
    response.headers.set("Content-Security-Policy-Report-Only", CSP_VALUE);
  }

  return response;
}

// ---------------------------------------------------------------------------
// Locale detection (i18n foundation)
// ---------------------------------------------------------------------------

const SUPPORTED_LOCALES = ["tr", "en"] as const;
type Locale = (typeof SUPPORTED_LOCALES)[number];
const DEFAULT_LOCALE: Locale = "tr";

function detectLocale(request: NextRequest): Locale {
  // 1. Cookie wins (explicit user choice)
  const cookieLocale = request.cookies.get("locale")?.value;
  if (cookieLocale && (SUPPORTED_LOCALES as readonly string[]).includes(cookieLocale)) {
    return cookieLocale as Locale;
  }

  // 2. Accept-Language header
  const accept = request.headers.get("accept-language") ?? "";
  const acceptLocales = accept.split(",").map((part) => part.split(";")[0].trim().toLowerCase());
  for (const loc of acceptLocales) {
    const short = loc.slice(0, 2);
    if ((SUPPORTED_LOCALES as readonly string[]).includes(short)) {
      return short as Locale;
    }
  }

  return DEFAULT_LOCALE;
}

// ---------------------------------------------------------------------------
// Main handler
// ---------------------------------------------------------------------------

function generateRequestId(): string {
  // crypto.randomUUID() is available in edge runtime
  return `req_${crypto.randomUUID().slice(0, 8)}`;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestId = request.headers.get("x-request-id") ?? generateRequestId();
  const locale = detectLocale(request);

  // Forward locale and request ID downstream so server components can read them
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);
  requestHeaders.set("x-locale", locale);

  // Public routes: just attach headers and return
  if (!isProtected(pathname)) {
    const passResponse = NextResponse.next({
      request: { headers: requestHeaders },
    });
    return applySecurityHeaders(passResponse, requestId);
  }

  // Protected routes: authenticate
  let response = NextResponse.next({ request: { headers: requestHeaders } });

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (cookiesToSet) => {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            );
            response = NextResponse.next({ request: { headers: requestHeaders } });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      const redirect = NextResponse.redirect(loginUrl);
      return applySecurityHeaders(redirect, requestId);
    }
  } catch (err) {
    // Supabase reachability issue — fail open to login rather than 500
    console.error("[middleware] supabase auth check failed:", err);
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    loginUrl.searchParams.set("reason", "auth_check_failed");
    const redirect = NextResponse.redirect(loginUrl);
    return applySecurityHeaders(redirect, requestId);
  }

  return applySecurityHeaders(response, requestId);
}

export const config = {
  matcher: [
    /*
     * Match all paths except:
     *  - _next/static (static files)
     *  - _next/image (image optimization)
     *  - favicon.ico, manifest.json, robots.txt
     *  - public folder files (.png, .jpg, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|json)$).*)",
  ],
};
