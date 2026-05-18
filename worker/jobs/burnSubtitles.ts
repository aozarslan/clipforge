import type { Job } from "bullmq";
import type { BurnSubtitlesJobData, SubtitleStyle } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { downloadFromR2, uploadToR2, createTempDir } from "../utils/storage";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// ASS subtitle helpers
// ---------------------------------------------------------------------------

/** Converts seconds → ASS time format: H:MM:SS.cs */
function toASSTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.round((sec % 1) * 100);
  return (
    `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`
  );
}

/** Splits long text into lines of ≤ maxWords words. */
function chunkWords(text: string, maxWords = 6): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    lines.push(words.slice(i, i + maxWords).join(" "));
  }
  return lines;
}

interface SubtitleConfig {
  fontName: string;
  fontSize: number;
  bold: boolean;
  primaryColor: string;   // ASS &HAABBGGRR (white)
  outlineColor: string;   // black
  outlineWidth: number;
  shadowDepth: number;
  alignment: number;      // ASS numpad alignment
  marginV: number;        // vertical margin from edge
  hookAlignment: number;
  hookFontSize: number;
}

const STYLES: Record<SubtitleStyle, SubtitleConfig> = {
  tiktok: {
    fontName: "Arial",
    fontSize: 68,
    bold: true,
    primaryColor: "&H00FFFFFF",
    outlineColor: "&H00000000",
    outlineWidth: 5,
    shadowDepth: 0,
    alignment: 2,   // bottom-center
    marginV: 120,
    hookAlignment: 5, // mid-center
    hookFontSize: 76,
  },
  bold: {
    fontName: "Arial",
    fontSize: 80,
    bold: true,
    primaryColor: "&H00FFFFFF",
    outlineColor: "&H00000000",
    outlineWidth: 6,
    shadowDepth: 1,
    alignment: 2,
    marginV: 100,
    hookAlignment: 5,
    hookFontSize: 90,
  },
  minimal: {
    fontName: "Arial",
    fontSize: 52,
    bold: false,
    primaryColor: "&H00FFFFFF",
    outlineColor: "&H00000000",
    outlineWidth: 3,
    shadowDepth: 0,
    alignment: 2,
    marginV: 150,
    hookAlignment: 5,
    hookFontSize: 60,
  },
};

// ---------------------------------------------------------------------------
// ASS file builder
// ---------------------------------------------------------------------------

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

function buildASSFile(
  hookText: string,
  segments: TranscriptSegment[],
  clipStartSec: number,
  clipDurationSec: number,
  style: SubtitleStyle
): string {
  const cfg = STYLES[style];
  const boldFlag = cfg.bold ? "-1" : "0";

  // Script Info block
  const header = `[Script Info]
Title: ClipForge Subtitles
ScriptType: v4.00+
WrapStyle: 0
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

`;

  // Styles block
  const stylesBlock = `[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${cfg.fontName},${cfg.fontSize},${cfg.primaryColor},&H000000FF,${cfg.outlineColor},&H00000000,${boldFlag},0,0,0,100,100,0,0,1,${cfg.outlineWidth},${cfg.shadowDepth},${cfg.alignment},60,60,${cfg.marginV},1
Style: Hook,${cfg.fontName},${cfg.hookFontSize},${cfg.primaryColor},&H000000FF,${cfg.outlineColor},&H00000000,-1,0,0,0,100,100,0,0,1,${cfg.outlineWidth + 1},0,${cfg.hookAlignment},60,60,60,1

`;

  // Events header
  const eventsHeader = `[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const dialogues: string[] = [];

  // Hook: shown for first 3 seconds of the clip
  const hookDuration = Math.min(3.5, clipDurationSec * 0.15);
  if (hookText.trim()) {
    dialogues.push(
      `Dialogue: 0,${toASSTime(0)},${toASSTime(hookDuration)},Hook,,0,0,0,,{\\an${cfg.hookAlignment}\\b1}${hookText.trim()}`
    );
  }

  // Body subtitles from transcript
  for (const seg of segments) {
    // Convert absolute timestamps → clip-relative
    const relStart = Math.max(0, seg.start - clipStartSec);
    const relEnd = Math.min(clipDurationSec, seg.end - clipStartSec);

    if (relEnd <= relStart || relEnd <= 0) continue;
    // Skip overlap with hook
    if (relEnd <= hookDuration + 0.5) continue;

    const adjustedStart = relStart < hookDuration + 0.5 ? hookDuration + 0.5 : relStart;

    // Break long segments into lines
    const lines = chunkWords(seg.text.trim(), 6);
    const lineDuration = (relEnd - adjustedStart) / lines.length;

    lines.forEach((line, i) => {
      const lineStart = adjustedStart + i * lineDuration;
      const lineEnd = lineStart + lineDuration;
      // Escape ASS special characters
      const escaped = line.replace(/\\/g, "\\\\").replace(/\{/g, "\\{");
      dialogues.push(
        `Dialogue: 0,${toASSTime(lineStart)},${toASSTime(lineEnd)},Default,,0,0,0,,${escaped}`
      );
    });
  }

  return header + stylesBlock + eventsHeader + dialogues.join("\n") + "\n";
}

// ---------------------------------------------------------------------------
// FFmpeg burn-in
// ---------------------------------------------------------------------------

function burnSubtitlesFFmpeg(
  inputPath: string,
  assPath: string,
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    // On macOS, use the absolute path — on Linux subtitles filter uses the path directly.
    // Escape colons and backslashes in the path for the subtitles filter.
    const escapedAss = assPath.replace(/\\/g, "/").replace(/:/g, "\\:");

    const args = [
      "-y",
      "-i", inputPath,
      "-vf", `subtitles='${escapedAss}'`,
      "-c:v", "libx264",
      "-crf", "20",
      "-preset", "fast",
      "-movflags", "+faststart",
      "-c:a", "copy",
      outputPath,
    ];

    const proc = spawn("ffmpeg", args, { stdio: ["ignore", "pipe", "pipe"] });
    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (d: Buffer) => stderr.push(d));

    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `FFmpeg subtitle burn failed (code ${code}):\n${Buffer.concat(stderr)
              .toString()
              .slice(-2000)}`
          )
        );
      }
    });

    proc.on("error", (err) => {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        reject(new Error("ffmpeg not found — please install FFmpeg"));
      } else {
        reject(err);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// Main job handler
// ---------------------------------------------------------------------------

export async function runBurnSubtitlesJob(
  job: Job<BurnSubtitlesJobData>
): Promise<void> {
  const { clipId, projectId, userId, hookText, subtitleStyle } = job.data;

  const tmp = createTempDir(`sub-${job.id ?? clipId}`);
  await tmp.init();

  try {
    // ── 1. Fetch clip + project transcript ────────────────────────────
    const clip = await prisma.clip.findUniqueOrThrow({
      where: { id: clipId },
      select: {
        fileKey: true,
        startTime: true,
        endTime: true,
        duration: true,
        project: {
          select: {
            userId: true,
            transcript: true,
          },
        },
      },
    });

    if (clip.project.userId !== userId) {
      throw new Error("Clip does not belong to the requesting user");
    }

    if (!clip.fileKey) {
      throw new Error("Clip has no source file");
    }

    await job.updateProgress(10);

    // ── 2. Extract relevant transcript segments ───────────────────────
    const stored = clip.project.transcript as
      | { segments?: TranscriptSegment[] }
      | null;

    const segments: TranscriptSegment[] = (stored?.segments ?? []).filter(
      (s) =>
        s.end > clip.startTime - 0.5 && s.start < clip.endTime + 0.5
    );

    // ── 3. Download clip video ────────────────────────────────────────
    const ext = path.extname(clip.fileKey) || ".mp4";
    const inputPath = tmp.path(`source${ext}`);
    await downloadFromR2(clip.fileKey, inputPath);
    await job.updateProgress(30);

    // ── 4. Build ASS subtitle file ────────────────────────────────────
    const assPath = tmp.path("subs.ass");
    const assContent = buildASSFile(
      hookText,
      segments,
      clip.startTime,
      clip.duration,
      subtitleStyle
    );
    await fs.promises.writeFile(assPath, assContent, "utf-8");
    await job.updateProgress(40);

    // ── 5. Burn subtitles into video ──────────────────────────────────
    const outputPath = tmp.path("output.mp4");
    await burnSubtitlesFFmpeg(inputPath, assPath, outputPath);
    await job.updateProgress(80);

    // ── 6. Upload to R2 ───────────────────────────────────────────────
    const subtitledKey = `clips/${userId}/${projectId}/${clipId}_${subtitleStyle}.mp4`;
    await uploadToR2(outputPath, subtitledKey, "video/mp4");
    await job.updateProgress(95);

    // ── 7. Save new file key to DB ────────────────────────────────────
    // Store the subtitled version without overwriting the clean original.
    // We persist it in the hook metadata for retrieval.
    await prisma.clip.update({
      where: { id: clipId },
      data: {
        hook: {
          ...(clip as { hook?: object }).hook,
          subtitledFileKey: subtitledKey,
          subtitleStyle,
        } as object,
      },
    });

    await job.updateProgress(100);

    console.log(
      `[burnSubtitles] Clip ${clipId} subtitled (style: ${subtitleStyle}) → ${subtitledKey}`
    );
  } finally {
    await tmp.dispose();
  }
}
