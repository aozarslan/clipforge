import { z } from "zod";
import { SUPPORTED_MIME_TYPES } from "./constants";

// ---------------------------------------------------------------------------
// Common
// ---------------------------------------------------------------------------

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

export const uploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  contentType: z.string().refine((v) => SUPPORTED_MIME_TYPES.includes(v), {
    message: "Unsupported file type",
  }),
  fileSizeBytes: z.number().int().positive(),
});

export type UploadRequest = z.infer<typeof uploadRequestSchema>;

// ---------------------------------------------------------------------------
// Project
// ---------------------------------------------------------------------------

export const createProjectSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  sourceUrl: z.url().optional(),
  sourceFileKey: z.string().min(1).optional(),
}).refine(
  (data) => data.sourceUrl ?? data.sourceFileKey,
  { message: "Either sourceUrl or sourceFileKey is required" }
);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;

export const updateProjectSchema = z.object({
  title: z.string().min(1).max(100).optional(),
  status: z
    .enum([
      "UPLOADING",
      "QUEUED",
      "TRANSCRIBING",
      "ANALYZING",
      "CLIPPING",
      "GENERATING",
      "COMPLETED",
      "FAILED",
    ])
    .optional(),
  progress: z.number().int().min(0).max(100).optional(),
  errorMessage: z.string().max(500).nullable().optional(),
});

export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;

// ---------------------------------------------------------------------------
// Clip
// ---------------------------------------------------------------------------

export const createClipSchema = z.object({
  projectId: z.string().cuid(),
  startTime: z.number().min(0),
  endTime: z.number().min(0),
  title: z.string().max(200).optional(),
}).refine((data) => data.endTime > data.startTime, {
  message: "endTime must be greater than startTime",
  path: ["endTime"],
});

export type CreateClipInput = z.infer<typeof createClipSchema>;

export const updateClipSchema = z.object({
  title: z.string().max(200).optional(),
  caption: z.record(z.string(), z.unknown()).optional(),
  hook: z.record(z.string(), z.unknown()).optional(),
  hashtags: z.array(z.string().max(100)).max(30).optional(),
  viralScore: z.number().int().min(0).max(100).optional(),
  tiktokReady: z.boolean().optional(),
  reelsReady: z.boolean().optional(),
  shortsReady: z.boolean().optional(),
});

export type UpdateClipInput = z.infer<typeof updateClipSchema>;

// ---------------------------------------------------------------------------
// Stripe / Billing
// ---------------------------------------------------------------------------

export const createCheckoutSchema = z.object({
  plan: z.enum(["STARTER", "PRO", "AGENCY"]),
  interval: z.enum(["monthly", "yearly"]),
});

export type CreateCheckoutInput = z.infer<typeof createCheckoutSchema>;

// ---------------------------------------------------------------------------
// API response helpers
// ---------------------------------------------------------------------------

export type ApiResponse<T = unknown> =
  | { success: true; data: T; error?: never }
  | { success: false; data?: never; error: string };

export function successResponse<T>(data: T): ApiResponse<T> {
  return { success: true, data };
}

export function errorResponse(error: unknown): ApiResponse<never> {
  // Zod validation errors → join "path: message" pairs
  if (error instanceof z.ZodError) {
    const message = error.issues
      .map((e: z.core.$ZodIssue) => {
        const path = e.path.join(".");
        return path ? `${path}: ${e.message}` : e.message;
      })
      .join(", ");
    return { success: false, error: message };
  }
  // Strings — many call sites pass a literal error message; surface it directly.
  if (typeof error === "string" && error.trim()) {
    return { success: false, error: error };
  }
  // Standard Error instances
  if (error instanceof Error) {
    return { success: false, error: error.message };
  }
  // Objects with a `message` field (e.g. PostgrestError, custom shapes)
  if (error && typeof error === "object" && "message" in error) {
    const m = (error as { message?: unknown }).message;
    if (typeof m === "string" && m.trim()) {
      return { success: false, error: m };
    }
  }
  // True unknown — log so we can debug
  console.error("[errorResponse] Unhandled error shape:", error);
  return { success: false, error: "Beklenmedik bir hata oluştu" };
}
