import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import {
  createCheckoutForm,
  getPricingPlanRefCode,
  type IyzicoCustomer,
  type PaidPlan,
  type BillingPeriod,
} from "@/lib/iyzico";
import { errorResponse, successResponse } from "@/lib/validations";

const bodySchema = z.object({
  planType: z.enum(["STARTER", "PRO", "AGENCY"]),
  billingPeriod: z.enum(["monthly", "yearly"]),
});

export async function POST(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Fetch user for billing info
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: authUser.id },
    select: { id: true, email: true, name: true, plan: true },
  });

  // Don't allow downgrade via checkout
  if (user.plan === body.planType) {
    return NextResponse.json(
      errorResponse("Zaten bu plana sahipsiniz"),
      { status: 400 }
    );
  }

  // Get iyzico pricing plan reference code from env
  let pricingPlanReferenceCode: string;
  try {
    pricingPlanReferenceCode = getPricingPlanRefCode(
      body.planType as PaidPlan,
      body.billingPeriod as BillingPeriod
    );
  } catch {
    return NextResponse.json(
      errorResponse("Plan yapılandırması eksik"),
      { status: 500 }
    );
  }

  // Build buyer info from user
  const nameParts = (user.name ?? user.email.split("@")[0]).split(" ");
  const firstName = nameParts[0] ?? "Kullanıcı";
  const lastName = nameParts.slice(1).join(" ") || firstName;

  // Client IP for iyzico fraud check
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "85.34.78.112"; // fallback for local dev

  const customer: IyzicoCustomer = {
    name: firstName,
    surname: lastName,
    email: user.email,
    identityNumber: "11111111111", // sandbox placeholder; collect in production
    gsmNumber: "+905555555555",    // sandbox placeholder; collect in production
    billingAddress: {
      contactName: `${firstName} ${lastName}`,
      city: "Istanbul",
      country: "Turkey",
      address: "Türkiye",
      zipCode: "34000",
    },
    shippingAddress: {
      contactName: `${firstName} ${lastName}`,
      city: "Istanbul",
      country: "Turkey",
      address: "Türkiye",
      zipCode: "34000",
    },
  };

  const callbackUrl =
    process.env.IYZICO_CALLBACK_URL ??
    `${process.env.NEXT_PUBLIC_APP_URL}/api/billing/callback`;

  try {
    const result = await createCheckoutForm({
      locale: "tr",
      conversationId: `${user.id}-${Date.now()}`,
      callbackUrl,
      pricingPlanReferenceCode,
      subscriptionInitialStatus: "ACTIVE",
      customer,
    });

    if (result.status !== "success" || !result.checkoutFormContent) {
      console.error("[billing/checkout] iyzico error:", result);
      return NextResponse.json(
        errorResponse(result.errorMessage ?? "Ödeme formu oluşturulamadı"),
        { status: 502 }
      );
    }

    return NextResponse.json(
      successResponse({
        checkoutFormContent: result.checkoutFormContent,
        token: result.token,
      })
    );
  } catch (err) {
    console.error("[billing/checkout] unexpected error:", err);
    return NextResponse.json(
      errorResponse("Ödeme sistemi hatası. Lütfen tekrar deneyin."),
      { status: 502 }
    );
  }
}
