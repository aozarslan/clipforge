/**
 * Insights — personal next-best-actions powered by the recommendations engine.
 */

import { requireAuth } from "@/lib/auth";
import InsightsClient from "./InsightsClient";
import { recommendationsFor } from "@/lib/recommendations";

export const metadata = {
  title: "İçgörüler — ClipForge",
  description:
    "AI senin verinden çıkardı: önümüzdeki en iyi 8 aksiyon. Hook pattern, takvim, feedback, trend.",
};

export const dynamic = "force-dynamic";

export default async function InsightsPage() {
  const user = await requireAuth();
  // Server-side first paint with current data so user sees results instantly.
  const recommendations = await recommendationsFor(user.id);
  return <InsightsClient initialRecommendations={recommendations} />;
}
