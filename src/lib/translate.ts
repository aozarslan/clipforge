/**
 * Translation pipeline — translates a clip's caption, hook, hashtags and
 * subtitle text from source language to one or more target languages using
 * GPT-4o-mini. Designed for cost-efficient batch translation (~ $0.001 per
 * 10K chars).
 *
 * Output is suitable for:
 *   - Burning translated subtitles into a localized clip render (worker)
 *   - Generating localized social copy for cross-language posting
 *
 * Returns the same structure for each target locale.
 */

import { openai } from "./openai";
import { log } from "./logger";

export const SUPPORTED_TARGETS = [
  "en", "es", "de", "fr", "pt", "ar", "ru", "ja",
] as const;
export type TargetLocale = (typeof SUPPORTED_TARGETS)[number];

export const LOCALE_LABELS: Record<TargetLocale, string> = {
  en: "English",
  es: "Español",
  de: "Deutsch",
  fr: "Français",
  pt: "Português",
  ar: "العربية",
  ru: "Русский",
  ja: "日本語",
};

export interface TranslateInput {
  sourceLanguage: string; // "tr" | "en" | ...
  text: {
    title: string | null;
    hook: string | null;
    caption: string | null;
    hashtags: string[];
    /** Optional subtitle plaintext */
    subtitle?: string | null;
  };
  targets: TargetLocale[];
}

export interface TranslateOutput {
  locale: TargetLocale;
  title: string;
  hook: string;
  caption: string;
  hashtags: string[];
  subtitle: string;
}

function buildPrompt(input: TranslateInput, target: TargetLocale): string {
  return `Sen profesyonel bir sosyal medya yerelleştirme uzmanısın. Aşağıdaki içeriği ${LOCALE_LABELS[target]}'ye çevir. KURALLAR:
- "Sözcük sözcük" çeviri YAPMA — kültüre adapte et, hedef dilde doğal aksın
- Hashtag'leri çevir AMA marka isimlerini ve kısaltmaları olduğu gibi bırak
- Caption'un viral / click-bait tonunu KORU (her dilin kendi click-bait normları farklıdır)
- Hook'un emoji'sini değiştirme
- Sadece JSON döndür, başka hiçbir şey yazma.

Çevrilecek içerik:
${JSON.stringify(input.text, null, 2)}

ÇIKTI ŞABLONU:
{
  "title": "...",
  "hook": "...",
  "caption": "...",
  "hashtags": ["...", "..."],
  "subtitle": "..."
}`;
}

function safeParse(raw: string): Record<string, unknown> | null {
  try {
    return JSON.parse(
      raw
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "")
        .trim()
    );
  } catch {
    return null;
  }
}

/**
 * Translate `input.text` into each requested target. Calls OpenAI once per
 * target in parallel; if any fails, that locale is omitted from the result
 * (rest still returns).
 */
export async function translateContent(
  input: TranslateInput
): Promise<TranslateOutput[]> {
  if (input.targets.length === 0) return [];

  const tasks = input.targets.map(async (target) => {
    try {
      const completion = await openai().chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "Sen JSON döndürür, başka şey yazmazsın. Profesyonel sosyal medya yerelleştirme uzmanı.",
          },
          { role: "user", content: buildPrompt(input, target) },
        ],
        temperature: 0.4,
        max_tokens: 1200,
        response_format: { type: "json_object" },
      });
      const raw = completion.choices[0]?.message?.content?.trim() ?? "{}";
      const parsed = safeParse(raw);
      if (!parsed) {
        log.warn("translate.parse_failed", { target });
        return null;
      }
      const out: TranslateOutput = {
        locale: target,
        title: typeof parsed.title === "string" ? parsed.title.slice(0, 200) : "",
        hook: typeof parsed.hook === "string" ? parsed.hook.slice(0, 300) : "",
        caption:
          typeof parsed.caption === "string"
            ? parsed.caption.slice(0, 2000)
            : "",
        hashtags: Array.isArray(parsed.hashtags)
          ? (parsed.hashtags as unknown[])
              .filter((h): h is string => typeof h === "string")
              .slice(0, 15)
          : [],
        subtitle:
          typeof parsed.subtitle === "string"
            ? parsed.subtitle.slice(0, 8000)
            : "",
      };
      return out;
    } catch (err) {
      log.warn("translate.openai_failed", {
        target,
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  });

  const results = await Promise.all(tasks);
  return results.filter((r): r is TranslateOutput => r !== null);
}
