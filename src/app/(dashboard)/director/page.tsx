/**
 * AI Director Mode — topic to shoot-ready plan.
 *
 * The flagship "magical" experience: user types a topic, AI returns a full
 * video plan with scenes, VO, B-roll keywords, music mood, hashtags.
 */

import { requireAuth } from "@/lib/auth";
import DirectorClient from "./DirectorClient";

export const metadata = {
  title: "AI Director — ClipForge",
  description:
    "Konuyu yaz, AI sana baştan sona hazır kısa video planı versin. Sahne sahne shot list, voice-over, B-roll.",
};

export const dynamic = "force-dynamic";

export default async function DirectorPage() {
  await requireAuth();
  return <DirectorClient />;
}
