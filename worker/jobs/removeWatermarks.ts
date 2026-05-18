import type { Job } from "bullmq";
import type { RemoveWatermarksJobData } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/r2";

/**
 * Runs after a FREE → paid plan upgrade.
 *
 * Strategy:
 *   - Clean clips have always been stored at `clip.fileKey` (unchanged).
 *   - FREE users also got a watermarked copy at `hook.watermarkedFileKey`.
 *   - This job deletes the watermarked R2 objects and removes the
 *     watermarkedFileKey entry from the hook JSON.
 *   - After this runs, download endpoints will automatically serve the
 *     clean `fileKey` because the user's plan is no longer FREE.
 *
 * No re-encoding required.
 */
export async function runRemoveWatermarksJob(
  job: Job<RemoveWatermarksJobData>
): Promise<void> {
  const { userId } = job.data;

  console.log(`[removeWatermarks] Starting cleanup for user ${userId}`);

  // Fetch all clips belonging to this user that have a watermarked copy
  const clips = await prisma.clip.findMany({
    where: {
      project: { userId },
      // hook->>'watermarkedFileKey' is not null — filter in-process
    },
    select: {
      id: true,
      hook: true,
    },
  });

  // Filter in-process to clips that actually have a watermarked key
  const clipsWithWatermark = clips.filter((c) => {
    const hook = c.hook as Record<string, unknown> | null;
    return typeof hook?.watermarkedFileKey === "string";
  });

  console.log(
    `[removeWatermarks] Found ${clipsWithWatermark.length} clips with watermarks (out of ${clips.length} total)`
  );

  if (clipsWithWatermark.length === 0) {
    console.log(`[removeWatermarks] Nothing to do for user ${userId}`);
    return;
  }

  let deleted = 0;
  let failed = 0;

  for (let i = 0; i < clipsWithWatermark.length; i++) {
    const clip = clipsWithWatermark[i];
    const hook = clip.hook as Record<string, unknown>;
    const watermarkedKey = hook.watermarkedFileKey as string;

    try {
      // 1. Delete watermarked file from R2
      await deleteObject(watermarkedKey);

      // 2. Remove watermarkedFileKey from hook JSON (keep other hook data)
      const { watermarkedFileKey: _removed, ...restHook } = hook;
      void _removed; // suppress unused var

      await prisma.clip.update({
        where: { id: clip.id },
        data: { hook: restHook as object },
      });

      deleted++;
    } catch (err) {
      failed++;
      console.error(
        `[removeWatermarks] Failed to clean clip ${clip.id}:`,
        err instanceof Error ? err.message : err
      );
      // Continue — don't fail the whole job for one clip
    }

    // Report progress
    await job.updateProgress(Math.round(((i + 1) / clipsWithWatermark.length) * 100));
  }

  console.log(
    `[removeWatermarks] User ${userId}: ${deleted} watermarks removed, ${failed} failed`
  );

  if (failed > 0 && deleted === 0) {
    throw new Error(`All ${failed} watermark removals failed — check R2 permissions`);
  }
}
