/**
 * Voice clone provider — wraps Eleven Labs "Instant Voice Cloning" when the
 * key is configured. Without ELEVENLABS_API_KEY (and the Creator plan tier
 * that allows cloning), we return a stub that lets the UI flow proceed for
 * dev/demo, with status="training" never resolving to "ready".
 *
 * Upload flow:
 *   1. User records a 60-90s sample → uploaded to R2 (sampleKey)
 *   2. We pass the file bytes to provider
 *   3. Provider returns voice_id → stored in VoiceClone.externalId
 *   4. Later TTS calls reference that voice_id
 */

import { log } from "./logger";

export interface CloneSubmitInput {
  label: string;
  /** Raw audio bytes (mp3 / wav) */
  audio: Buffer;
  audioFilename: string;
}

export interface CloneSubmitResult {
  provider: "elevenlabs" | "stub";
  externalId: string | null;
  status: "training" | "ready" | "failed";
  errorMessage?: string;
}

export async function submitVoiceClone(
  input: CloneSubmitInput
): Promise<CloneSubmitResult> {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) {
    log.warn("voice-clone.no_provider");
    return {
      provider: "stub",
      externalId: null,
      status: "training",
      errorMessage:
        "ELEVENLABS_API_KEY yapılandırılmamış. Voice clone gerçek üretmez, mock akış.",
    };
  }

  // Eleven Labs Instant Voice Cloning endpoint expects multipart/form-data
  try {
    const form = new FormData();
    form.append("name", input.label.slice(0, 80));
    // Eleven Labs requires a Blob with filename; convert Buffer → Blob
    const blob = new Blob([new Uint8Array(input.audio)], {
      type: "audio/mpeg",
    });
    form.append("files", blob, input.audioFilename);
    form.append("description", "ClipForge user clone");

    const res = await fetch("https://api.elevenlabs.io/v1/voices/add", {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        provider: "elevenlabs",
        externalId: null,
        status: "failed",
        errorMessage: `Eleven Labs ${res.status}: ${body.slice(0, 200)}`,
      };
    }
    const json = (await res.json()) as { voice_id?: string };
    if (!json.voice_id) {
      return {
        provider: "elevenlabs",
        externalId: null,
        status: "failed",
        errorMessage: "Eleven Labs voice_id döndürmedi",
      };
    }
    return {
      provider: "elevenlabs",
      externalId: json.voice_id,
      status: "ready",
    };
  } catch (err) {
    log.error("voice-clone.submit_failed", err);
    return {
      provider: "elevenlabs",
      externalId: null,
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}
