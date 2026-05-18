import { Queue } from "bullmq";
import { redis } from "./redis";
import { QUEUE_NAMES } from "./constants";

const connection = redis;

// Shared queue options
const defaultQueueOpts = {
  connection,
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential" as const, delay: 5000 },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 500 },
  },
};

export const processVideoQueue = new Queue(
  QUEUE_NAMES.PROCESS_VIDEO,
  defaultQueueOpts
);

export const downloadYoutubeQueue = new Queue(
  QUEUE_NAMES.DOWNLOAD_YOUTUBE,
  defaultQueueOpts
);

export const transcriptionQueue = new Queue(
  QUEUE_NAMES.TRANSCRIPTION,
  defaultQueueOpts
);

export const clipGenerationQueue = new Queue(
  QUEUE_NAMES.CLIP_GENERATION,
  defaultQueueOpts
);

export const contentGenerationQueue = new Queue(
  QUEUE_NAMES.CONTENT_GENERATION,
  defaultQueueOpts
);

export const selectSegmentsQueue = new Queue(
  QUEUE_NAMES.SELECT_SEGMENTS,
  defaultQueueOpts
);

export const burnSubtitlesQueue = new Queue(
  QUEUE_NAMES.BURN_SUBTITLES,
  defaultQueueOpts
);

export const removeWatermarksQueue = new Queue(
  QUEUE_NAMES.REMOVE_WATERMARKS,
  defaultQueueOpts
);

export const recutClipQueue = new Queue(
  QUEUE_NAMES.RECUT_CLIP,
  defaultQueueOpts
);

// Job payload types
export interface ProcessVideoJobData {
  projectId: string;
  userId: string;
  fileKey: string;
}

export interface DownloadYoutubeJobData {
  projectId: string;
  userId: string;
  url: string;
}

export interface TranscriptionJobData {
  projectId: string;
  userId: string;
  fileKey: string;
  language?: string;
}

export interface SelectSegmentsJobData {
  projectId: string;
  userId: string;
}

export interface GenerateClipsJobData {
  projectId: string;
  userId: string;
  /** R2 key of the source video to cut from. */
  fileKey: string;
}

export type SubtitleStyle = "tiktok" | "minimal" | "bold";

export interface BurnSubtitlesJobData {
  clipId: string;
  projectId: string;
  userId: string;
  hookText: string;
  subtitleStyle: SubtitleStyle;
}

export interface ContentGenerationJobData {
  projectId: string;
  userId: string;
  /** Optional subset — omit to process all clips in the project. */
  clipIds?: string[];
}

export interface RemoveWatermarksJobData {
  /** The user whose watermarked clips should be cleaned up after plan upgrade. */
  userId: string;
}

export interface RecutClipJobData {
  clipId: string;
  projectId: string;
  userId: string;
  /** New range in seconds, relative to the project's source video. */
  newStartTime: number;
  newEndTime: number;
}
