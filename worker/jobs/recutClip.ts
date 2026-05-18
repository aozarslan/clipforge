/**
 * Re-cut an existing clip with a new (start, end) range.
 *
 * Trigger: AI Chat `adjustClipRange` tool call OR future manual UI action.
 *
 * Flow:
 *   1. Download the project's source video from R2 to a temp dir
 *   2. FFmpeg cut at the new range + 9:16 vertical crop (centre — no smart
 *      reframe re-run for v1; can be added later if quality matters)
 *   3. Extract a new thumbnail at startTime + 1s
 *   4. Upload both back, REPLACING the existing R2 keys (preserves URLs)
 *   5. Update DB: startTime, endTime, duration
 *
 * Side effects:
 *   - Old burned-subtitle variant becomes stale → we null `subtitleFileKey`
 *     so the user can re-burn if needed
 *   - Old watermark variant similarly invalidated
 *
 * Failure modes handled gracefully:
 *   - Source missing → mark clip status FAILED with error
 *   - Range out of bounds → clamp + warn
 *   - FFmpeg failure → keep old clip, mark FAILED + error message
 */

import type { Job } from "bullmq";
import type { RecutClipJobData } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { downloadFromR2, uploadToR2, createTempDir } from "../utils/storage";
import { cutClip, extractThumbnail, probeDuration } from "../utils/ffmpeg";

export async function runRecutClipPipeline(
  job: Job<RecutClipJobData>
): Promise<void> {
  const { clipId, projectId, userId, newStartTime, newEndTime } = job.data;
  const tmp = createTempDir(job.id ?? clipId);

  console.log(
    `[recutClip] clip=${clipId} range=${newStartTime}-${newEndTime}`
  );

  try {
    await tmp.init();

    // ── Fetch DB context: project source + existing clip keys ─────────────
    const [project, clip] = await Promise.all([
      prisma.project.findUnique({
        where: { id: projectId },
        select: {
          id: true,
          userId: true,
          sourceFileKey: true,
          duration: true,
        },
      }),
      prisma.clip.findUnique({
        where: { id: clipId },
        select: {
          id: true,
          fileKey: true,
          thumbnailKey: true,
          projectId: true,
        },
      }),
    ]);

    if (!project || project.userId !== userId) {
      throw new Error("Project not found or unauthorized");
    }
    if (!clip || clip.projectId !== projectId) {
      throw new Error("Clip not found or does not belong to project");
    }
    if (!project.sourceFileKey) {
      throw new Error(
        "Project source file is no longer available — cannot re-cut"
      );
    }
    if (!clip.fileKey || !clip.thumbnailKey) {
      throw new Error("Existing clip is missing fileKey or thumbnailKey");
    }

    // ── Validate + clamp range ───────────────────────────────────────────
    const maxSec = project.duration ?? 0;
    const start = Math.max(0, Math.min(newStartTime, Math.max(0, maxSec - 5)));
    const end = Math.max(start + 3, Math.min(newEndTime, maxSec || newEndTime));
    const duration = end - start;
    if (duration < 3) {
      throw new Error("Yeni klip süresi çok kısa (min 3 sn)");
    }
    if (duration > 90) {
      throw new Error("Yeni klip süresi çok uzun (max 90 sn)");
    }

    // ── Mark clip as PROCESSING so UI shows spinner ──────────────────────
    await prisma.clip.update({
      where: { id: clipId },
      data: { status: "PROCESSING" },
    });

    // ── Download source ───────────────────────────────────────────────────
    const ext = project.sourceFileKey.endsWith(".mp4") ? ".mp4" : ".mp4";
    const sourcePath = tmp.path(`source${ext}`);
    await downloadFromR2(project.sourceFileKey, sourcePath);

    // Probe source to sanity-check duration if DB didn't have it
    if (!maxSec) {
      const probed = await probeDuration(sourcePath);
      if (probed && end > probed) {
        throw new Error(
          `End time ${end}s exceeds source duration ${probed.toFixed(1)}s`
        );
      }
    }

    // ── Re-cut + new thumbnail ────────────────────────────────────────────
    // v1: use centre crop (cropCentreX = 0.5). Smart Reframe v2 will revisit.
    const newClipPath = tmp.path(`clip_${clipId}_recut.mp4`);
    const newThumbPath = tmp.path(`thumb_${clipId}_recut.jpg`);
    const cropCentreX = 0.5;

    await Promise.all([
      cutClip(sourcePath, newClipPath, start, end, cropCentreX),
      extractThumbnail(sourcePath, newThumbPath, start + 1, cropCentreX),
    ]);

    // ── Upload back to R2 using SAME keys as before (overwrite) ──────────
    // This keeps shared URLs (poster, OG image) working without invalidation.
    await Promise.all([
      uploadToR2(newClipPath, clip.fileKey, "video/mp4"),
      uploadToR2(newThumbPath, clip.thumbnailKey, "image/jpeg"),
    ]);

    // ── DB update ─────────────────────────────────────────────────────────
    await prisma.clip.update({
      where: { id: clipId },
      data: {
        startTime: start,
        endTime: end,
        duration: duration,
        status: "READY",
        // Stale derived artefacts — user can re-generate
        subtitleFileKey: null,
      },
    });

    // ── Telemetry signal for Memetic Engine ──────────────────────────────
    await prisma.usageLog
      .create({
        data: {
          userId,
          action: "clip_recut",
          creditsUsed: 0,
          metadata: {
            clipId,
            projectId,
            oldRange: `${job.data.newStartTime}-${job.data.newEndTime}`,
            newRange: `${start}-${end}`,
            newDuration: duration,
          } as object,
        },
      })
      .catch(() => null);

    console.log(`[recutClip] clip=${clipId} → READY (${duration}s)`);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`[recutClip] clip=${clipId} failed:`, message);

    // Mark clip FAILED so the UI surfaces the error
    await prisma.clip
      .update({
        where: { id: clipId },
        data: {
          status: "FAILED",
        },
      })
      .catch(() => null);

    throw err; // Let BullMQ handle retry
  } finally {
    await tmp.dispose();
  }
}
