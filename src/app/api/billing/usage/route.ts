import { NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";

export async function GET() {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: authUser.id },
    select: {
      plan: true,
      creditsUsed: true,
      creditsLimit: true,
      stripeSubId: true,
      updatedAt: true,
    },
  });

  if (!user) {
    return NextResponse.json(errorResponse("User not found"), { status: 404 });
  }

  // Determine subscription status from last usage log
  const lastPaymentLog = await prisma.usageLog.findFirst({
    where: {
      userId: authUser.id,
      action: {
        in: [
          "subscription.started",
          "subscription.renewal",
          "subscription.payment_failed",
          "subscription.downgraded",
        ],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  let subscriptionStatus: "active" | "payment_failed" | "cancelled" | "free" = "free";
  if (user.plan !== "FREE") {
    const lastAction = lastPaymentLog?.action;
    if (lastAction === "subscription.payment_failed") {
      subscriptionStatus = "payment_failed";
    } else if (lastAction === "subscription.downgraded") {
      subscriptionStatus = "cancelled";
    } else {
      subscriptionStatus = "active";
    }
  }

  // Estimate next payment date (monthly, from last renewal or started)
  let nextPaymentDate: string | null = null;
  if (subscriptionStatus === "active" && lastPaymentLog) {
    const next = new Date(lastPaymentLog.createdAt);
    next.setMonth(next.getMonth() + 1);
    nextPaymentDate = next.toISOString();
  }

  return NextResponse.json(
    successResponse({
      plan: user.plan,
      creditsUsed: user.creditsUsed,
      creditsLimit: user.creditsLimit,
      creditsRemaining: Math.max(0, user.creditsLimit - user.creditsUsed),
      subscriptionStatus,
      nextPaymentDate,
      hasActiveSubscription: user.stripeSubId !== null,
    })
  );
}
