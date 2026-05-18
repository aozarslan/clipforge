import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cancelSubscription } from "@/lib/iyzico";

export async function POST() {
  let user: Awaited<ReturnType<typeof requireAuth>>;

  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  // Must have an active paid subscription to cancel
  if (!user.stripeSubId || user.plan === "FREE") {
    return NextResponse.json(
      { success: false, error: "No active subscription to cancel" },
      { status: 400 }
    );
  }

  try {
    const result = await cancelSubscription(user.stripeSubId);

    if (result.status !== "success") {
      return NextResponse.json(
        { success: false, error: result.errorMessage ?? "iyzico cancellation failed" },
        { status: 502 }
      );
    }

    // Downgrade to FREE immediately
    await prisma.user.update({
      where: { id: user.id },
      data: {
        plan: "FREE",
        creditsLimit: 3,
        stripeSubId: null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[billing/portal] Cancel subscription error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to cancel subscription" },
      { status: 500 }
    );
  }
}
