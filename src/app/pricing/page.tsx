import { getCurrentUser } from "@/lib/auth";
import PricingClient from "./PricingClient";

export const metadata = {
  title: "Fiyatlandırma — ClipForge",
  description: "İhtiyacına göre plan seç. İstediğin zaman yükselt veya iptal et.",
};

export default async function PricingPage() {
  const user = await getCurrentUser();

  return (
    <PricingClient
      currentPlan={user?.plan ?? null}
      isLoggedIn={!!user}
    />
  );
}
