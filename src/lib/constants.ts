import { PlanType } from "@prisma/client";

// ---------------------------------------------------------------------------
// Plan limits
// ---------------------------------------------------------------------------

export const PLAN_LIMITS: Record<
  PlanType,
  {
    creditsPerMonth: number;
    maxFileSizeMb: number;
    maxDurationMinutes: number;
    maxClipsPerProject: number;
    watermark: boolean;
    priorityQueue: boolean;
  }
> = {
  FREE: {
    creditsPerMonth: 3,
    maxFileSizeMb: 500,
    maxDurationMinutes: 30,
    maxClipsPerProject: 5,
    watermark: true,
    priorityQueue: false,
  },
  STARTER: {
    creditsPerMonth: 20,
    maxFileSizeMb: 2048,
    maxDurationMinutes: 120,
    maxClipsPerProject: 20,
    watermark: false,
    priorityQueue: false,
  },
  PRO: {
    creditsPerMonth: 60,
    maxFileSizeMb: 5120,
    maxDurationMinutes: 240,
    maxClipsPerProject: 50,
    watermark: false,
    priorityQueue: true,
  },
  AGENCY: {
    creditsPerMonth: 200,
    maxFileSizeMb: 10240,
    maxDurationMinutes: 480,
    maxClipsPerProject: 200,
    watermark: false,
    priorityQueue: true,
  },
};

// ---------------------------------------------------------------------------
// Pricing (in USD cents)
// ---------------------------------------------------------------------------

export const PRICING: Record<
  Exclude<PlanType, "FREE">,
  {
    name: string;
    monthlyPriceCents: number;
    yearlyPriceCents: number;
    stripePriceIdMonthly: string;
    stripePriceIdYearly: string;
    description: string;
    features: string[];
  }
> = {
  STARTER: {
    name: "Starter",
    monthlyPriceCents: 2900,
    yearlyPriceCents: 29000,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_STARTER_MONTHLY ?? "",
    stripePriceIdYearly: process.env.STRIPE_PRICE_STARTER_YEARLY ?? "",
    description: "For creators just getting started",
    features: [
      "20 credits / month",
      "Up to 2 GB uploads",
      "2-hour videos",
      "No watermark",
      "20 clips per project",
    ],
  },
  PRO: {
    name: "Pro",
    monthlyPriceCents: 7900,
    yearlyPriceCents: 79000,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_PRO_MONTHLY ?? "",
    stripePriceIdYearly: process.env.STRIPE_PRICE_PRO_YEARLY ?? "",
    description: "For serious content creators",
    features: [
      "60 credits / month",
      "Up to 5 GB uploads",
      "4-hour videos",
      "Priority queue",
      "50 clips per project",
    ],
  },
  AGENCY: {
    name: "Agency",
    monthlyPriceCents: 19900,
    yearlyPriceCents: 199000,
    stripePriceIdMonthly: process.env.STRIPE_PRICE_AGENCY_MONTHLY ?? "",
    stripePriceIdYearly: process.env.STRIPE_PRICE_AGENCY_YEARLY ?? "",
    description: "For teams and agencies",
    features: [
      "200 credits / month",
      "Up to 10 GB uploads",
      "8-hour videos",
      "Priority queue",
      "200 clips per project",
    ],
  },
};

// ---------------------------------------------------------------------------
// App constants
// ---------------------------------------------------------------------------

export const APP_NAME = "ClipForge";
export const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

export const SUPPORTED_VIDEO_TYPES = [
  "video/mp4",
  "video/quicktime",
  "video/x-msvideo",
  "video/webm",
  "video/mpeg",
];

export const SUPPORTED_AUDIO_TYPES = [
  "audio/mpeg",
  "audio/wav",
  "audio/mp4",
  "audio/ogg",
  "audio/webm",
];

export const SUPPORTED_MIME_TYPES = [
  ...SUPPORTED_VIDEO_TYPES,
  ...SUPPORTED_AUDIO_TYPES,
];

// Clip target platforms
export const CLIP_PLATFORMS = ["tiktok", "reels", "shorts"] as const;
export type ClipPlatform = (typeof CLIP_PLATFORMS)[number];

export const PLATFORM_DIMENSIONS: Record<
  ClipPlatform,
  { width: number; height: number; aspectRatio: string }
> = {
  tiktok: { width: 1080, height: 1920, aspectRatio: "9:16" },
  reels: { width: 1080, height: 1920, aspectRatio: "9:16" },
  shorts: { width: 1080, height: 1920, aspectRatio: "9:16" },
};

// BullMQ queue names
export const QUEUE_NAMES = {
  PROCESS_VIDEO: "process-video",
  DOWNLOAD_YOUTUBE: "download-youtube",
  TRANSCRIPTION: "transcription",
  SELECT_SEGMENTS: "select-segments",
  CLIP_GENERATION: "clip-generation",
  CONTENT_GENERATION: "content-generation",
  BURN_SUBTITLES: "burn-subtitles",
  REMOVE_WATERMARKS: "remove-watermarks",
  RECUT_CLIP: "recut-clip",
} as const;

// ---------------------------------------------------------------------------
// iyzico Plan Pricing (amounts in Turkish Kuruş — iyzipay standard)
// 1 TL = 100 kuruş
// ---------------------------------------------------------------------------

export const PLAN_PRICING: Record<
  Exclude<PlanType, "FREE">,
  {
    monthly: number;         // kuruş/ay (aylık ödemede)
    yearly: number;          // kuruş/yıl (toplam yıllık ücret)
    yearly_monthly: number;  // kuruş/ay görünen fiyat (yıllık ödemede)
    discount_percent: number;
    discount_label: string;
    currency: string;
  }
> = {
  STARTER: {
    monthly:         59900,
    yearly:         539000,  // ₺5.390/yıl
    yearly_monthly:  44917,  // ₺449/ay
    discount_percent: 25,
    discount_label: "3 ay bedava",
    currency: "TRY",
  },
  PRO: {
    monthly:         149900,
    yearly:         1349000, // ₺13.490/yıl
    yearly_monthly:  112417, // ₺1.124/ay
    discount_percent: 25,
    discount_label: "3 ay bedava",
    currency: "TRY",
  },
  AGENCY: {
    monthly:         449900,
    yearly:         4499000, // ₺44.990/yıl
    yearly_monthly:  374917, // ₺3.749/ay
    discount_percent: 17,
    discount_label: "2 ay bedava",
    currency: "TRY",
  },
};

/** Format kuruş → "₺599" display string */
export function formatTRY(kurus: number): string {
  return `₺${(kurus / 100).toLocaleString("tr-TR")}`;
}

// Viral score thresholds
export const VIRAL_SCORE = {
  HIGH: 80,
  MEDIUM: 50,
  LOW: 0,
} as const;
