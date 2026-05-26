/**
 * GET /api/insights
 *
 * Returns the top-8 personalized recommendations for the logged-in user.
 * Powered by lib/recommendations.ts — aggregates feedback, hook history,
 * schedule gaps, viral trend, feature activation, referral status.
 *
 * Response: { recommendations: Recommendation[] }
 *
 * Rate limit: 60/10min (caller is /insights page + dashboard widget).
 */

import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { recommendationsFor } from "@/lib/recommendations";

export const dynamic = "force-dynamic";

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`insights:${authUser.id}`, 60, 600);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  const recommendations = await recommendationsFor(authUser.id);
  return NextResponse.json(successResponse({ recommendations }), {
    headers: rateLimitHeaders(rl),
  });
}
