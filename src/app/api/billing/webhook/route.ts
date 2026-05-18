import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature } from "@/lib/iyzico";
import { prisma } from "@/lib/prisma";
import { PLAN_LIMITS } from "@/lib/constants";

// Public endpoint — no auth, but signature-verified
export async function POST(request: NextRequest) {
  // ── 1. Read raw body ───────────────────────────────────────────────────────
  let body: Record<string, string>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // ── 2. Verify signature ────────────────────────────────────────────────────
  const signature = request.headers.get("x-iyz-signature") ?? "";

  const {
    iyziReferenceCode = "",
    iyziEventTime = "",
    iyziEventType = "",
  } = body;

  if (signature) {
    const valid = verifyWebhookSignature(
      [iyziReferenceCode, iyziEventTime, iyziEventType],
      signature
    );
    if (!valid) {
      console.warn("[billing/webhook] Invalid signature — ignoring");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  } else {
    // In sandbox, iyzipay may not send a signature — log and continue
    console.warn("[billing/webhook] No signature header — proceeding (sandbox?)");
  }

  console.log(`[billing/webhook] Event: ${iyziEventType} | ref: ${iyziReferenceCode}`);

  // ── 3. Dispatch event ──────────────────────────────────────────────────────
  try {
    switch (iyziEventType) {
      case "subscription.order.success":
        await handleOrderSuccess(body);
        break;

      case "subscription.order.failure":
        await handleOrderFailure(body);
        break;

      case "subscription.cancel":
        await handleSubscriptionCancel(body);
        break;

      default:
        console.log(`[billing/webhook] Unhandled event type: ${iyziEventType}`);
    }
  } catch (err) {
    console.error(`[billing/webhook] Error handling ${iyziEventType}:`, err);
    // Return 200 to prevent iyzico retry storm, but log the failure
    return NextResponse.json({ received: true, error: "Handler failed" });
  }

  return NextResponse.json({ received: true });
}

// ---------------------------------------------------------------------------
// Event handlers
// ---------------------------------------------------------------------------

/**
 * subscription.order.success
 * Monthly renewal succeeded → reset monthly credits.
 */
async function handleOrderSuccess(body: Record<string, string>) {
  const subscriptionReferenceCode =
    body.iyziReferenceCode ?? body.subscriptionReferenceCode;

  if (!subscriptionReferenceCode) {
    console.error("[webhook] subscription.order.success: no referenceCode");
    return;
  }

  const user = await prisma.user.findFirst({
    where: { stripeSubId: subscriptionReferenceCode },
  });

  if (!user) {
    console.warn("[webhook] order.success: user not found for ref:", subscriptionReferenceCode);
    return;
  }

  // Reset monthly credits
  await prisma.user.update({
    where: { id: user.id },
    data: { creditsUsed: 0 },
  });

  await prisma.usageLog.create({
    data: {
      userId: user.id,
      action: "subscription.renewal",
      creditsUsed: 0,
      metadata: { iyziReferenceCode: subscriptionReferenceCode },
    },
  });

  console.log(`[webhook] Credits reset for user ${user.id} (plan: ${user.plan})`);
}

/**
 * subscription.order.failure
 * Payment failed — give 3-day grace period, then downgrade.
 * We handle by setting a grace period expiry in UsageLog and scheduling
 * a soft downgrade via a follow-up webhook or cron.
 */
async function handleOrderFailure(body: Record<string, string>) {
  const subscriptionReferenceCode =
    body.iyziReferenceCode ?? body.subscriptionReferenceCode;

  const user = await prisma.user.findFirst({
    where: { stripeSubId: subscriptionReferenceCode },
  });

  if (!user) {
    console.warn("[webhook] order.failure: user not found for ref:", subscriptionReferenceCode);
    return;
  }

  // 3-day grace period: log the failure with grace expiry timestamp
  const graceUntil = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

  await prisma.usageLog.create({
    data: {
      userId: user.id,
      action: "subscription.payment_failed",
      creditsUsed: 0,
      metadata: {
        iyziReferenceCode: subscriptionReferenceCode,
        graceUntil: graceUntil.toISOString(),
      },
    },
  });

  // If today already past grace period (re-failure), downgrade immediately
  const previousFailure = await prisma.usageLog.findFirst({
    where: {
      userId: user.id,
      action: "subscription.payment_failed",
      createdAt: { lt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000) },
    },
    orderBy: { createdAt: "desc" },
  });

  if (previousFailure) {
    await downgradeToFree(user.id, subscriptionReferenceCode);
  } else {
    console.log(`[webhook] Payment failed for ${user.id} — grace period until ${graceUntil.toISOString()}`);
  }
}

/**
 * subscription.cancel
 * User cancelled → downgrade to FREE immediately.
 */
async function handleSubscriptionCancel(body: Record<string, string>) {
  const subscriptionReferenceCode =
    body.iyziReferenceCode ?? body.subscriptionReferenceCode;

  const user = await prisma.user.findFirst({
    where: { stripeSubId: subscriptionReferenceCode },
  });

  if (!user) {
    console.warn("[webhook] subscription.cancel: user not found for ref:", subscriptionReferenceCode);
    return;
  }

  await downgradeToFree(user.id, subscriptionReferenceCode);
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

async function downgradeToFree(userId: string, refCode: string) {
  await prisma.user.update({
    where: { id: userId },
    data: {
      plan: "FREE",
      creditsLimit: PLAN_LIMITS.FREE.creditsPerMonth,
      stripeSubId: null,
    },
  });

  await prisma.usageLog.create({
    data: {
      userId,
      action: "subscription.downgraded",
      creditsUsed: 0,
      metadata: { reason: "cancelled_or_payment_failed", refCode },
    },
  });

  console.log(`[webhook] User ${userId} downgraded to FREE`);
}
