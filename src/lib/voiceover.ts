/**
 * Voice-over service abstraction.
 *
 * Routes a TTS request to whatever provider is configured via env:
 *   - ELEVENLABS_API_KEY → Eleven Labs Multilingual v2 (highest fidelity)
 *   - OPENAI_API_KEY + ELEVENLABS not set → OpenAI tts-1
 *   - neither → stub returning empty buffer (UI shows "TTS unavailable")
 *
 * Returns audio bytes + Content-Type so the caller can stream or persist to R2.
 *
 * Designed to be called from a worker (long-running) or directly from a route
 * handler for short scripts (<=4096 chars).
 */

import { log } from "./logger";

export interface VoiceoverResult {
  audio: Buffer;
  contentType: string;
  provider: "elevenlabs" | "openai" | "stub";
  durationEstimateSec: number;
}

export interface VoiceoverOptions {
  text: string;
  /**
   * "tr-female" | "tr-male" | "en-female" | "en-male" — abstract voice id.
   * Each provider maps to its own voice catalog under the hood.
   */
  voice?: string;
  /** Output language hint (for prosody). */
  language?: "tr" | "en";
}

const ELEVENLABS_VOICE_MAP: Record<string, string> = {
  "tr-female": "EXAVITQu4vr4xnSDxMaL", // Bella — works for TR
  "tr-male": "TX3LPaxmHKxFdv7VOQHJ", // Liam
  "en-female": "EXAVITQu4vr4xnSDxMaL",
  "en-male": "TX3LPaxmHKxFdv7VOQHJ",
};

const OPENAI_VOICE_MAP: Record<string, string> = {
  "tr-female": "nova",
  "tr-male": "onyx",
  "en-female": "nova",
  "en-male": "onyx",
};

/** Rough TTS speech rate — ~150 WPM Turkish. Used so the UI can preview length. */
function estimateDurationSec(text: string): number {
  const words = text.trim().split(/\s+/).length;
  return Math.max(2, Math.round(words / 2.5)); // ~150 WPM
}

async function callElevenLabs(opts: VoiceoverOptions): Promise<VoiceoverResult> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY not set");

  const voiceId =
    ELEVENLABS_VOICE_MAP[opts.voice ?? "tr-female"] ??
    ELEVENLABS_VOICE_MAP["tr-female"];

  const res = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
    {
      method: "POST",
      headers: {
        "xi-api-key": key,
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text: opts.text,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.55,
          similarity_boost: 0.75,
          style: 0.4,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`ElevenLabs ${res.status}: ${body.slice(0, 200)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  return {
    audio: buf,
    contentType: "audio/mpeg",
    provider: "elevenlabs",
    durationEstimateSec: estimateDurationSec(opts.text),
  };
}

async function callOpenAI(opts: VoiceoverOptions): Promise<VoiceoverResult> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY not set");

  const voice =
    OPENAI_VOICE_MAP[opts.voice ?? "tr-female"] ?? OPENAI_VOICE_MAP["tr-female"];

  const res = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "tts-1",
      voice,
      input: opts.text,
      response_format: "mp3",
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`OpenAI TTS ${res.status}: ${body.slice(0, 200)}`);
  }

  const buf = Buffer.from(await res.arrayBuffer());
  return {
    audio: buf,
    contentType: "audio/mpeg",
    provider: "openai",
    durationEstimateSec: estimateDurationSec(opts.text),
  };
}

export async function synthesizeVoiceover(
  opts: VoiceoverOptions
): Promise<VoiceoverResult> {
  // Hard limit so a runaway prompt doesn't drain a wallet
  if (opts.text.length > 4096) {
    throw new Error("Voice-over metni 4096 karakteri aşamaz.");
  }

  if (process.env.ELEVENLABS_API_KEY) {
    try {
      return await callElevenLabs(opts);
    } catch (err) {
      log.warn("voiceover.elevenlabs_failed_fallback_openai", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (process.env.OPENAI_API_KEY) {
    return callOpenAI(opts);
  }

  log.warn("voiceover.no_provider_configured");
  return {
    audio: Buffer.alloc(0),
    contentType: "audio/mpeg",
    provider: "stub",
    durationEstimateSec: estimateDurationSec(opts.text),
  };
}
