import { requireAuth } from "@/lib/auth";
import ScriptsClient from "./ScriptsClient";

export const metadata = {
  title: "AI Senaryo Yazarı — ClipForge",
  description:
    "Konuyu yaz, AI 60 saniyelik viral senaryo üretsin. Okuyup kaydet, klip çıksın.",
};

export const dynamic = "force-dynamic";

export default async function ScriptsPage() {
  await requireAuth();
  return <ScriptsClient />;
}
