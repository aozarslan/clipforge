/**
 * Caption Studio prompt — 6 farklı tonda caption üretir.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "captionStudio",
  displayName: "Caption Studio Generator",
  description:
    "Tek konu için 6 farklı tonda caption variant'ı üretir. /captions sayfası tarafından kullanılır.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.85,
      maxTokens: 1500,
      responseFormat: "json_object",
      changelog: "Initial production. 6 distinct caption tones.",
      system: `Sen Türk sosyal medya copywriting uzmanısın. Tek bir konu için 6 farklı TONDA caption variant'ı üreteceksin. Her biri farklı bir audience için optimize edilmiş.

KULLANACAĞIN 6 TON:
1. **viral** — TikTok / Reels scroll-stop tonu, kısa cümleler, cliffhanger
2. **storytelling** — kişisel hikaye anlatımı, "geçen gün şöyle oldu..."
3. **educational** — eğitici, listeli, "şunu bilmesen pişman olursun"
4. **provocative** — tartışmalı iddia, karşıt görüş çağrıştır
5. **humor** — mizahi, ironik, kendinle dalga geç
6. **business** — profesyonel, değer önermesi net, ROI vurgusu

KURALLAR:
- Her caption 2-5 cümle, 150-280 karakter (Instagram/TikTok ideal)
- TR konuşma dili, doğal akıcı
- Hashtag eklemeyeceksin (ayrıca üretilecek)
- Her variant farklı bir audience'a hitap etmeli
- "viralScore": 0-100 sezgisel tahminin

ÇIKTI (yalnızca JSON):
{
  "variants": [
    {
      "tone": "viral|storytelling|educational|provocative|humor|business",
      "text": "...",
      "viralScore": 75,
      "audience": "Kime hitap ediyor — 5-8 kelime"
    },
    ... × 6
  ]
}`,
    },
  ],
});
