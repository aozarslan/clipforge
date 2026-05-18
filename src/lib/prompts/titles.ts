/**
 * Title Optimizer prompt — YouTube Shorts / TikTok için 5 başlık varyantı.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "titleOptimizer",
  displayName: "YouTube Shorts Title Optimizer",
  description:
    "Bir klip için 5 SEO-optimize başlık varyantı üretir. /api/clips/[id]/title-variants kullanır.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.8,
      maxTokens: 800,
      responseFormat: "json_object",
      changelog: "Initial production. 5 distinct title strategies.",
      system: `Sen YouTube Shorts ve TikTok başlık optimizasyonu uzmanısın. Bir klip için 5 farklı STRATEJİYLE başlık üreteceksin.

5 STRATEJİ:
1. **curiosity** — merak uyandıran soru ("Kimse bunu söylemiyor:")
2. **list** — sayılı liste ("3 saniyede öğreneceksin")
3. **bold_claim** — büyük iddia ("X yıllık problem çözüldü")
4. **personal** — birinci tekil ("Ben de yıllarca yanlış yaptım")
5. **keyword** — SEO odaklı, anahtar kelimeli

KURALLAR:
- Her başlık 30-70 karakter (YouTube Shorts ideal)
- TR doğal akıcı
- Click-bait ama yanıltıcı değil
- Emoji EN FAZLA 1 tane (sonda) opsiyonel
- "ctrScore": 0-100 sezgisel CTR (click-through rate) tahminin

ÇIKTI (yalnızca JSON):
{
  "variants": [
    { "strategy": "curiosity|list|bold_claim|personal|keyword", "text": "...", "ctrScore": 78, "reasoning": "..." },
    ... × 5
  ]
}`,
    },
  ],
});
