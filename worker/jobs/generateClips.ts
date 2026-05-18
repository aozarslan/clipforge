import type { Job } from "bullmq";
import type { GenerateClipsJobData } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { downloadFromR2, uploadToR2, createTempDir } from "../utils/storage";
import { applyWatermark } from "../utils/watermark";
import path from "node:path";
import { spawn } from "node:child_process";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Max simultaneous FFmpeg processes — protects CPU / RAM. */
const MAX_CONCURRENCY = 3;

const OUTPUT_WIDTH = 1080;
const OUTPUT_HEIGHT = 1920;

/** Seconds to pull in before the segment start (hook buffer). */
const START_BUFFER_SEC = 1;

// ---------------------------------------------------------------------------
// Semaphore — simple concurrency limiter
// ---------------------------------------------------------------------------

function createSemaphore(limit: number) {
  let active = 0;
  const waiting: Array<() => void> = [];

  return async function run<T>(fn: () => Promise<T>): Promise<T> {
    await new Promise<void>((resolve) => {
      if (active < limit) {
        active++;
        resolve();
      } else {
        waiting.push(() => {
          active++;
          resolve();
        });
      }
    });

    try {
      return await fn();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

// ---------------------------------------------------------------------------
// FFprobe: detect video dimensions
// ---------------------------------------------------------------------------

interface VideoDimensions {
  width: number;
  height: number;
  isLandscape: boolean;
}

async function getVideoDimensions(inputPath: string): Promise<VideoDimensions> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=width,height",
      "-of", "json",
      inputPath,
    ]);

    const chunks: Buffer[] = [];
    proc.stdout?.on("data", (d: Buffer) => chunks.push(d));
    proc.on("close", (code) => {
      if (code !== 0) {
        reject(new Error("ffprobe failed to detect video dimensions"));
        return;
      }
      try {
        const json = JSON.parse(Buffer.concat(chunks).toString());
        const stream = json.streams?.[0];
        if (!stream) throw new Error("No video stream found");
        const width: number = stream.width;
        const height: number = stream.height;
        resolve({ width, height, isLandscape: width > height });
      } catch (err) {
        reject(err);
      }
    });
    proc.on("error", reject);
  });
}

// ---------------------------------------------------------------------------
// FFmpeg: build -vf filter string
// ---------------------------------------------------------------------------

/**
 * Builds the video filter chain for the output clip.
 *
 * Landscape source  → blur background + centered foreground overlay
 * Portrait / square → simple crop to 9:16 + scale to 1080×1920
 */
function buildVideoFilter(dims: VideoDimensions): string {
  if (dims.isLandscape) {
    // Landscape source (sports broadcast, talking-head, etc.) — we crop the
    // CENTRAL 9:16 strip so subjects (players, speakers) fill the frame.
    //
    // Previously we shrank the landscape into a tiny ~33%-tall band with a
    // blurred backdrop, which left players unreadable on phones. Modern
    // viral-clip products (Opus, Vizard) all favour a tight center-crop for
    // landscape sources. We assume the action is roughly centred in frame —
    // a smart action-tracking crop is future work (P1).
    return `crop=ih*9/16:ih,scale=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}`;
  }

  // Portrait/square: already close to 9:16, crop to ratio then scale
  return `crop=ih*9/16:ih,scale=${OUTPUT_WIDTH}:${OUTPUT_HEIGHT}`;
}

// ---------------------------------------------------------------------------
// FFmpeg: cut clip
// ---------------------------------------------------------------------------

async function runCutClip(
  inputPath: string,
  outputPath: string,
  startSec: number,
  durationSec: number,
  vfFilter: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-ss", String(Math.max(0, startSec)),
      "-i", inputPath,
      "-t", String(durationSec),
      // Video
      "-vf", vfFilter,
      "-c:v", "libx264",
      "-crf", "23",
      "-preset", "fast",
      "-movflags", "+faststart",
      // Audio
      "-c:a", "aac",
      "-b:a", "128k",
      "-ac", "2",
      outputPath,
    ];

    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (d: Buffer) => stderr.push(d));

    proc.on("close", (code) => {
      if (code === 0) resolve();
      else
        reject(
          new Error(
            `FFmpeg cut failed (code ${code}):\n${Buffer.concat(stderr)
              .toString()
              .slice(-1500)}`
          )
        );
    });
    proc.on("error", reject);
  });
}

// ---------------------------------------------------------------------------
// FFmpeg: extract best thumbnail (closest I-frame after start+2 s)
// ---------------------------------------------------------------------------

async function runExtractThumbnail(
  inputPath: string,
  outputPath: string,
  startSec: number,
  durationSec: number,
  vfFilter: string
): Promise<void> {
  // Seek 2 s into the clip to skip potential fade-in / title card
  const seekOffset = Math.min(2, durationSec * 0.1);

  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-ss", String(Math.max(0, startSec + seekOffset)),
      "-i", inputPath,
      // Select the next I-frame (highest quality, no motion blur)
      "-vf", `select='eq(pict_type\\,I)',${vfFilter}`,
      "-frames:v", "1",
      "-q:v", "2", // JPEG quality 2 ≈ 85%
      "-vsync", "vfr",
      outputPath,
    ];

    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (d: Buffer) => stderr.push(d));

    proc.on("close", async (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      // Fallback: I-frame selection can fail on some codecs → plain seek
      const fallbackArgs = [
        "-y",
        "-ss", String(Math.max(0, startSec + seekOffset)),
        "-i", inputPath,
        "-vf", vfFilter,
        "-frames:v", "1",
        "-q:v", "2",
        outputPath,
      ];
      const fb = spawn("ffmpeg", fallbackArgs, { stdio: ["ignore", "pipe", "pipe"] });
      const fbStderr: Buffer[] = [];
      fb.stderr?.on("data", (d: Buffer) => fbStderr.push(d));
      fb.on("close", (fbCode) => {
        if (fbCode === 0) resolve();
        else
          reject(
            new Error(
              `Thumbnail extraction failed (code ${fbCode}):\n${Buffer.concat(fbStderr)
                .toString()
                .slice(-800)}`
            )
          );
      });
      fb.on("error", reject);
    });
    proc.on("error", reject);
  });
}

// ---------------------------------------------------------------------------
// Per-clip processor
// ---------------------------------------------------------------------------

interface ClipRow {
  id: string;
  startTime: number;
  endTime: number;
}

async function processClip(
  clip: ClipRow,
  sourceVideoPath: string,
  dims: VideoDimensions,
  userId: string,
  projectId: string,
  needsWatermark: boolean,
  tmp: ReturnType<typeof createTempDir>
): Promise<void> {
  const startWithBuffer = Math.max(0, clip.startTime - START_BUFFER_SEC);
  const duration = clip.endTime - clip.startTime + START_BUFFER_SEC;

  const clipLocalPath = tmp.path(`clip_${clip.id}.mp4`);
  const thumbLocalPath = tmp.path(`thumb_${clip.id}.jpg`);

  const vfFilter = buildVideoFilter(dims);

  // Cut clean clip + thumbnail in parallel
  await Promise.all([
    runCutClip(sourceVideoPath, clipLocalPath, startWithBuffer, duration, vfFilter),
    runExtractThumbnail(
      sourceVideoPath,
      thumbLocalPath,
      clip.startTime,
      clip.endTime - clip.startTime,
      vfFilter
    ),
  ]);

  const clipKey = `clips/${userId}/${projectId}/${clip.id}.mp4`;
  const thumbKey = `clips/${userId}/${projectId}/${clip.id}_thumb.jpg`;

  // FREE plan: generate watermarked version alongside the clean clip.
  // Non-fatal: if watermark fails (e.g. FFmpeg missing libfreetype/drawtext),
  // we still ship the clean clip and just skip the watermarked variant.
  let watermarkedKey: string | null = null;
  if (needsWatermark) {
    try {
      const wmPath = tmp.path(`clip_${clip.id}_wm.mp4`);
      await applyWatermark(clipLocalPath, wmPath);
      watermarkedKey = `clips/${userId}/${projectId}/${clip.id}_wm.mp4`;
      await uploadToR2(wmPath, watermarkedKey, "video/mp4");
    } catch (err) {
      console.warn(
        `[generateClips] Watermark failed for clip ${clip.id}, continuing without:`,
        err instanceof Error ? err.message.split("\n")[0] : err
      );
    }
  }

  // Upload clean clip + thumbnail
  await Promise.all([
    uploadToR2(clipLocalPath, clipKey, "video/mp4"),
    uploadToR2(thumbLocalPath, thumbKey, "image/jpeg"),
  ]);

  // Mark clip ready in DB
  await prisma.clip.update({
    where: { id: clip.id },
    data: {
      fileKey: clipKey,
      thumbnailKey: thumbKey,
      status: "READY",
      tiktokReady: true,
      reelsReady: true,
      shortsReady: true,
      ...(watermarkedKey && {
        hook: { watermarkedFileKey: watermarkedKey } as object,
      }),
    },
  });
}

// ---------------------------------------------------------------------------
// Main job handler
// ---------------------------------------------------------------------------

export async function runGenerateClipsJob(
  job: Job<GenerateClipsJobData>
): Promise<void> {
  const { projectId, userId, fileKey } = job.data;

  const tmp = createTempDir(job.id ?? `clips-${projectId}`);
  await tmp.init();

  try {
    // ── 1. Fetch all PENDING clips for this project ─────────────────────
    const clips = await prisma.clip.findMany({
      where: { projectId, status: { in: ["PENDING", "PROCESSING"] } },
      select: { id: true, startTime: true, endTime: true },
      orderBy: { startTime: "asc" },
    });

    if (clips.length === 0) {
      throw new Error(`No processable clips found for project ${projectId}`);
    }

    await prisma.project.update({
      where: { id: projectId },
      data: { status: "CLIPPING", progress: 52 },
    });

    // ── 2. Download source video once ───────────────────────────────────
    const ext = path.extname(fileKey) || ".mp4";
    const sourceVideoPath = tmp.path(`source${ext}`);
    await downloadFromR2(fileKey, sourceVideoPath);

    const dims = await getVideoDimensions(sourceVideoPath);
    console.log(
      `[generateClips] Project ${projectId}: source is ${dims.width}×${dims.height} ` +
        `(${dims.isLandscape ? "landscape → blur bg" : "portrait"}) — ` +
        `${clips.length} clips to cut`
    );

    await job.updateProgress(55);

    // ── 3. Fetch user plan for watermark decision ────────────────────────
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { plan: true },
    });
    const needsWatermark = user.plan === "FREE";

    // ── 4. Mark all clips PROCESSING ────────────────────────────────────
    await prisma.clip.updateMany({
      where: { id: { in: clips.map((c) => c.id) } },
      data: { status: "PROCESSING" },
    });

    // ── 5. Process clips with bounded concurrency ───────────────────────
    const semaphore = createSemaphore(MAX_CONCURRENCY);
    const results = await Promise.allSettled(
      clips.map((clip) =>
        semaphore(() =>
          processClip(clip, sourceVideoPath, dims, userId, projectId, needsWatermark, tmp)
        )
      )
    );

    // ── 5. Tally results — mark failed clips individually ───────────────
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      if (result.status === "fulfilled") {
        successCount++;
      } else {
        failCount++;
        console.error(
          `[generateClips] Clip ${clips[i].id} failed:`,
          result.reason
        );
        await prisma.clip.update({
          where: { id: clips[i].id },
          data: { status: "FAILED" },
        }).catch(() => null);
      }
    }

    console.log(
      `[generateClips] Project ${projectId}: ${successCount} clips ready, ${failCount} failed`
    );

    if (successCount === 0) {
      throw new Error("All clip generation attempts failed — check FFmpeg logs above.");
    }

    // ── 6. Update project progress ───────────────────────────────────────
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "GENERATING", progress: 70 },
    });

    await job.updateProgress(70);
  } finally {
    await tmp.dispose();
  }
}
