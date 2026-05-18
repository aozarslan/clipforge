import type { Job } from "bullmq";
import { burnSubtitlesQueue, type ProcessVideoJobData, type DownloadYoutubeJobData } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { uploadToR2, downloadFromR2, createTempDir } from "../utils/storage";
import {
  downloadYoutube,
  extractAudio,
  cutClip,
  extractThumbnail,
  probeDuration,
} from "../utils/ffmpeg";
import {
  transcribeAudio,
  selectViralSegments,
  generateClipContent,
  type TranscriptSegment,
} from "../utils/ai";
import { applyWatermark } from "../utils/watermark";
import { detectActionKeypoints, computeCropCentreForClip, type ActionKeypoint } from "../utils/smartCrop";
import path from "node:path";

// ---------------------------------------------------------------------------
// Progress helper
// ---------------------------------------------------------------------------

/**
 * Returns true if the error is Prisma's "record not found" — typically means
 * the user deleted the project mid-pipeline. In that case we want to stop
 * retrying silently instead of cascading into more update failures.
 */
function isRecordNotFound(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    "code" in err && (err as { code: string }).code === "P2025"
  ) || err.message.includes("No record was found");
}

async function setProgress(
  projectId: string,
  progress: number,
  status?: string
) {
  try {
    await prisma.project.update({
      where: { id: projectId },
      data: {
        progress: Math.min(100, Math.round(progress)),
        ...(status && { status: status as never }),
      },
    });
  } catch (err) {
    if (isRecordNotFound(err)) {
      // Project was deleted while pipeline was running — caller should abort.
      throw new ProjectDeletedError(projectId);
    }
    throw err;
  }
}

class ProjectDeletedError extends Error {
  constructor(projectId: string) {
    super(`Project ${projectId} was deleted — aborting pipeline`);
    this.name = "ProjectDeletedError";
  }
}

async function failProject(projectId: string, error: unknown) {
  // Don't try to write a failure status for an already-deleted project.
  if (error instanceof ProjectDeletedError || isRecordNotFound(error)) {
    console.warn(`[pipeline] Project ${projectId} no longer exists — skipping failure update`);
    return;
  }
  const message =
    error instanceof Error ? error.message : "Unknown error occurred";
  console.error(`[pipeline] Project ${projectId} failed:`, message);
  try {
    await prisma.project.update({
      where: { id: projectId },
      data: {
        status: "FAILED",
        errorMessage: message.slice(0, 500),
      },
    });
  } catch (innerErr) {
    if (isRecordNotFound(innerErr)) {
      console.warn(`[pipeline] Project ${projectId} disappeared during fail update`);
      return;
    }
    throw innerErr;
  }
}

// ---------------------------------------------------------------------------
// Process-video pipeline (file upload path)
// ---------------------------------------------------------------------------

export async function runProcessVideoPipeline(
  job: Job<ProcessVideoJobData>
): Promise<void> {
  const { projectId, userId, fileKey } = job.data;
  const tmp = createTempDir(job.id ?? projectId);

  try {
    await tmp.init();

    // ── Step 1: Validate & download from R2 (0 → 15%) ──────────────────────
    await setProgress(projectId, 5, "TRANSCRIBING");
    const ext = path.extname(fileKey) || ".mp4";
    const videoPath = tmp.path(`source${ext}`);

    await downloadFromR2(fileKey, videoPath);
    await setProgress(projectId, 15);

    await runSharedPipeline(job, projectId, userId, videoPath, tmp, 15);
  } catch (err) {
    await failProject(projectId, err);
    // If the project was deleted mid-pipeline, mark the job complete and skip retries.
    if (err instanceof ProjectDeletedError || isRecordNotFound(err)) return;
    throw err; // Let BullMQ handle retry
  } finally {
    await tmp.dispose();
  }
}

// ---------------------------------------------------------------------------
// Download-youtube pipeline
// ---------------------------------------------------------------------------

export async function runDownloadYoutubePipeline(
  job: Job<DownloadYoutubeJobData>
): Promise<void> {
  const { projectId, userId, url } = job.data;
  const tmp = createTempDir(job.id ?? projectId);

  try {
    await tmp.init();

    // ── Step 1: Download from YouTube (0 → 20%) ─────────────────────────────
    await setProgress(projectId, 5, "TRANSCRIBING");
    const videoPath = tmp.path("source.mp4");

    await downloadYoutube(url, videoPath);
    await setProgress(projectId, 20);

    await runSharedPipeline(job, projectId, userId, videoPath, tmp, 20);
  } catch (err) {
    await failProject(projectId, err);
    if (err instanceof ProjectDeletedError || isRecordNotFound(err)) return;
    throw err;
  } finally {
    await tmp.dispose();
  }
}

// ---------------------------------------------------------------------------
// Shared pipeline stages (runs after source video is ready locally)
// ---------------------------------------------------------------------------

async function runSharedPipeline(
  job: Job,
  projectId: string,
  userId: string,
  videoPath: string,
  tmp: ReturnType<typeof createTempDir>,
  startProgress: number
): Promise<void> {
  const scale = (local: number) =>
    startProgress + (local / 100) * (100 - startProgress);

  // Fetch user plan once — used for clip count limit and watermark decision
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { plan: true },
  });
  const needsWatermark = user.plan === "FREE";

  // ── Step 2: Probe duration ──────────────────────────────────────────────
  const durationSec = await probeDuration(videoPath);
  await prisma.project.update({
    where: { id: projectId },
    data: { duration: Math.round(durationSec) },
  });

  // ── Step 2b: Smart Reframe — detect action keypoints (face/pose) ───────
  // Runs in parallel with audio extraction below to save wall time.
  // Falls back to empty (centre crop) if Python detector unavailable.
  const detectionPromise: Promise<ActionKeypoint[]> = detectActionKeypoints(videoPath)
    .then((res) => res.keypoints)
    .catch(() => []);

  // ── Step 3: Extract audio (→ 30%) ───────────────────────────────────────
  const audioPath = tmp.path("audio.wav");
  await extractAudio(videoPath, audioPath);
  await setProgress(projectId, scale(20));

  // ── Step 4: Transcribe (→ 50%) ──────────────────────────────────────────
  await job.updateProgress(scale(25));
  const { segments, text, language } = await transcribeAudio(audioPath);

  await prisma.project.update({
    where: { id: projectId },
    data: {
      transcript: { segments, fullText: text } as object,
      language,
      status: "ANALYZING",
    },
  });
  await setProgress(projectId, scale(35));

  // ── Step 5: Select viral segments (→ 60%) ────────────────────────────────
  const maxClips = 5;
  const viralSegments = await selectViralSegments(segments, durationSec, maxClips);

  if (viralSegments.length === 0) {
    throw new Error("No viral segments found in the video. Try a longer video.");
  }

  await setProgress(projectId, scale(50), "CLIPPING");

  // ── Step 5b: Resolve action keypoints (started in parallel earlier) ─────
  // Used per-clip below to position the 9:16 crop on the action centre.
  const actionKeypoints = await detectionPromise;

  // ── Step 6: Create Clip DB records ───────────────────────────────────────
  const clips = await Promise.all(
    viralSegments.map((seg) =>
      prisma.clip.create({
        data: {
          projectId,
          startTime: seg.start,
          endTime: seg.end,
          duration: seg.end - seg.start,
          viralScore: seg.viralScore,
          status: "PROCESSING",
        },
      })
    )
  );

  // ── Step 7: Generate clips + thumbnails in parallel (→ 80%) ─────────────
  await Promise.all(
    clips.map(async (clip, i) => {
      const seg = viralSegments[i];
      const clipPath = tmp.path(`clip_${clip.id}.mp4`);
      const thumbPath = tmp.path(`thumb_${clip.id}.jpg`);

      // Compute action-aware horizontal crop centre for THIS clip's time range.
      // Falls back to 0.5 (centre) if no keypoints overlap (e.g. detector
      // unavailable, all-black frames, or non-detectable content).
      const cropCentreX = computeCropCentreForClip(actionKeypoints, seg.start, seg.end);

      // Cut clean clip + thumbnail simultaneously with the SAME crop centre
      // so the thumbnail matches the clip framing.
      await Promise.all([
        cutClip(videoPath, clipPath, seg.start, seg.end, cropCentreX),
        extractThumbnail(videoPath, thumbPath, seg.start + 1, cropCentreX),
      ]);

      const clipKey = `clips/${userId}/${projectId}/${clip.id}.mp4`;
      const thumbKey = `clips/${userId}/${projectId}/${clip.id}_thumb.jpg`;

      // For FREE plan: also burn watermark into a second file.
      // Non-fatal: if watermark fails (e.g. FFmpeg missing libfreetype/drawtext),
      // we still ship the clean clip and just skip the watermarked variant.
      let watermarkedKey: string | null = null;
      if (needsWatermark) {
        try {
          const wmPath = tmp.path(`clip_${clip.id}_wm.mp4`);
          await applyWatermark(clipPath, wmPath);
          watermarkedKey = `clips/${userId}/${projectId}/${clip.id}_wm.mp4`;
          await uploadToR2(wmPath, watermarkedKey, "video/mp4");
        } catch (err) {
          console.warn(
            `[pipeline] Watermark failed for clip ${clip.id}, continuing without:`,
            err instanceof Error ? err.message.split("\n")[0] : err
          );
        }
      }

      // Upload clean clip + thumbnail
      await Promise.all([
        uploadToR2(clipPath, clipKey, "video/mp4"),
        uploadToR2(thumbPath, thumbKey, "image/jpeg"),
      ]);

      await prisma.clip.update({
        where: { id: clip.id },
        data: {
          fileKey: clipKey,
          thumbnailKey: thumbKey,
          status: "READY",
          tiktokReady: true,
          reelsReady: true,
          shortsReady: true,
          // Watermarked key stored in hook JSON for FREE users
          ...(watermarkedKey && {
            hook: { watermarkedFileKey: watermarkedKey } as object,
          }),
        },
      });
    })
  );

  await setProgress(projectId, scale(75), "GENERATING");

  // ── Step 8: Generate AI content in parallel (→ 95%) ─────────────────────
  const projectMeta = await prisma.project.findUnique({
    where: { id: projectId },
    select: { title: true, outputLanguage: true },
  });
  const videoTitle = projectMeta?.title ?? "video";
  // Coerce DB string to typed union — defaults to "tr"
  const outputLang: "tr" | "en" | "auto" =
    projectMeta?.outputLanguage === "en" ? "en" :
    projectMeta?.outputLanguage === "auto" ? "auto" :
    "tr";

  await Promise.all(
    clips.map(async (clip, i) => {
      const seg = viralSegments[i];

      // Get transcript text for this segment
      const clipText = segments
        .filter((s: TranscriptSegment) => s.start >= seg.start && s.end <= seg.end)
        .map((s: TranscriptSegment) => s.text)
        .join(" ");

      const content = await generateClipContent(clipText, videoTitle, outputLang);

      await prisma.clip.update({
        where: { id: clip.id },
        data: {
          title: content.caption.slice(0, 100),
          caption: { text: content.caption } as object,
          hook: { text: content.hook } as object,
          hashtags: content.hashtags,
        },
      });
    })
  );

  // ── Step 9: Increment credits & mark COMPLETED (→ 100%) ─────────────────
  await Promise.all([
    prisma.user.update({
      where: { id: userId },
      data: { creditsUsed: { increment: 1 } },
    }),
    prisma.usageLog.create({
      data: {
        userId,
        action: "process_video",
        creditsUsed: 1,
        metadata: { projectId, clipCount: clips.length } as object,
      },
    }),
    prisma.project.update({
      where: { id: projectId },
      data: { status: "COMPLETED", progress: 100 },
    }),
  ]);

  // ── Step 10: Auto-enqueue subtitle burn-in (non-blocking) ───────────────
  // Reads project.subtitleStyle. "none" skips; otherwise enqueues a burn job
  // per clip. The clip stays usable in clean form while subtitles bake.
  const subtitlePref =
    (projectMeta as { subtitleStyle?: string } | null)?.subtitleStyle ?? "tiktok";

  if (subtitlePref !== "none") {
    const validStyle: "tiktok" | "bold" | "minimal" =
      subtitlePref === "bold" ? "bold" :
      subtitlePref === "minimal" ? "minimal" :
      "tiktok";

    for (const clip of clips) {
      await burnSubtitlesQueue.add(
        `subtitle-${clip.id}`,
        {
          clipId: clip.id,
          projectId,
          userId,
          hookText: "", // pipeline.ts inline flow stores hook as { text }, fetched lazily by worker
          subtitleStyle: validStyle,
        },
        {
          attempts: 2,
          backoff: { type: "exponential", delay: 5000 },
          removeOnComplete: true,
          removeOnFail: 100,
        }
      );
    }
    console.log(
      `[pipeline] Project ${projectId} → COMPLETED. ${clips.length} subtitle burn jobs enqueued (style: ${validStyle}).`
    );
  } else {
    console.log(`[pipeline] Project ${projectId} → COMPLETED. Subtitles skipped (user opted out).`);
  }
}
