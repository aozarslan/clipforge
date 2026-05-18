import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const cookieStore = await cookies();

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        },
      },
    }
  );

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    console.error("[Auth callback] Exchange error:", error);
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  // Upsert user in our DB
  try {
    await prisma.user.upsert({
      where: { id: data.user.id },
      create: {
        id: data.user.id,
        email: data.user.email!,
        name:
          data.user.user_metadata?.full_name ??
          data.user.user_metadata?.name ??
          null,
        avatarUrl: data.user.user_metadata?.avatar_url ?? null,
      },
      update: {
        email: data.user.email!,
        name:
          data.user.user_metadata?.full_name ??
          data.user.user_metadata?.name ??
          undefined,
        avatarUrl: data.user.user_metadata?.avatar_url ?? undefined,
      },
    });
  } catch (dbError) {
    console.error("[Auth callback] DB upsert error:", dbError);
    // Don't block login on DB error — user is authenticated
  }

  const redirectUrl = next.startsWith("/") ? `${origin}${next}` : origin;
  return NextResponse.redirect(redirectUrl);
}
