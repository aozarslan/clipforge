import { spawn } from "node:child_process";
import fs from "node:fs";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const WATERMARK_TEXT = "clipforge.ai";

/**
 * Builds the FFmpeg drawtext filter string.
 *
 * Positioning: bottom-right, 20px from edge.
 * Style:       white text, 70% opacity, drop shadow, subtle dark box.
 * Font:        uses system font if available, falls back to FFmpeg built-in.
 */
function buildDrawtextFilter(): string {
  // Try common font paths in order of preference
  const fontCandidates = [
    // Alpine Linux (Docker worker)
    "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    // Ubuntu / Debian
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    // macOS (local dev)
    "/Library/Fonts/Arial Bold.ttf",
    "/System/Library/Fonts/Helvetica.ttc",
  ];

  const fontFile = fontCandidates.find((f) => fs.existsSync(f));
  const fontPart = fontFile ? `fontfile='${fontFile}':` : "";

  const parts = [
    `drawtext=${fontPart}text='${WATERMARK_TEXT}'`,
    // Bottom-right corner, 20px padding
    "x=w-tw-20",
    "y=h-th-24",
    "fontsize=28",
    "fontcolor=white@0.70",
    // Drop shadow for readability on any background
    "shadowcolor=black@0.60",
    "shadowx=2",
    "shadowy=2",
    // Subtle background box
    "box=1",
    "boxcolor=black@0.35",
    "boxborderw=10",
  ];

  return parts.join(":");
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Burns a semi-transparent "clipforge.ai" watermark onto a video.
 *
 * @param inputPath  Source MP4 (e.g. a clean clip)
 * @param outputPath Destination MP4 (watermarked)
 */
export function applyWatermark(
  inputPath: string,
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const filter = buildDrawtextFilter();

    const args = [
      "-y",
      "-i", inputPath,
      "-vf", filter,
      // Re-encode video with minimal quality loss
      "-c:v", "libx264",
      "-crf", "22",
      "-preset", "fast",
      "-movflags", "+faststart",
      // Pass audio through unchanged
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
            `Watermark FFmpeg failed (code ${code}):\n${Buffer.concat(stderr)
              .toString()
              .slice(-1500)}`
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
