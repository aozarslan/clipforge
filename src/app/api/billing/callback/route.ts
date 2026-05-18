import { NextRequest, NextResponse } from "next/server";
import { retrieveCheckoutForm } from "@/lib/iyzico";
import { prisma } from "@/lib/prisma";
import { PLAN_LIMITS } from "@/lib/constants";
import { removeWatermarksQueue } from "@/lib/queue";
import type { PlanType } from "@prisma/client";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

// iyzico posts to this URL with token in form body (application/x-www-form-urlencoded)
export async function POST(request: NextRequest) {
  let token: string | null = null;

  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("application/x-www-form-urlencoded")) {
      const text = await request.text();
      const params = new URLSearchParams(text);
      token = params.get("token");
    } else {
      // Fallback: try JSON
      const body = await request.json().catch(() => ({}));
      token = body.token ?? null;
    }
  } catch {
    return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
  }

  if (!token) {
    console.error("[billing/callback] No token in callback");
    return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
  }

  try {
    const result = await retrieveCheckoutForm(token);
    console.log("[billing/callback] iyzico result:", JSON.stringify(result));

    if (result.status !== "success" || !result.customerReferenceCode) {
      console.error("[billing/callback] Payment failed:", result.errorMessage);
      return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
    }

    // Derive plan from pricingPlanReferenceCode
    const plan = getPlanFromRefCode(result.pricingPlanReferenceCode ?? "");
    if (!plan) {
      console.error("[billing/callback] Unknown pricing plan ref:", result.pricingPlanReferenceCode);
      return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
    }

    // Find user by iyzico customer reference or conversationId stored at checkout
    // iyzico stores customerReferenceCode — we use it as our lookup key (stripeCustomerId field)
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { stripeCustomerId: result.customerReferenceCode },
          { email: { not: "" } }, // fallback handled below
        ],
      },
    });

    // If we can't find via customerReferenceCode, attempt lookup via subscriptionReferenceCode
    // stored in conversationId format: "{userId}-{timestamp}"
    // We'll retrieve it differently: query by stripeSubId = referenceCode
    let targetUser = user;

    if (!targetUser && result.referenceCode) {
      targetUser = await prisma.user.findFirst({
        where: { stripeSubId: result.parentReferenceCode ?? result.referenceCode },
      });
    }

    if (!targetUser) {
      // Last resort: look up via subscriptionReferenceCode in stripeCustomerId
      console.error("[billing/callback] Could not find user for customerRef:", result.customerReferenceCode);
      return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
    }

    // Upgrade user plan
    const previousPlan = targetUser.plan;
    const newCreditsLimit = PLAN_LIMITS[plan].creditsPerMonth;
    await prisma.user.update({
      where: { id: targetUser.id },
      data: {
        plan,
        creditsLimit: newCreditsLimit,
        creditsUsed: 0, // reset on new subscription
        stripeCustomerId: result.customerReferenceCode ?? targetUser.stripeCustomerId,
        stripeSubId: result.referenceCode ?? targetUser.stripeSubId,
      },
    });

    // Log usage event
    await prisma.usageLog.create({
      data: {
        userId: targetUser.id,
        action: "subscription.started",
        creditsUsed: 0,
        metadata: {
          plan,
          referenceCode: result.referenceCode,
          pricingPlanReferenceCode: result.pricingPlanReferenceCode,
        },
      },
    });

    // If upgrading from FREE, kick off watermark cleanup
    if (previousPlan === "FREE" && plan !== "FREE") {
      await removeWatermarksQueue.add(
        `remove-watermarks-${targetUser.id}`,
        { userId: targetUser.id },
        { jobId: `remove-watermarks-${targetUser.id}` } // dedup
      );
      console.log(`[billing/callback] Queued watermark cleanup for user ${targetUser.id}`);
    }

    console.log(`[billing/callback] User ${targetUser.id} upgraded to ${plan}`);
    return NextResponse.redirect(`${APP_URL}/dashboard?payment=success`);
  } catch (err) {
    console.error("[billing/callback] Error processing callback:", err);
    return NextResponse.redirect(`${APP_URL}/pricing?payment=failed`);
  }
}

// ---------------------------------------------------------------------------
// Helper: reverse-lookup plan from pricing plan reference code
// ---------------------------------------------------------------------------

function getPlanFromRefCode(refCode: string): PlanType | null {
  const planEnvMap: Array<{ key: string; plan: PlanType }> = [
    { key: "IYZICO_PLAN_STARTER_MONTHLY", plan: "STARTER" },
    { key: "IYZICO_PLAN_STARTER_YEARLY", plan: "STARTER" },
    { key: "IYZICO_PLAN_PRO_MONTHLY", plan: "PRO" },
    { key: "IYZICO_PLAN_PRO_YEARLY", plan: "PRO" },
    { key: "IYZICO_PLAN_AGENCY_MONTHLY", plan: "AGENCY" },
    { key: "IYZICO_PLAN_AGENCY_YEARLY", plan: "AGENCY" },
  ];

  for (const { key, plan } of planEnvMap) {
    if (process.env[key] === refCode) return plan;
  }
  return null;
}
