#!/usr/bin/env python3
"""
Smart Reframe v1 — Action keypoint detector.

Reads a video file, samples N frames per second, and emits a JSON timeline
of "action center" (horizontal 0..1) using MediaPipe Face Detection (talking
head) with Pose fallback (sports). The TypeScript worker consumes this JSON
to build a dynamic FFmpeg crop that keeps the subject centred.

Usage:
    python3 detect_action.py <video_path> [--fps 2] [--out file.json]
    # If --out omitted, prints JSON to stdout.

Output schema:
    {
      "duration": float,             # video duration in seconds
      "fps_sampled": int,            # how many frames per sec were analysed
      "keypoints": [
        { "t": 0.5, "cx": 0.42, "source": "face" | "pose" | "fallback" }
      ]
    }
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

try:
    import cv2  # noqa: F401
    import mediapipe as mp
except ImportError as e:
    sys.stderr.write(
        f"Missing dependency: {e}\n"
        "Install: pip3 install mediapipe opencv-python-headless numpy\n"
    )
    sys.exit(2)


def detect_keypoints(video_path: str, fps_sample: int = 2) -> dict:
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open video: {video_path}")

    src_fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    duration = total / src_fps if src_fps > 0 else 0.0
    frame_interval = max(1, int(src_fps / fps_sample))

    face_det = mp.solutions.face_detection.FaceDetection(min_detection_confidence=0.5)
    pose_det = mp.solutions.pose.Pose(min_detection_confidence=0.4, model_complexity=0)

    keypoints: list[dict] = []
    frame_idx = 0

    while True:
        ok, frame = cap.read()
        if not ok:
            break

        if frame_idx % frame_interval == 0:
            t = frame_idx / src_fps
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            # Pass 1: face detection (works for talking head + interviews)
            faces = face_det.process(rgb)
            if faces.detections:
                # Pick most confident face
                best = max(faces.detections, key=lambda d: d.score[0])
                box = best.location_data.relative_bounding_box
                cx = max(0.0, min(1.0, box.xmin + box.width / 2.0))
                keypoints.append({"t": round(t, 2), "cx": round(cx, 3), "source": "face"})
            else:
                # Pass 2: pose detection (works for sports — players visible)
                pose = pose_det.process(rgb)
                if pose.pose_landmarks:
                    visible_xs = [
                        lm.x for lm in pose.pose_landmarks.landmark
                        if lm.visibility > 0.5
                    ]
                    if visible_xs:
                        cx = sum(visible_xs) / len(visible_xs)
                        cx = max(0.0, min(1.0, cx))
                        keypoints.append({"t": round(t, 2), "cx": round(cx, 3), "source": "pose"})

        frame_idx += 1

    cap.release()
    face_det.close()
    pose_det.close()

    # Smoothing pass — rolling average over 5 keypoints to reduce jitter
    smoothed: list[dict] = []
    window = 2  # samples on each side
    for i, kp in enumerate(keypoints):
        lo = max(0, i - window)
        hi = min(len(keypoints), i + window + 1)
        avg_cx = sum(k["cx"] for k in keypoints[lo:hi]) / (hi - lo)
        smoothed.append({"t": kp["t"], "cx": round(avg_cx, 3), "source": kp["source"]})

    return {
        "duration": round(duration, 2),
        "fps_sampled": fps_sample,
        "keypoints": smoothed,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Smart Reframe action detector")
    parser.add_argument("video_path", help="Path to source video")
    parser.add_argument(
        "--fps", type=int, default=2,
        help="Frames per second to sample (default 2)"
    )
    parser.add_argument(
        "--out", type=str, default=None,
        help="Write JSON to this path instead of stdout"
    )
    args = parser.parse_args()

    if not Path(args.video_path).exists():
        sys.stderr.write(f"File not found: {args.video_path}\n")
        sys.exit(1)

    result = detect_keypoints(args.video_path, args.fps)
    payload = json.dumps(result)

    if args.out:
        Path(args.out).write_text(payload)
    else:
        print(payload)


if __name__ == "__main__":
    main()
