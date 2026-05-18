import { requireAuth } from "@/lib/auth";
import { PLAN_LIMITS } from "@/lib/constants";
import UploadClient from "./UploadClient";

export const metadata = { title: "New Project — ClipForge" };

export default async function NewPage() {
  const user = await requireAuth("/new");
  const limits = PLAN_LIMITS[user.plan];
  const creditsRemaining = Math.max(0, user.creditsLimit - user.creditsUsed);

  return (
    <UploadClient
      userId={user.id}
      plan={user.plan}
      creditsRemaining={creditsRemaining}
      creditsLimit={user.creditsLimit}
      maxFileSizeMb={limits.maxFileSizeMb}
    />
  );
}
