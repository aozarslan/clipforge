import { requireAuth } from "@/lib/auth";
import TrendsClient from "./TrendsClient";

export const metadata = {
  title: "Trend Radar — ClipForge",
  description:
    "Türk sosyal medyasında bugün viral olan sound, hashtag, konu ve format'lar — tek yerde.",
};

export const dynamic = "force-dynamic";

export default async function TrendsPage() {
  await requireAuth();
  return <TrendsClient />;
}
