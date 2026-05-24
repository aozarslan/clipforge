import { createServerClient as createSSRClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

/**
 * Server-side Supabase client scoped to the current user session.
 * Uses @supabase/ssr so it can READ and WRITE session cookies.
 * Use in Server Components and Route Handlers.
 */
export async function createServerClient() {
  const cookieStore = await cookies();

  return createSSRClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          // Next.js 16: `cookies().set()` is forbidden from Server Components
          // (only Server Actions + Route Handlers may mutate cookies). When
          // called from a Server Component the middleware/proxy layer has
          // already refreshed the session, so swallowing this error is the
          // documented Supabase SSR pattern. See:
          // https://supabase.com/docs/guides/auth/server-side/nextjs
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // ignore — Server Component context, middleware handles refresh
          }
        },
      },
    }
  );
}

/**
 * Server-side Supabase client with service role (bypasses RLS).
 * Only use in trusted server contexts (API routes, Server Actions).
 * Does not need cookie handling — service role is stateless.
 */
export function createServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

/**
 * Returns the authenticated user from the current server request.
 * Returns null if unauthenticated.
 */
export async function getServerUser() {
  const supabase = await createServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;
  return user;
}
