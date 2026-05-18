import { requireAuth } from "@/lib/auth";
import InboxClient from "./InboxClient";

export const metadata = {
  title: "Bildirimler — ClipForge",
  description: "Projelerin, paylaşımların ve AI aksiyonların — tek yerde.",
};

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  await requireAuth();
  return <InboxClient />;
}
