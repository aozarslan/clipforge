import DemoClient from "./DemoClient";

export const metadata = {
  title: "AI Demo — 30 saniyede viral içerik",
  description:
    "Hiç kayıt olmadan dene. Metnini ver, AI sana hook + caption + emoji + hashtag üretsin.",
  openGraph: {
    title: "ClipForge AI Demo — 30 saniyede viral içerik üret",
    description: "Kayıt olmadan dene. Türkçe AI sosyal medya içerik üreticisi.",
  },
};

export default function DemoPage() {
  return <DemoClient />;
}
