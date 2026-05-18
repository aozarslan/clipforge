import { spawn } from "node:child_process";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function run(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", ["-y", ...args], { stdio: ["ignore", "pipe", "pipe"] });

    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk));

    proc.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `FFmpeg exited with code ${code}:\n${Buffer.concat(stderr).toString().slice(-2000)}`
          )
        );
      }
    });

    proc.on("error", (err) => {
      reject(new Error(`Failed to spawn ffmpeg: ${err.message}`));
    });
  });
}

/** Returns duration in seconds by probing the file. */
export async function probeDuration(inputPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn("ffprobe", [
      "-v", "error",
      "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1",
      inputPath,
    ]);

    let out = "";
    proc.stdout?.on("data", (d: Buffer) => (out += d.toString()));
    proc.on("close", (code) => {
      if (code === 0) {
        resolve(parseFloat(out.trim()) || 0);
      } else {
        reject(new Error("ffprobe failed"));
      }
    });
    proc.on("error", reject);
  });
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

/**
 * Extracts audio from a video file and writes a 16 kHz mono MP3 at 32 kbps.
 * Whisper handles low-bitrate mono MP3 perfectly for speech transcription
 * and the small file size avoids the 25 MB API upload limit for long videos.
 * 32 kbps mono = ~4 KB/sec → 1 hr fits in ~14 MB (single API call possible).
 */
export async function extractAudio(
  inputPath: string,
  outputPath: string
): Promise<void> {
  await run([
    "-i", inputPath,
    "-vn",                 // no video
    "-acodec", "libmp3lame",
    "-ar", "16000",        // 16 kHz — Whisper optimal
    "-ac", "1",            // mono
    "-b:a", "32k",         // 32 kbps — speech-quality, tiny files
    outputPath,
  ]);
}

/**
 * Downloads a YouTube video to outputPath using yt-dlp.
 * Requires yt-dlp to be installed on the system (pip install yt-dlp).
 */
export function downloadYoutube(url: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn("yt-dlp", [
      "--format", "bestvideo[ext=mp4][height<=1080]+bestaudio[ext=m4a]/best[ext=mp4]/best",
      "--merge-output-format", "mp4",
      "--no-playlist",
      "--output", outputPath,
      url,
    ], { stdio: ["ignore", "pipe", "pipe"] });

    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (chunk: Buffer) => stderr.push(chunk));

    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`yt-dlp failed (code ${code}):\n${Buffer.concat(stderr).toString().slice(-1000)}`));
    });

    proc.on("error", (err) => {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        reject(new Error("yt-dlp not found. Install with: pip install yt-dlp"));
      } else {
        reject(err);
      }
    });
  });
}

/**
 * Builds a 9:16 crop filter chain with the crop window centred at horizontal
 * fraction `cx` (0..1). The crop is clamped so it never extends past the
 * source frame edges.
 *
 *   cropWidth   = ih * 9/16  (output is portrait, height = input height)
 *   cropX       = clamp(cx * iw - cropWidth/2, 0, iw - cropWidth)
 *
 * @param cx Horizontal centre of action, 0=left edge, 0.5=centre, 1=right.
 */
function buildSmartCropFilter(cx: number): string {
  const cropW = "ih*9/16";
  // FFmpeg expression: max(0, min(iw - cropW, cx*iw - cropW/2))
  const xExpr = `max(0\\,min(iw-${cropW}\\,${cx}*iw-(${cropW})/2))`;
  return `crop=${cropW}:ih:${xExpr}:0,scale=1080:1920`;
}

/**
 * Cuts a clip from start to end (seconds) and writes an MP4.
 * Forces yuv420p for max compatibility (AV1 sources decode as yuv420p10le
 * or with `tv` range which some players choke on).
 *
 * @param cropCentreX Horizontal action centre (0..1). Default 0.5 = centre crop.
 *                    Pass the result of computeCropCentreForClip() for smart reframe.
 */
export async function cutClip(
  inputPath: string,
  outputPath: string,
  startSec: number,
  endSec: number,
  cropCentreX: number = 0.5
): Promise<void> {
  const duration = endSec - startSec;
  await run([
    "-ss", String(startSec),
    "-i", inputPath,
    "-t", String(duration),
    "-c:v", "libx264",
    "-c:a", "aac",
    "-preset", "fast",
    "-crf", "23",
    "-pix_fmt", "yuv420p",
    "-vf", buildSmartCropFilter(cropCentreX),
    outputPath,
  ]);
}

/**
 * Extracts a single frame at `timestampSec` as a JPEG thumbnail.
 *
 * `-pix_fmt yuvj420p` forces JPEG-compatible (full-range) YUV. Without this,
 * AV1 sources (which YouTube increasingly serves) decode as broadcast-range
 * (`tv` color range) and the mjpeg encoder rejects them with
 * "Non full-range YUV is non-standard".
 */
export async function extractThumbnail(
  inputPath: string,
  outputPath: string,
  timestampSec: number,
  cropCentreX: number = 0.5
): Promise<void> {
  await run([
    "-ss", String(timestampSec),
    "-i", inputPath,
    "-frames:v", "1",
    "-q:v", "2",          // JPEG quality 2 = high
    "-vf", buildSmartCropFilter(cropCentreX),
    "-pix_fmt", "yuvj420p",
    outputPath,
  ]);
}
