/**
 * Smart Trim — natural pause detection from Whisper word-level timestamps.
 *
 * The default clip cutter uses segment boundaries (10-30s chunks of text).
 * That produces cuts mid-sentence or in awkward "uh, um" spots. Smart Trim
 * inspects gaps between words and finds *natural* pause points (>= MIN_PAUSE_S)
 * to refine clip start/end times. The result feels less robotic.
 *
 * Input: clip's project transcript with word-level timing.
 * Output: { suggestedStart, suggestedEnd, pausesUsed[] }
 *
 * Used by:
 *   - /api/clips/[id]/smart-trim — preview + apply
 *   - Auto-applied if the user enables `subtitleStyle: "smart-trim"` in template
 */

import { log } from "./logger";

interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

interface Segment {
  text: string;
  start: number;
  end: number;
  words?: WordTimestamp[];
}

/** Minimum gap (seconds) between words to count as a pause */
const MIN_PAUSE_S = 0.45;
/** How far we'll look outward from the original cut to find a better boundary */
const MAX_NUDGE_S = 1.5;

interface PauseCandidate {
  /** Pause start = previous word's `end` */
  at: number;
  /** Pause duration in seconds */
  gap: number;
  /** Word index just before the pause */
  beforeIdx: number;
}

function collectWords(json: unknown): WordTimestamp[] {
  if (!json) return [];
  if (Array.isArray(json)) {
    // Already a word array
    return (json as WordTimestamp[]).filter(
      (w) => typeof w?.start === "number" && typeof w?.end === "number"
    );
  }
  if (typeof json === "object") {
    const obj = json as { segments?: Segment[]; words?: WordTimestamp[] };
    if (Array.isArray(obj.words)) return obj.words;
    if (Array.isArray(obj.segments)) {
      const out: WordTimestamp[] = [];
      for (const seg of obj.segments) {
        if (Array.isArray(seg.words)) out.push(...seg.words);
      }
      return out;
    }
  }
  return [];
}

function findPauses(words: WordTimestamp[]): PauseCandidate[] {
  const out: PauseCandidate[] = [];
  for (let i = 1; i < words.length; i++) {
    const prev = words[i - 1];
    const curr = words[i];
    const gap = curr.start - prev.end;
    if (gap >= MIN_PAUSE_S) {
      out.push({ at: prev.end, gap, beforeIdx: i - 1 });
    }
  }
  return out;
}

export interface SmartTrimSuggestion {
  /** Adjusted start in seconds; may equal original if no better pause found */
  suggestedStart: number;
  /** Adjusted end in seconds */
  suggestedEnd: number;
  /** Original input start (for diff display) */
  originalStart: number;
  /** Original input end */
  originalEnd: number;
  /** Pauses we used (or null if untouched) */
  startPauseGapSec: number | null;
  endPauseGapSec: number | null;
  /** True if either boundary actually moved */
  improved: boolean;
}

/**
 * Suggest refined start/end times for a single clip.
 * Falls back to original times if no pauses found nearby.
 */
export function smartTrim(
  transcript: unknown,
  start: number,
  end: number
): SmartTrimSuggestion {
  const words = collectWords(transcript);
  if (words.length === 0) {
    log.warn("smart-trim.no_word_timestamps");
    return {
      suggestedStart: start,
      suggestedEnd: end,
      originalStart: start,
      originalEnd: end,
      startPauseGapSec: null,
      endPauseGapSec: null,
      improved: false,
    };
  }

  const pauses = findPauses(words);
  if (pauses.length === 0) {
    return {
      suggestedStart: start,
      suggestedEnd: end,
      originalStart: start,
      originalEnd: end,
      startPauseGapSec: null,
      endPauseGapSec: null,
      improved: false,
    };
  }

  // For the start boundary: find the pause closest to `start` within ±MAX_NUDGE.
  // Prefer pauses LATER than `start` (we want the clip to begin AFTER a pause,
  // not mid-breath). Pick the one closest to original.
  const startCandidates = pauses.filter(
    (p) => Math.abs(p.at - start) <= MAX_NUDGE_S
  );
  let bestStart = start;
  let bestStartGap: number | null = null;
  if (startCandidates.length > 0) {
    // Prefer a pause AFTER start, otherwise the closest one before
    const after = startCandidates.filter((p) => p.at >= start);
    const candidate =
      after.length > 0
        ? after.reduce((a, b) => (a.at - start < b.at - start ? a : b))
        : startCandidates.reduce((a, b) =>
            Math.abs(a.at - start) < Math.abs(b.at - start) ? a : b
          );
    bestStart = candidate.at;
    bestStartGap = candidate.gap;
  }

  // For end: find pause closest to `end`, prefer one BEFORE end (cut after
  // sentence finishes, not mid-word).
  const endCandidates = pauses.filter(
    (p) => Math.abs(p.at - end) <= MAX_NUDGE_S
  );
  let bestEnd = end;
  let bestEndGap: number | null = null;
  if (endCandidates.length > 0) {
    const before = endCandidates.filter((p) => p.at <= end);
    const candidate =
      before.length > 0
        ? before.reduce((a, b) => (end - a.at < end - b.at ? a : b))
        : endCandidates.reduce((a, b) =>
            Math.abs(a.at - end) < Math.abs(b.at - end) ? a : b
          );
    bestEnd = candidate.at;
    bestEndGap = candidate.gap;
  }

  // Sanity: don't return a backward range
  if (bestEnd <= bestStart) {
    return {
      suggestedStart: start,
      suggestedEnd: end,
      originalStart: start,
      originalEnd: end,
      startPauseGapSec: null,
      endPauseGapSec: null,
      improved: false,
    };
  }

  const improved =
    Math.abs(bestStart - start) > 0.05 || Math.abs(bestEnd - end) > 0.05;

  return {
    suggestedStart: Number(bestStart.toFixed(2)),
    suggestedEnd: Number(bestEnd.toFixed(2)),
    originalStart: start,
    originalEnd: end,
    startPauseGapSec: bestStartGap,
    endPauseGapSec: bestEndGap,
    improved,
  };
}
