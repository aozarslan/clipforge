import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  // ── Turbopack ────────────────────────────────────────────────
  // Ensures Turbopack resolves modules from the project root (clipforge/)
  // instead of walking up to a parent directory.
  turbopack: {
    root: path.resolve(__dirname),
  },

  // ── Server-only packages ─────────────────────────────────────
  // Packages that use dynamic require()/CommonJS quirks that Turbopack
  // can't statically analyse. We keep them as native node_modules requires
  // at runtime instead of bundling.
  // iyzipay does `require(modelsPath + '/' + fileName)` in Iyzipay.js, which
  // breaks Turbopack bundling and cascades 500s across unrelated routes.
  serverExternalPackages: ["iyzipay"],

  // ── Env (explicit injection for Turbopack) ───────────────────
  // Turbopack cannot statically replace process.env[dynamicKey].
  // Explicitly inlining NEXT_PUBLIC_ vars ensures they reach the browser bundle.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  },

  // ── Images ──────────────────────────────────────────────────
  images: {
    remotePatterns: [
      // Cloudflare R2 public bucket
      {
        protocol: "https",
        hostname: "pub-*.r2.dev",
      },
      // Custom R2 domain (set R2_PUBLIC_URL in env)
      ...(process.env.R2_PUBLIC_URL
        ? [
            {
              protocol: "https" as const,
              hostname: new URL(process.env.R2_PUBLIC_URL).hostname,
            },
          ]
        : []),
      // Supabase avatars
      {
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      // Google profile pictures
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
    ],
    // Optimize thumbnails at these sizes
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
  },

  // ── Security headers ────────────────────────────────────────
  // Fine-grained headers are in vercel.json; this adds CSP for non-Vercel deploys
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-DNS-Prefetch-Control",
            value: "on",
          },
        ],
      },
    ];
  },

  // ── Bundle analyser (ANALYZE=true npm run build) ─────────────
  ...(process.env.ANALYZE === "true"
    ? {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        webpack(config: any) {
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          const { BundleAnalyzerPlugin } = require("webpack-bundle-analyzer");
          config.plugins = config.plugins ?? [];
          config.plugins.push(new BundleAnalyzerPlugin({ analyzerMode: "static" }));
          return config;
        },
      }
    : {}),

  // ── Misc ────────────────────────────────────────────────────
  poweredByHeader: false,
  compress: true,
  reactStrictMode: true,
};

// ── Sentry (only wraps when @sentry/nextjs is installed) ──────
let finalConfig = nextConfig;

try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { withSentryConfig } = require("@sentry/nextjs");
  finalConfig = withSentryConfig(nextConfig, {
    org: process.env.SENTRY_ORG,
    project: process.env.SENTRY_PROJECT,
    silent: true,
    widenClientFileUpload: true,
    hideSourceMaps: true,
    disableLogger: true,
    automaticVercelMonitors: true,
  });
} catch {
  // @sentry/nextjs not installed — skip
}

export default finalConfig;
