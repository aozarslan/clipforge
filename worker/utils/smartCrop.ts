/**
 * Smart Reframe v1 — calls scripts/detect_action.py to get action keypoints
 * (face/pose centroid timeline), then provides helpers for the clip generator
 * to compute the optimal horizontal crop centre per clip.
 *
 * Falls back to centre crop (cx=0.5) on any error so the pipeline never
 * breaks — Python may not be installed in some environments.
 */

import { spawn } from "node:child_process";
import path from "node:path";

export interface ActionKeypoint {
  /** Time in seconds from start of video */
  t: number;
  /** Horizontal centre of action, 0.0 (left) to 1.0 (right) */
  cx: number;
  /** Detection source: "face", "pose", or "fallback" */
  source: "face" | "pose" | "fallback";
}

export interface ActionDetectionResult {
  duration: number;
  fps_sampled: number;
  keypoints: ActionKeypoint[];
}

const SCRIPT_PATH = path.join(__dirname, "..", "..", "scripts", "detect_action.py");

/**
 * Runs the Python detector on a video and returns the keypoint timeline.
 * Throws nothing — on any failure returns an empty result, caller falls
 * back to centre crop.
 */
export async function detectActionKeypoints(
  videoPath: string,
  fpsSample = 2
): Promise<ActionDetectionResult> {
  const fallback: ActionDetectionResult = {
    duration: 0,
    fps_sampled: fpsSample,
    keypoints: [],
  };

  return new Promise((resolve) => {
    const proc = spawn("python3", [SCRIPT_PATH, videoPath, "--fps", String(fpsSample)], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    proc.stdout?.on("data", (d: Buffer) => stdoutChunks.push(d));
    proc.stderr?.on("data", (d: Buffer) => stderrChunks.push(d));

    proc.on("close", (code) => {
      if (code !== 0) {
        console.warn(
          `[smartCrop] detector exited ${code} — falling back to centre crop. stderr:`,
          Buffer.concat(stderrChunks).toString().slice(0, 300)
        );
        resolve(fallback);
        return;
      }
      try {
        const json = Buffer.concat(stdoutChunks).toString();
        const parsed = JSON.parse(json) as ActionDetectionResult;
        console.log(
          `[smartCrop] ${parsed.keypoints.length} keypoints over ${parsed.duration}s ` +
            `(${parsed.keypoints.filter((k) => k.source === "face").length} face, ` +
            `${parsed.keypoints.filter((k) => k.source === "pose").length} pose)`
        );
        resolve(parsed);
      } catch (err) {
        console.warn("[smartCrop] failed to parse detector output:", err);
        resolve(fallback);
      }
    });

    proc.on("error", (err) => {
      console.warn("[smartCrop] failed to spawn python3 — falling back:", err.message);
      resolve(fallback);
    });
  });
}

/**
 * Computes the average action centre (0..1) for the given time range.
 * Returns 0.5 (centre crop) if no keypoints fall within the range.
 *
 * v1 uses a single average crop centre per clip. v2 will emit a piecewise
 * FFmpeg expression for per-frame tracking.
 */
export function computeCropCentreForClip(
  keypoints: ActionKeypoint[],
  startSec: number,
  endSec: number
): number {
  const inRange = keypoints.filter((kp) => kp.t >= startSec && kp.t <= endSec);
  if (inRange.length === 0) return 0.5;
  const avg = inRange.reduce((sum, kp) => sum + kp.cx, 0) / inRange.length;
  // Clamp defensively — should already be in [0, 1] but safety first
  return Math.max(0, Math.min(1, avg));
}
