import "dotenv/config"; // Must be first — loads .env before any other import

// Augment PATH so child processes (ffmpeg, ffprobe, yt-dlp) installed via
// Homebrew can be resolved even when the worker is launched from an
// environment that stripped /opt/homebrew/bin (e.g. conda base, Docker, CI).
// Without this we hit `spawn ffprobe ENOENT` even though the binary exists.
const HOMEBREW_PATHS = ["/opt/homebrew/bin", "/usr/local/bin"];
const currentPath = process.env.PATH ?? "";
const pathSegments = currentPath.split(":");
for (const p of HOMEBREW_PATHS) {
  if (!pathSegments.includes(p)) pathSegments.unshift(p);
}
process.env.PATH = pathSegments.join(":");

import { redis } from "@/lib/redis";
import {
  createProcessVideoWorker,
  createDownloadYoutubeWorker,
  createTranscribeWorker,
  createSelectSegmentsWorker,
  createGenerateClipsWorker,
  createGenerateContentWorker,
  createBurnSubtitlesWorker,
  createRemoveWatermarksWorker,
  createRecutClipWorker,
} from "./queues";

// ---------------------------------------------------------------------------
// Startup
// ---------------------------------------------------------------------------

async function main() {
  console.log("[worker] Starting ClipForge worker…");

  // Verify Redis connectivity before registering workers
  try {
    await redis.ping();
    console.log("[worker] Redis connected ✓");
  } catch (err) {
    console.error("[worker] Redis connection failed:", err);
    process.exit(1);
  }

  const workers = [
    // Monolithic pipelines (upload + YouTube → full pipeline inline)
    createProcessVideoWorker(),
    createDownloadYoutubeWorker(),
    // Standalone stage workers (used by regenerate endpoint and future orchestration)
    createTranscribeWorker(),
    createSelectSegmentsWorker(),
    createGenerateClipsWorker(),
    createGenerateContentWorker(),
    // Post-processing workers
    createBurnSubtitlesWorker(),
    createRemoveWatermarksWorker(),
    createRecutClipWorker(),
  ];

  console.log(`[worker] ${workers.length} queue workers registered`);
  const drainDelay = process.env.WORKER_DRAIN_DELAY ?? "30";
  console.log(
    `[worker] Redis-friendly polling: drainDelay=${drainDelay}s (Upstash command savings)`
  );
  console.log("[worker] Listening for jobs… (Press Ctrl+C to stop)\n");

  // ---------------------------------------------------------------------------
  // Graceful shutdown
  // ---------------------------------------------------------------------------

  let shuttingDown = false;

  async function shutdown(signal: string) {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log(`\n[worker] Received ${signal}. Shutting down gracefully…`);

    await Promise.allSettled(
      workers.map(async (w) => {
        await w.close();
        console.log(`[worker] Worker "${w.name}" closed`);
      })
    );

    await redis.quit().catch(() => null);
    console.log("[worker] Redis disconnected. Bye.");
    process.exit(0);
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  // Keep the process alive
  process.on("uncaughtException", (err) => {
    console.error("[worker] Uncaught exception:", err);
    // Don't exit — let BullMQ mark the job as failed and retry
  });

  process.on("unhandledRejection", (reason) => {
    console.error("[worker] Unhandled rejection:", reason);
  });
}

main();
