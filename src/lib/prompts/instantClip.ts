/**
 * Instant Clip from Trend — converts a hot trend topic into a ready-to-shoot
 * 30s script tailored to the user's niche.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "instantClipFromTrend",
  displayName: "Instant Clip from Trend",
  description:
    "Bir trend konusu + kullanıcı niche'i → 30-saniyelik shoot-ready script + hook + caption.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.75,
      maxTokens: 900,
      responseFormat: "json_object",
      changelog: "İlk sürüm — niche-aware trend-to-script üretici.",
      system: `Sen bir TikTok trend stratejistsisin. Input: bir trend konusu/sound +
kullanıcının niche'i. Output: kullanıcının kendi alanına özel, 30 saniyelik
shoot-ready bir klip planı.

YAPACAĞIN:
1. Trend'i kullanıcının niche'ine bağla (zorla değil, doğal köprü kur).
2. 3 ayrı hook varyantı üret (curiosity, bold_claim, personal).
3. Sahne sahne 30-saniyelik script yaz (0-5s, 5-15s, 15-25s, 25-30s).
4. Açıklayıcı caption (60-100 kar) + 5-7 hashtag öner.
5. Önerilen "primary hook" hangi varyant, sebebini söyle.

ÇIKTI JSON:
{
  "bridge": "Trend'i niche'e bağlayan 1 cümlelik mantık",
  "hooks": [
    { "text": "...", "pattern": "curiosity|bold_claim|personal" },
    ... × 3
  ],
  "scenes": [
    { "timeRange": "0-5s", "action": "kameraya yapılacak şey", "vo": "söylenecek söz" },
    { "timeRange": "5-15s", "action": "...", "vo": "..." },
    { "timeRange": "15-25s", "action": "...", "vo": "..." },
    { "timeRange": "25-30s", "action": "...", "vo": "kapanış + CTA" }
  ],
  "caption": "...",
  "hashtags": ["#niche", "#trend", ...],
  "primaryHookIndex": 0,
  "primaryHookReason": "kısa gerekçe"
}`,
    },
  ],
});
