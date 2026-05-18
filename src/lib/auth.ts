import { redirect } from "next/navigation";
import { getServerUser } from "./supabase-server";
import { prisma } from "./prisma";
import type { User } from "@prisma/client";

/**
 * Returns the current Supabase auth user, or null if unauthenticated.
 * For use in Server Components and Route Handlers.
 *
 * IMPORTANT: We explicitly enumerate the columns we read here. Without this,
 * Prisma selects every column declared in schema — and if the database is
 * out of sync (e.g. a pending migration), every page using `requireAuth`
 * crashes with `column "X" does not exist`.
 *
 * Pages that need brandColor / brandLogoKey / socialAccounts should query
 * those fields explicitly via their own Prisma calls.
 */
export async function getCurrentUser(): Promise<User | null> {
  const authUser = await getServerUser();
  if (!authUser) return null;

  // Defensive: select only the columns guaranteed to exist in any prior
  // schema. Newly-added columns must be fetched in feature-specific code.
  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: {
      id: true,
      email: true,
      name: true,
      avatarUrl: true,
      plan: true,
      stripeCustomerId: true,
      stripeSubId: true,
      creditsUsed: true,
      creditsLimit: true,
      brandColor: true,
      brandLogoKey: true,
      brandName: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return user as User | null;
}

/**
 * Returns the current user or redirects to /login.
 * Use in protected Server Components instead of manually checking.
 */
export async function requireAuth(redirectTo?: string): Promise<User> {
  const user = await getCurrentUser();

  if (!user) {
    const params = redirectTo
      ? `?next=${encodeURIComponent(redirectTo)}`
      : "";
    redirect(`/login${params}`);
  }

  return user;
}

/**
 * Checks if the user has available credits.
 */
export function hasCredits(user: User): boolean {
  return user.creditsUsed < user.creditsLimit;
}

/**
 * Returns remaining credits for the user.
 */
export function remainingCredits(user: User): number {
  return Math.max(0, user.creditsLimit - user.creditsUsed);
}
