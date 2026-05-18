/**
 * AI Assistant — chat with your own content data.
 *
 * GPT-4 with tool calls into UsageLog/Clip/Analytics. Lets the user ask
 * "What's my best hook this month?" or "Which days should I post?".
 */

import { requireAuth } from "@/lib/auth";
import AssistantClient from "./AssistantClient";

export const metadata = {
  title: "AI Asistan — ClipForge",
  description:
    "Klip performansını, hook tercihlerini, takvim doluluğunu sor — AI verine dayanarak cevap versin.",
};

export const dynamic = "force-dynamic";

export default async function AssistantPage() {
  await requireAuth();
  return <AssistantClient />;
}
