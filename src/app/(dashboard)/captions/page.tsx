import { requireAuth } from "@/lib/auth";
import CaptionsClient from "./CaptionsClient";

export const metadata = {
  title: "Caption Studio — ClipForge",
  description: "Tek konu için 6 farklı tonda caption üret. Viral, storytelling, educational, provocative, humor, business.",
};

export const dynamic = "force-dynamic";

export default async function CaptionsPage() {
  await requireAuth();
  return <CaptionsClient />;
}
