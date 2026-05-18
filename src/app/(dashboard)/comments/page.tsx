import { requireAuth } from "@/lib/auth";
import CommentsClient from "./CommentsClient";

export const metadata = {
  title: "Comment Drafter — ClipForge",
  description: "Sosyal medya yorumlarına marka sesinde AI yanıt taslağı.",
};

export const dynamic = "force-dynamic";

export default async function CommentsPage() {
  await requireAuth();
  return <CommentsClient />;
}
