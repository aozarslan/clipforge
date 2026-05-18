import { getCurrentUser } from "@/lib/auth";
import LandingPage from "./LandingPage";

export const metadata = {
  title: "ClipForge — Uzun Videoları Viral Kliplere Dönüştür",
  description:
    "AI destekli klip motoru. YouTube veya video yükle, viral anları otomatik bul, TikTok/Reels/Shorts için optimize et. Ücretsiz dene.",
};

export default async function Home() {
  const user = await getCurrentUser();
  return <LandingPage isLoggedIn={!!user} />;
}
