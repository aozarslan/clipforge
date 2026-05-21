/**
 * AI Avatar provider — submits a "talking head" video render job to HeyGen
 * (or D-ID, depending on env). Stub mode when neither key is set so the
 * UI demo flow still works.
 *
 * Provider matrix:
 *   - HEYGEN_API_KEY → uses HeyGen v2 Talking Photo
 *   - D_ID_API_KEY   → fallback (cheaper but lower quality)
 *   - neither        → "stub" provider, status stays queued
 *
 * NB: Real provider calls are async — the job ID returned must be polled
 * later via a worker (`worker/jobs/avatarPoll.ts`, not yet built).
 */

import { log } from "./logger";

export interface AvatarSubmitInput {
  /** R2-hosted public URL of the user's face photo */
  faceImageUrl: string;
  /** Text the avatar should say */
  scriptText: string;
  /** Optional provider voice_id (Eleven Labs clone) — provider-specific format */
  voiceId?: string;
  /** "tr" | "en" — sets default TTS engine when voiceId is null */
  language?: "tr" | "en";
}

export interface AvatarSubmitResult {
  provider: "heygen" | "d-id" | "stub";
  externalId: string | null;
  status: "queued" | "rendering" | "ready" | "failed";
  errorMessage?: string;
}

async function submitHeygen(
  input: AvatarSubmitInput,
  key: string
): Promise<AvatarSubmitResult> {
  try {
    const res = await fetch("https://api.heygen.com/v2/video/generate", {
      method: "POST",
      headers: {
        "X-Api-Key": key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        video_inputs: [
          {
            character: {
              type: "talking_photo",
              talking_photo_url: input.faceImageUrl,
            },
            voice: {
              type: "text",
              input_text: input.scriptText.slice(0, 1500),
              voice_id: input.voiceId,
            },
            background: { type: "color", value: "#000000" },
          },
        ],
        dimension: { width: 1080, height: 1920 },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      return {
        provider: "heygen",
        externalId: null,
        status: "failed",
        errorMessage: `HeyGen ${res.status}: ${body.slice(0, 200)}`,
      };
    }
    const json = (await res.json()) as { data?: { video_id?: string } };
    return {
      provider: "heygen",
      externalId: json.data?.video_id ?? null,
      status: "rendering",
    };
  } catch (err) {
    return {
      provider: "heygen",
      externalId: null,
      status: "failed",
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function submitAvatarRender(
  input: AvatarSubmitInput
): Promise<AvatarSubmitResult> {
  if (process.env.HEYGEN_API_KEY) {
    return submitHeygen(input, process.env.HEYGEN_API_KEY);
  }
  // (D-ID branch could go here once we wire credentials.)
  log.warn("avatar.no_provider");
  return {
    provider: "stub",
    externalId: null,
    status: "queued",
    errorMessage:
      "AI Avatar sağlayıcı yapılandırılmamış. HEYGEN_API_KEY ekle, gerçek render aktive olur.",
  };
}
