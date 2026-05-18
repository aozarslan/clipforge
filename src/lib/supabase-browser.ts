"use client";

import { createBrowserClient as createSSRBrowserClient } from "@supabase/ssr";

// @supabase/ssr's createBrowserClient is SSR-safe and cookie-aware.
// It replaces @supabase/supabase-js's createClient for browser contexts.
let client: ReturnType<typeof createSSRBrowserClient> | null = null;

export function createBrowserClient() {
  if (!client) {
    client = createSSRBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );
  }
  return client;
}
