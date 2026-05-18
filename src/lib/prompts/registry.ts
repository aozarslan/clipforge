/**
 * Prompt Versioning & A/B Framework — Reinforcement v1 foundation.
 *
 * NEDEN BU SİSTEM:
 *   - Prompt değişikliği = ürün davranış değişikliği. Versiyonsuz prompt = blind
 *     deploy, regression imkânsız.
 *   - A/B testing → hangi prompt versionunun gerçek kullanıcı feedback'inde
 *     daha iyi performance gösterdiğini ölçeriz.
 *   - Telemetry'ye prompt version yazılır → 30 gün sonra "v3 hook'lar v2'den
 *     %20 daha çok 👍 alıyor" gibi raporlar.
 *
 * KULLANIM:
 *   const prompt = getPrompt("hookVariants", { userId, clipId });
 *   const completion = await openai.chat.completions.create({
 *     model: prompt.model,
 *     messages: [{ role: "system", content: prompt.system }, ...],
 *     temperature: prompt.temperature,
 *   });
 *   // → her clip kullanımında telemetry: prompt_used { key, version }
 *
 * VERSION SEÇIMI:
 *   - Stabil prod versiyon: status "stable"
 *   - Test edilen yeni versiyon: status "experimental" (canary %)
 *   - Deprecated: status "deprecated" (yalnızca historical reference)
 *
 * AB TESTING:
 *   getPrompt(key, ctx) →
 *     1. Eğer aktif experimental yoksa → stable döner
 *     2. Eğer experimental varsa → hash(userId+key) % 100 < canaryPct ise
 *        experimental, değilse stable
 *     3. Sonuç deterministic — aynı user her seferinde aynı versiyonu görür
 *        (cross-session tutarlılık + sağlıklı A/B)
 */

import { track } from "@/lib/telemetry";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PromptModel =
  | "gpt-4o"
  | "gpt-4o-mini"
  | "gpt-4-turbo"
  | "claude-3-5-sonnet-latest"
  | "claude-3-haiku-20240307";

export type PromptStatus = "stable" | "experimental" | "deprecated";

export interface PromptVersion {
  /** Semantic version string, e.g. "v1.2.0" */
  version: string;
  /** Lifecycle status — drives selection logic */
  status: PromptStatus;
  /** % of users that should see this when status is "experimental" (0-100) */
  canaryPct?: number;
  /** Free-form notes — what changed vs. previous version */
  changelog?: string;
  /** Default model — caller can override */
  model: PromptModel;
  /** Temperature for sampling */
  temperature: number;
  /** Max tokens */
  maxTokens: number;
  /** System prompt content */
  system: string;
  /** Optional response_format JSON schema hint */
  responseFormat?: "json_object" | "text";
}

export interface PromptKey {
  /** Logical identifier — never changes (e.g. "hookVariants") */
  key: string;
  /** Human-readable name for admin dashboard */
  displayName: string;
  /** Description of what this prompt does */
  description: string;
  /** All versions ever shipped */
  versions: PromptVersion[];
}

// ---------------------------------------------------------------------------
// Selection logic (deterministic A/B)
// ---------------------------------------------------------------------------

/**
 * Stable hash of a string — same input → same output. Used for deterministic
 * user-bucket assignment so the same user always sees the same variant.
 */
function stableHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0; // 32-bit
  }
  return Math.abs(hash);
}

/**
 * Selects which version to use for a given user/key pair.
 *
 * Algorithm:
 *   1. If no experimental version → use stable
 *   2. If experimental exists → bucket user via stable hash, % canaryPct
 *   3. Always falls back to stable if no version matches
 */
function selectVersion(prompt: PromptKey, userId?: string): PromptVersion {
  const experimental = prompt.versions.find((v) => v.status === "experimental");
  const stable = prompt.versions.find((v) => v.status === "stable");

  if (!experimental || !userId || !experimental.canaryPct || experimental.canaryPct <= 0) {
    if (stable) return stable;
    if (experimental) return experimental;
    throw new Error(`Prompt "${prompt.key}" has no stable or experimental version`);
  }

  // Bucket user
  const bucket = stableHash(`${userId}:${prompt.key}`) % 100;
  const useExp = bucket < experimental.canaryPct;
  return useExp ? experimental : stable ?? experimental;
}

// ---------------------------------------------------------------------------
// Registry — central source of truth
// ---------------------------------------------------------------------------

const REGISTRY = new Map<string, PromptKey>();

export function registerPrompt(prompt: PromptKey): void {
  if (REGISTRY.has(prompt.key)) {
    throw new Error(`Prompt key "${prompt.key}" already registered`);
  }
  if (prompt.versions.length === 0) {
    throw new Error(`Prompt "${prompt.key}" must have at least one version`);
  }
  REGISTRY.set(prompt.key, prompt);
}

/**
 * Get the active prompt version for a user + key. Records telemetry so we
 * can correlate "version → feedback" downstream.
 *
 * @param key — registered prompt key
 * @param ctx — user/clip context for A/B bucketing and telemetry
 */
export function getPrompt(
  key: string,
  ctx: {
    userId?: string;
    clipId?: string;
    projectId?: string;
    /** Skip telemetry — for testing / batch / non-user paths */
    skipTelemetry?: boolean;
  } = {}
): PromptVersion & { key: string } {
  const prompt = REGISTRY.get(key);
  if (!prompt) {
    throw new Error(`Prompt "${key}" not registered. Call registerPrompt() first.`);
  }

  const version = selectVersion(prompt, ctx.userId);

  // Fire-and-forget telemetry — never block on this
  if (!ctx.skipTelemetry && ctx.userId) {
    void track("ai_prompt_used", {
      userId: ctx.userId,
      clipId: ctx.clipId,
      projectId: ctx.projectId,
      metadata: {
        promptKey: key,
        version: version.version,
        status: version.status,
        model: version.model,
      },
    });
  }

  return { ...version, key };
}

/**
 * List all registered prompts — used by admin dashboard.
 */
export function listPrompts(): PromptKey[] {
  return Array.from(REGISTRY.values());
}

/**
 * For testing / inspection — pull a specific version explicitly.
 */
export function getPromptVersion(key: string, version: string): PromptVersion | null {
  const prompt = REGISTRY.get(key);
  if (!prompt) return null;
  return prompt.versions.find((v) => v.version === version) ?? null;
}

// ---------------------------------------------------------------------------
// NOTE: Prompt definitions are loaded by `./index.ts` (the public entry
// point) rather than here, to avoid circular imports at module load.
// ---------------------------------------------------------------------------
