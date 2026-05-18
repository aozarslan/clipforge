import type { ProjectStatus } from "@prisma/client";

/** Turkish-facing status label for badges/chips. */
export const STATUS_LABEL: Record<ProjectStatus, string> = {
  UPLOADING: "Yükleniyor",
  QUEUED: "Sırada",
  TRANSCRIBING: "Transkript",
  ANALYZING: "Analiz",
  CLIPPING: "Kırpılıyor",
  GENERATING: "İçerik",
  COMPLETED: "Tamamlandı",
  FAILED: "Başarısız",
};

/** Tailwind class for the colored status dot. */
export const STATUS_DOT: Record<ProjectStatus, string> = {
  UPLOADING: "bg-zinc-500",
  QUEUED: "bg-zinc-500",
  TRANSCRIBING: "bg-blue-500",
  ANALYZING: "bg-blue-500",
  CLIPPING: "bg-violet-500",
  GENERATING: "bg-violet-500",
  COMPLETED: "bg-emerald-500",
  FAILED: "bg-red-500",
};

/** Coarse buckets for filter chips. */
export const STATUS_BUCKETS = {
  all: null,
  processing: ["UPLOADING", "QUEUED", "TRANSCRIBING", "ANALYZING", "CLIPPING", "GENERATING"] as const,
  completed: ["COMPLETED"] as const,
  failed: ["FAILED"] as const,
};

export type StatusBucket = keyof typeof STATUS_BUCKETS;

export function bucketLabel(b: StatusBucket): string {
  switch (b) {
    case "all":
      return "Tümü";
    case "processing":
      return "İşleniyor";
    case "completed":
      return "Tamamlandı";
    case "failed":
      return "Başarısız";
  }
}
