// iyzipay uses dynamic `require(modelsPath + '/' + fileName)` internally which
// breaks Turbopack's static analysis (causes module-not-found cascades that
// 500 the entire app). We bypass this by loading via createRequire at call
// time — the package never enters Turbopack's bundle graph.
import { createRequire } from "node:module";
import crypto from "node:crypto";

const nodeRequire = createRequire(import.meta.url);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _Iyzipay: any = null;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function loadIyzipay(): any {
  if (!_Iyzipay) {
    _Iyzipay = nodeRequire("iyzipay");
  }
  return _Iyzipay;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface IyzicoAddress {
  contactName: string;
  city: string;
  country: string;
  address: string;
  zipCode?: string;
}

export interface IyzicoCustomer {
  name: string;
  surname: string;
  email: string;
  identityNumber: string;  // TC or passport — use "11111111111" in sandbox
  gsmNumber?: string;
  billingAddress: IyzicoAddress;
  shippingAddress: IyzicoAddress;
}

export interface CheckoutFormInitRequest {
  locale?: string;
  conversationId?: string;
  callbackUrl: string;
  pricingPlanReferenceCode: string;
  subscriptionInitialStatus?: "ACTIVE" | "PENDING";
  customer: IyzicoCustomer;
}

export interface CheckoutFormResult {
  status: string;
  errorCode?: string;
  errorMessage?: string;
  errorGroup?: string;
  checkoutFormContent?: string;
  token?: string;
  tokenExpireTime?: number;
}

export interface CheckoutFormRetrieveResult {
  status: string;
  errorCode?: string;
  errorMessage?: string;
  subscriptionStatus?: string;
  referenceCode?: string;
  parentReferenceCode?: string;
  pricingPlanReferenceCode?: string;
  customerReferenceCode?: string;
}

// ---------------------------------------------------------------------------
// Singleton client
// ---------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _client: any = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getClient(): any {
  if (!_client) {
    const apiKey = process.env.IYZICO_API_KEY;
    const secretKey = process.env.IYZICO_SECRET_KEY;
    const uri = process.env.IYZICO_URI ?? "https://sandbox-api.iyzipay.com";

    if (!apiKey || !secretKey) {
      throw new Error("IYZICO_API_KEY and IYZICO_SECRET_KEY must be set");
    }

    const Iyzipay = loadIyzipay();
    _client = new Iyzipay({ apiKey, secretKey, uri });
  }
  return _client;
}

// ---------------------------------------------------------------------------
// Promisified helpers
// ---------------------------------------------------------------------------

/** Creates an iyzico hosted subscription checkout form. Returns the HTML form content. */
export function createCheckoutForm(
  request: CheckoutFormInitRequest
): Promise<CheckoutFormResult> {
  return new Promise((resolve, reject) => {
    getClient().subscriptionCheckoutForm.initialize(
      request,
      (err: Error | null, result: CheckoutFormResult) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
  });
}

/** Retrieves the result of a subscription checkout form by token. */
export function retrieveCheckoutForm(
  checkoutFormToken: string
): Promise<CheckoutFormRetrieveResult> {
  return new Promise((resolve, reject) => {
    getClient().subscriptionCheckoutForm.retrieve(
      { checkoutFormToken },
      (err: Error | null, result: CheckoutFormRetrieveResult) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
  });
}

// ---------------------------------------------------------------------------
// Webhook signature verification
// ---------------------------------------------------------------------------

/**
 * Verifies the X-IYZ-SIGNATURE header from iyzico webhooks.
 * iyzipay signs: iyziReferenceCode + iyziEventTime + iyziEventType
 * using HMAC-SHA256 with the merchant's secret key.
 */
export function verifyWebhookSignature(
  params: string[],
  signature: string
): boolean {
  const secretKey = process.env.IYZICO_SECRET_KEY;
  if (!secretKey) return false;

  const dataToSign = params.join(":");
  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(dataToSign)
    .digest("hex");

  // Constant-time comparison to prevent timing attacks
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(signature, "hex")
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Plan → pricing plan reference code mapping (from iyzico merchant panel)
// ---------------------------------------------------------------------------

export type BillingPeriod = "monthly" | "yearly";
export type PaidPlan = "STARTER" | "PRO" | "AGENCY";

/** Cancels an active iyzico subscription by its reference code. */
export function cancelSubscription(
  subscriptionReferenceCode: string
): Promise<{ status: string; errorCode?: string; errorMessage?: string }> {
  return new Promise((resolve, reject) => {
    getClient().subscription.cancel(
      { subscriptionReferenceCode },
      (err: Error | null, result: { status: string; errorCode?: string; errorMessage?: string }) => {
        if (err) return reject(err);
        resolve(result);
      }
    );
  });
}

export function getPricingPlanRefCode(
  plan: PaidPlan,
  period: BillingPeriod
): string {
  const key =
    `IYZICO_PLAN_${plan}_${period.toUpperCase()}` as keyof NodeJS.ProcessEnv;
  const code = process.env[key];
  if (!code) {
    throw new Error(`Missing env var: ${key}`);
  }
  return code;
}
