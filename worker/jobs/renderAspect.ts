/**
 * renderAspect worker — produces a secondary aspect ratio (1:1 or 16:9) from
 * an existing 9:16 clip using ffmpeg.
 *
 * Strategy:
 *   - 1:1: center-crop horizontally to a square; pad vertically with black.
 *   - 16:9: scale to fit 1920x1080 with letterbox top/bottom (Instagram-style)
 *
 * Output is uploaded to R2 under `clips/${clipId}/aspect-${aspect}.mp4`
 * and the URL is logged into UsageLog so the UI can render a "Open 1:1" link.
 *
 * The job is read off `render-aspect:queue` Redis stream rather than BullMQ
 * because this is an opt-in feature and the user's existing BullMQ setup is
 * already loaded with 8 worker types. Stream-based dispatch keeps the wiring
 * simpler — a single poller reads it.
 */

import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { log } from "@/lib/logger";
import {
  downloadFromR2,
  uploadToR2,
} from "../utils/storage";

const STREAM_KEY = "render-aspect:queue";
const CONSUMER_GROUP = "render-aspect-workers";
const CONSUMER_NAME = `worker-${process.pid}`;

type AspectId = "1:1" | "16:9";

interface QueuedJob {
  clipId: string;
  aspect: AspectId;
  userId: string;
  sourceKey: string;
  enqueuedAt: string;
}

function targetDims(aspect: AspectId): { w: number; h: number } {
  if (aspect === "1:1") return { w: 1080, h: 1080 };
  return { w: 1920, h: 1080 };
}

/** Build the ffmpeg filter chain for the requested aspect. */
function filterFor(aspect: AspectId): string {
  if (aspect === "1:1") {
    // Crop a centered square out of 9:16 → 1:1 (1080x1080)
    return "crop=in_h:in_h,scale=1080:1080,setsar=1:1";
  }
  // 16:9 from 9:16: scale to fit height 1080, pad black sides
  return "scale=-2:1080,pad=1920:1080:(ow-iw)/2:0:color=black,setsar=1:1";
}

async function ffmpeg(
  input: string,
  output: string,
  filter: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const args = [
      "-y",
      "-i",
      input,
      "-vf",
      filter,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      output,
    ];
    const proc = spawn("ffmpeg", args, { stdio: "pipe" });
    let stderr = "";
    proc.stderr?.on("data", (b) => (stderr += b.toString()));
    proc.on("error", reject);
    proc.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
  });
}

async function processOne(job: QueuedJob): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "cf-aspect-"));
  const inputPath = path.join(dir, "input.mp4");
  const outputPath = path.join(dir, `${job.aspect.replace(":", "x")}.mp4`);

  try {
    await downloadFromR2(job.sourceKey, inputPath);
    await ffmpeg(inputPath, outputPath, filterFor(job.aspect));

    const destKey = `clips/${job.clipId}/aspect-${job.aspect.replace(":", "x")}.mp4`;
    await uploadToR2(outputPath, destKey, "video/mp4");

    await prisma.usageLog.create({
      data: {
        userId: job.userId,
        action: "render_aspect_completed",
        creditsUsed: 0,
        metadata: {
          clipId: job.clipId,
          aspect: job.aspect,
          dims: targetDims(job.aspect),
          fileKey: destKey,
        } as object,
      },
    });

    log.info("render-aspect.completed", {
      clipId: job.clipId,
      aspect: job.aspect,
      fileKey: destKey,
    });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => null);
  }
}

/** Ensure the consumer group exists; harmless if it does. */
async function ensureGroup(): Promise<void> {
  try {
    await redis.xgroup("CREATE", STREAM_KEY, CONSUMER_GROUP, "0", "MKSTREAM");
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("BUSYGROUP")) throw err;
  }
}

/**
 * Run loop. Caller (worker/index.ts) starts this as a long-running task.
 * Pulls 1 message at a time, processes, ACKs.
 */
export async function runRenderAspectLoop(): Promise<void> {
  await ensureGroup();
  log.info("render-aspect.loop_started", { consumer: CONSUMER_NAME });

  while (true) {
    let messages: Array<[string, Array<[string, string[]]>]> | null = null;
    try {
      // Block up to 5s waiting for a message
      // Cast to a generic call signature — ioredis's overload set for
      // XREADGROUP doesn't expose the literal arg shape, so a wider call
      // signature keeps the runtime correct while satisfying TS.
      const xrg = (redis as unknown as {
        xreadgroup: (...args: (string | number)[]) => Promise<
          Array<[string, Array<[string, string[]]>]> | null
        >;
      }).xreadgroup;
      messages = await xrg.call(
        redis,
        "GROUP",
        CONSUMER_GROUP,
        CONSUMER_NAME,
        "BLOCK",
        5000,
        "COUNT",
        1,
        "STREAMS",
        STREAM_KEY,
        ">"
      );
    } catch (err) {
      log.warn("render-aspect.xreadgroup_failed", {
        error: err instanceof Error ? err.message : String(err),
      });
      await new Promise((r) => setTimeout(r, 5000));
      continue;
    }

    if (!messages || messages.length === 0) continue;

    for (const [, entries] of messages) {
      for (const [id, fields] of entries) {
        const obj: Record<string, string> = {};
        for (let i = 0; i < fields.length; i += 2) {
          obj[fields[i]] = fields[i + 1];
        }
        const job: QueuedJob = {
          clipId: obj.clipId,
          aspect: (obj.aspect as AspectId) ?? "1:1",
          userId: obj.userId,
          sourceKey: obj.sourceKey,
          enqueuedAt: obj.enqueuedAt,
        };

        try {
          await processOne(job);
        } catch (err) {
          log.error("render-aspect.job_failed", err, { clipId: job.clipId });
        } finally {
          await redis.xack(STREAM_KEY, CONSUMER_GROUP, id).catch(() => null);
        }
      }
    }
  }
}
