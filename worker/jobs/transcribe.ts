import type { Job } from "bullmq";
import type { TranscriptionJobData } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { downloadFromR2 } from "../utils/storage";
import { extractAudio } from "../utils/ffmpeg";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

// Whisper hard limit: 25 MB
const WHISPER_MAX_BYTES = 25 * 1024 * 1024;
// Chunk size: 20 MB to stay safely under the limit
const CHUNK_SIZE_BYTES = 20 * 1024 * 1024;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

// ---------------------------------------------------------------------------
// Helper: split a WAV file into ~20 MB chunks using ffmpeg segment muxer
// ---------------------------------------------------------------------------

async function splitAudioIntoChunks(
  audioPath: string,
  outDir: string
): Promise<string[]> {
  const { spawn } = await import("node:child_process");

  const pattern = path.join(outDir, "chunk_%03d.mp3");

  await new Promise<void>((resolve, reject) => {
    // 20-min chunks at 32 kbps mono MP3 ≈ ~4.8 MB each, well under 25 MB limit.
    // `-c copy` works on MP3 because MP3 has packet boundaries (unlike raw WAV).
    const proc = spawn("ffmpeg", [
      "-y",
      "-i", audioPath,
      "-f", "segment",
      "-segment_time", "1200", // 20-minute chunks
      "-c", "copy",
      pattern,
    ], { stdio: ["ignore", "pipe", "pipe"] });

    const stderr: Buffer[] = [];
    proc.stderr?.on("data", (d: Buffer) => stderr.push(d));
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Audio split failed: ${Buffer.concat(stderr).toString().slice(-500)}`));
    });
    proc.on("error", reject);
  });

  const files = await fs.promises.readdir(outDir);
  return files
    .filter((f) => f.startsWith("chunk_") && f.endsWith(".mp3"))
    .sort()
    .map((f) => path.join(outDir, f));
}

// ---------------------------------------------------------------------------
// Helper: transcribe a single audio file via Whisper
// ---------------------------------------------------------------------------

async function transcribeChunk(
  audioPath: string,
  offsetSec: number
): Promise<{ segments: TranscriptSegment[]; words: WordTimestamp[]; text: string; language: string }> {
  const OpenAI = (await import("openai")).default;
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

  const audioStream = fs.createReadStream(audioPath);

  const response = await client.audio.transcriptions.create({
    file: audioStream,
    model: "whisper-1",
    response_format: "verbose_json",
    timestamp_granularities: ["word", "segment"],
  });

  const segments: TranscriptSegment[] = (response.segments ?? []).map((s) => ({
    start: s.start + offsetSec,
    end: s.end + offsetSec,
    text: s.text.trim(),
  }));

  const words: WordTimestamp[] = (response.words ?? []).map((w) => ({
    word: w.word,
    start: w.start + offsetSec,
    end: w.end + offsetSec,
  }));

  return {
    segments,
    words,
    text: response.text,
    language: response.language ?? "en",
  };
}

// ---------------------------------------------------------------------------
// Helper: exponential backoff retry
// ---------------------------------------------------------------------------

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 2000
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts) {
        const delay = baseDelayMs * Math.pow(2, attempt - 1);
        console.warn(`[transcribe] Attempt ${attempt} failed, retrying in ${delay}ms…`);
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }

  throw lastError;
}

// ---------------------------------------------------------------------------
// Main job handler
// ---------------------------------------------------------------------------

export async function runTranscribeJob(
  job: Job<TranscriptionJobData>
): Promise<void> {
  const { projectId, userId: _userId, fileKey } = job.data;

  // Create a unique temp dir for this job
  const tmpDir = path.join(os.tmpdir(), "clipforge", `transcribe_${job.id ?? projectId}`);
  await fs.promises.mkdir(tmpDir, { recursive: true });

  try {
    // ── Step 1: Update status ─────────────────────────────────────────────
    await prisma.project.update({
      where: { id: projectId },
      data: { status: "TRANSCRIBING", progress: 10 },
    });

    // ── Step 2: Download source file from R2 ──────────────────────────────
    const ext = path.extname(fileKey) || ".mp4";
    const sourcePath = path.join(tmpDir, `source${ext}`);
    await downloadFromR2(fileKey, sourcePath);
    await job.updateProgress(15);

    // ── Step 3: Extract audio (16 kHz mono MP3 32kbps for Whisper) ───────
    const audioPath = path.join(tmpDir, "audio.mp3");
    await extractAudio(sourcePath, audioPath);
    await job.updateProgress(20);

    // ── Step 4: Check file size — chunk if over Whisper limit ─────────────
    const audioStat = await fs.promises.stat(audioPath);
    let allSegments: TranscriptSegment[] = [];
    let allWords: WordTimestamp[] = [];
    let fullText = "";
    let detectedLanguage = "en";

    if (audioStat.size <= WHISPER_MAX_BYTES) {
      // Single-file transcription
      const result = await withRetry(() => transcribeChunk(audioPath, 0));
      allSegments = result.segments;
      allWords = result.words;
      fullText = result.text;
      detectedLanguage = result.language;
    } else {
      // Split into chunks and transcribe sequentially (Whisper has no batch API)
      console.log(`[transcribe] Audio too large (${(audioStat.size / 1024 / 1024).toFixed(1)} MB), splitting into chunks…`);

      const chunksDir = path.join(tmpDir, "chunks");
      await fs.promises.mkdir(chunksDir, { recursive: true });

      const chunkPaths = await splitAudioIntoChunks(audioPath, chunksDir);
      console.log(`[transcribe] ${chunkPaths.length} chunks created`);

      // Estimate time offset per chunk (20-minute chunks, matches splitAudioIntoChunks)
      const CHUNK_DURATION_SEC = 1200;

      for (let i = 0; i < chunkPaths.length; i++) {
        const chunkPath = chunkPaths[i];

        // Verify chunk is not empty / too small
        const chunkStat = await fs.promises.stat(chunkPath);
        if (chunkStat.size < 1024) continue; // skip near-empty tail chunk

        const offsetSec = i * CHUNK_DURATION_SEC;
        const result = await withRetry(() => transcribeChunk(chunkPath, offsetSec));

        allSegments.push(...result.segments);
        allWords.push(...result.words);
        fullText += (fullText ? " " : "") + result.text;
        if (i === 0) detectedLanguage = result.language;

        // Progress: 20% → 25% spread across chunks
        const chunkProgress = 20 + Math.round(((i + 1) / chunkPaths.length) * 5);
        await job.updateProgress(chunkProgress);
      }

      // Verify we got something
      if (chunkPaths.length > 0 && allSegments.length === 0) {
        throw new Error("Transcription returned empty segments for all chunks.");
      }
    }

    // ── Step 5: Validate transcript is not empty ──────────────────────────
    if (allSegments.length === 0 || fullText.trim().length < 10) {
      throw new Error(
        "Transcript is empty or too short. The video may have no speech, or the audio quality is too low."
      );
    }

    // ── Step 6: Save transcript + language to DB ─────────────────────────
    await prisma.project.update({
      where: { id: projectId },
      data: {
        transcript: {
          segments: allSegments,
          words: allWords,
          fullText,
        } as object,
        language: detectedLanguage,
        status: "ANALYZING",
        progress: 30,
      },
    });

    await job.updateProgress(30);
    console.log(
      `[transcribe] Project ${projectId} transcribed: ${allSegments.length} segments, lang=${detectedLanguage}`
    );
  } finally {
    // Always clean up temp files
    await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => null);
  }
}

