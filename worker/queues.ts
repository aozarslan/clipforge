import { Worker, type Job } from "bullmq";
import { redis } from "@/lib/redis";
import { QUEUE_NAMES } from "@/lib/constants";
import type {
  ProcessVideoJobData,
  DownloadYoutubeJobData,
  TranscriptionJobData,
  SelectSegmentsJobData,
  GenerateClipsJobData,
  ContentGenerationJobData,
  BurnSubtitlesJobData,
  RemoveWatermarksJobData,
  RecutClipJobData,
} from "@/lib/queue";
import {
  runProcessVideoPipeline,
  runDownloadYoutubePipeline,
} from "./jobs/pipeline";
import { runTranscribeJob } from "./jobs/transcribe";
import { runSelectSegmentsJob } from "./jobs/selectSegments";
import { runGenerateClipsJob } from "./jobs/generateClips";
import { runGenerateContentJob } from "./jobs/generateContent";
import { runBurnSubtitlesJob } from "./jobs/burnSubtitles";
import { runRemoveWatermarksJob } from "./jobs/removeWatermarks";
import { runRecutClipPipeline } from "./jobs/recutClip";

// ---------------------------------------------------------------------------
// Worker concurrency + Redis poll tuning
//
// CRITICAL: Upstash free tier has a 500K-command/day limit. BullMQ workers
// poll Redis via BRPOPLPUSH every `drainDelay` seconds when the queue is
// empty. With 9 workers polling at the default 5s = ~155K commands/day JUST
// from idle polling. Setting `drainDelay: 30` cuts this to ~26K/day → ~5x
// headroom. Also reduces `stalledInterval` checks (default 30s → 120s).
// ---------------------------------------------------------------------------

const CONCURRENCY = parseInt(process.env.WORKER_CONCURRENCY ?? "2", 10);
const JOB_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes hard cap per job

// How long BullMQ blocks waiting for a job before re-polling. Higher = fewer
// Redis commands when idle, at the cost of slightly slower pick-up (cold).
// Override via env for prod (Railway) where Redis is dedicated.
const DRAIN_DELAY_SEC = parseInt(process.env.WORKER_DRAIN_DELAY ?? "30", 10);
const STALLED_INTERVAL_MS = parseInt(process.env.WORKER_STALLED_INTERVAL_MS ?? "120000", 10);

const sharedWorkerOpts = {
  connection: redis,
  concurrency: CONCURRENCY,
  drainDelay: DRAIN_DELAY_SEC,
  stalledInterval: STALLED_INTERVAL_MS,
  // Reduce internal heartbeat frequency too
  lockRenewTime: 60_000, // half of lockDuration
};

/**
 * Build worker options with a custom concurrency but the same Redis-conserving
 * polling settings. Used by per-queue workers that override concurrency.
 */
function workerOpts(concurrency: number) {
  return {
    connection: redis,
    concurrency,
    drainDelay: DRAIN_DELAY_SEC,
    stalledInterval: STALLED_INTERVAL_MS,
    lockRenewTime: 60_000,
  };
}

// ---------------------------------------------------------------------------
// process-video worker
// ---------------------------------------------------------------------------

export function createProcessVideoWorker() {
  const worker = new Worker<ProcessVideoJobData>(
    QUEUE_NAMES.PROCESS_VIDEO,
    async (job: Job<ProcessVideoJobData>) => {
      console.log(`[worker] process-video ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runProcessVideoPipeline(job), JOB_TIMEOUT_MS, job.id!);
    },
    sharedWorkerOpts
  );

  attachWorkerListeners(worker, "process-video");
  return worker;
}

// ---------------------------------------------------------------------------
// download-youtube worker
// ---------------------------------------------------------------------------

export function createDownloadYoutubeWorker() {
  const worker = new Worker<DownloadYoutubeJobData>(
    QUEUE_NAMES.DOWNLOAD_YOUTUBE,
    async (job: Job<DownloadYoutubeJobData>) => {
      console.log(`[worker] download-youtube ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runDownloadYoutubePipeline(job), JOB_TIMEOUT_MS, job.id!);
    },
    sharedWorkerOpts
  );

  attachWorkerListeners(worker, "download-youtube");
  return worker;
}

// ---------------------------------------------------------------------------
// transcribe worker (I/O-bound — Whisper API, concurrency 3)
// ---------------------------------------------------------------------------

export function createTranscribeWorker() {
  const worker = new Worker<TranscriptionJobData>(
    QUEUE_NAMES.TRANSCRIPTION,
    async (job: Job<TranscriptionJobData>) => {
      console.log(`[worker] transcribe ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runTranscribeJob(job), JOB_TIMEOUT_MS, job.id!);
    },
    workerOpts(3)
  );

  attachWorkerListeners(worker, "transcribe");
  return worker;
}

// ---------------------------------------------------------------------------
// select-segments worker (Claude Sonnet, concurrency 3)
// ---------------------------------------------------------------------------

export function createSelectSegmentsWorker() {
  const worker = new Worker<SelectSegmentsJobData>(
    QUEUE_NAMES.SELECT_SEGMENTS,
    async (job: Job<SelectSegmentsJobData>) => {
      console.log(`[worker] select-segments ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runSelectSegmentsJob(job), 5 * 60 * 1000, job.id!);
    },
    workerOpts(3)
  );

  attachWorkerListeners(worker, "select-segments");
  return worker;
}

// ---------------------------------------------------------------------------
// generate-clips worker (FFmpeg CPU-heavy, low concurrency)
// ---------------------------------------------------------------------------

export function createGenerateClipsWorker() {
  const worker = new Worker<GenerateClipsJobData>(
    QUEUE_NAMES.CLIP_GENERATION,
    async (job: Job<GenerateClipsJobData>) => {
      console.log(`[worker] generate-clips ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runGenerateClipsJob(job), JOB_TIMEOUT_MS, job.id!);
    },
    workerOpts(1)
  );

  attachWorkerListeners(worker, "generate-clips");
  return worker;
}

// ---------------------------------------------------------------------------
// generate-content worker (Claude Haiku, I/O-bound, concurrency 3)
// ---------------------------------------------------------------------------

export function createGenerateContentWorker() {
  const worker = new Worker<ContentGenerationJobData>(
    QUEUE_NAMES.CONTENT_GENERATION,
    async (job: Job<ContentGenerationJobData>) => {
      console.log(`[worker] generate-content ${job.id} started (project: ${job.data.projectId})`);
      await withTimeout(runGenerateContentJob(job), 10 * 60 * 1000, job.id!);
    },
    workerOpts(3)
  );

  attachWorkerListeners(worker, "generate-content");
  return worker;
}

// ---------------------------------------------------------------------------
// burn-subtitles worker (CPU-light, concurrency 2)
// ---------------------------------------------------------------------------

export function createBurnSubtitlesWorker() {
  const worker = new Worker<BurnSubtitlesJobData>(
    QUEUE_NAMES.BURN_SUBTITLES,
    async (job: Job<BurnSubtitlesJobData>) => {
      console.log(`[worker] burn-subtitles ${job.id} started (clip: ${job.data.clipId})`);
      await withTimeout(runBurnSubtitlesJob(job), 15 * 60 * 1000, job.id!);
    },
    workerOpts(2)
  );

  attachWorkerListeners(worker, "burn-subtitles");
  return worker;
}

// ---------------------------------------------------------------------------
// remove-watermarks worker (lightweight, concurrency 5)
// ---------------------------------------------------------------------------

export function createRemoveWatermarksWorker() {
  const worker = new Worker<RemoveWatermarksJobData>(
    QUEUE_NAMES.REMOVE_WATERMARKS,
    async (job: Job<RemoveWatermarksJobData>) => {
      console.log(`[worker] remove-watermarks ${job.id} started (user: ${job.data.userId})`);
      await runRemoveWatermarksJob(job);
    },
    workerOpts(5)
  );

  attachWorkerListeners(worker, "remove-watermarks");
  return worker;
}

// ---------------------------------------------------------------------------
// recut-clip worker — AI Chat "adjust range" / future manual range edit
// ---------------------------------------------------------------------------

export function createRecutClipWorker() {
  const worker = new Worker<RecutClipJobData>(
    QUEUE_NAMES.RECUT_CLIP,
    async (job: Job<RecutClipJobData>) => {
      console.log(
        `[worker] recut-clip ${job.id} started (clip: ${job.data.clipId})`
      );
      await withTimeout(runRecutClipPipeline(job), 10 * 60 * 1000, job.id!);
    },
    workerOpts(2)
  );

  attachWorkerListeners(worker, "recut-clip");
  return worker;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

// Module-level rate-limit guard. When Upstash returns "max requests limit
// exceeded", we DON'T want every worker to keep hammering Redis. Each error
// adds another command, deepening the spiral. Instead, pause ALL workers for
// an exponential backoff window (capped at 5 minutes) and resume after.
//
// Shared across workers so one detection pauses everyone.
let rateLimitBackoffUntil = 0;
let consecutiveRateLimits = 0;
let lastLogMs = 0;

function isUpstashRateLimitError(err: unknown): boolean {
  if (!err) return false;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "object" && err && "message" in err
      ? String((err as { message: unknown }).message)
      : "";
  return msg.includes("max requests limit exceeded") || msg.includes("ERR daily request limit");
}

function handleRateLimitHit(workers: Worker[], name: string) {
  consecutiveRateLimits++;
  // Exponential: 5s, 10s, 20s, 40s, 80s, 160s, 300s (cap)
  const backoffSec = Math.min(5 * Math.pow(2, consecutiveRateLimits - 1), 300);
  rateLimitBackoffUntil = Date.now() + backoffSec * 1000;

  // Throttle the log so we don't spam the same message
  const now = Date.now();
  if (now - lastLogMs > 5000) {
    lastLogMs = now;
    console.warn(
      `\n[worker] ⚠️  Upstash Redis günlük limit doldu (Upstash free tier). ` +
        `Tüm worker'lar ${backoffSec}sn pause edildi. ` +
        `Çözüm: Upstash plan'ı yükselt (pay-as-you-go) veya UTC 00:00'ı bekle. ` +
        `(${name} worker)`
    );
  }

  // Pause every worker so they stop polling Redis until backoff expires
  for (const w of workers) {
    w.pause(true).catch(() => null);
  }

  // Schedule auto-resume
  setTimeout(() => {
    if (Date.now() >= rateLimitBackoffUntil) {
      console.log(`[worker] 🔄 Rate-limit backoff bitti. Worker'lar resume oluyor…`);
      for (const w of workers) {
        try {
          w.resume();
        } catch {
          // Already resumed or worker closed
        }
      }
      // If a subsequent error fires, consecutive counter will grow again
    }
  }, backoffSec * 1000 + 500);
}

// Workers register themselves here so the rate-limit guard can pause them all.
const allWorkers: Worker[] = [];

function attachWorkerListeners(worker: Worker, name: string) {
  allWorkers.push(worker);

  worker.on("completed", (job) => {
    console.log(`[worker] ${name} job ${job.id} completed`);
    // Reset consecutive counter on any success — the system is healthy again
    if (consecutiveRateLimits > 0) {
      console.log("[worker] ✓ Redis healthy — rate-limit counter reset");
      consecutiveRateLimits = 0;
    }
  });

  worker.on("failed", (job, err) => {
    if (isUpstashRateLimitError(err)) {
      handleRateLimitHit(allWorkers, name);
      return;
    }
    console.error(
      `[worker] ${name} job ${job?.id} failed (attempt ${job?.attemptsMade}):`,
      err.message
    );
  });

  worker.on("error", (err) => {
    if (isUpstashRateLimitError(err)) {
      handleRateLimitHit(allWorkers, name);
      return;
    }
    console.error(`[worker] ${name} worker error:`, err);
  });

  worker.on("stalled", (jobId) => {
    console.warn(`[worker] ${name} job ${jobId} stalled — will be retried`);
  });
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  jobId: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Job ${jobId} timed out after ${ms / 60000} minutes`)),
      ms
    );
    promise
      .then((result) => { clearTimeout(timer); resolve(result); })
      .catch((err) => { clearTimeout(timer); reject(err); });
  });
}
