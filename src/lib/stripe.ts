import Stripe from "stripe";

function getEnv(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing environment variable: ${key}`);
  return value;
}

export const stripe = new Stripe(getEnv("STRIPE_SECRET_KEY"), {
  apiVersion: "2026-03-25.dahlia",
  typescript: true,
});

/**
 * Constructs and verifies a Stripe webhook event.
 * Throws if the signature is invalid.
 */
export function constructWebhookEvent(
  payload: string | Buffer,
  signature: string
): Stripe.Event {
  return stripe.webhooks.constructEvent(
    payload,
    signature,
    getEnv("STRIPE_WEBHOOK_SECRET")
  );
}
