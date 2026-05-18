/**
 * Caption JSON shape. Two valid forms exist in practice:
 * - Pipeline output: `{ text }` (single caption used everywhere)
 * - ContentEditor edited: `{ tiktok, instagram, youtube_shorts }` (per-platform variants)
 *
 * Consumers should read whichever is present.
 */
export interface ClipCaption {
  text?: string;
  tiktok?: string;
  instagram?: string;
  youtube_shorts?: string;
}

export interface HookItem {
  text: string;
  style: string;
  strength: number;
}

export interface ClipHook {
  hooks?: HookItem[];
  text?: string;
  excerpt?: string;
  content_type?: string;
  watermarkedFileKey?: string;
}

export interface ClipData {
  id: string;
  startTime: number;
  endTime: number;
  duration: number;
  title: string | null;
  viralScore: number | null;
  status: string;
  caption: ClipCaption | null;
  hook: ClipHook | null;
  hashtags: string[];
  thumbnailUrl: string | null;
  fileKey: string | null;
  tiktokReady: boolean;
  reelsReady: boolean;
  shortsReady: boolean;
}

export interface ProjectData {
  id: string;
  title: string | null;
  status: string;
  progress: number;
  errorMessage: string | null;
  duration: number | null;
  createdAt: string;
}

export type ClipPlatform = "tiktok" | "instagram" | "youtube_shorts";

export function viralScoreStyle(score: number | null) {
  if (score === null) return "bg-zinc-800 text-zinc-400 ring-zinc-700";
  if (score >= 80) return "bg-emerald-500/20 text-emerald-400 ring-emerald-500/30";
  if (score >= 50) return "bg-amber-500/20 text-amber-400 ring-amber-500/30";
  return "bg-red-500/20 text-red-400 ring-red-500/30";
}
