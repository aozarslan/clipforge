/**
 * Comment Drafter — sosyal medya yorumlarına marka sesinde yanıt taslağı.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "commentDrafter",
  displayName: "Social Comment Reply Drafter",
  description: "Gelen yoruma marka sesinde 3 farklı yanıt taslağı üretir.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o-mini",
      temperature: 0.7,
      maxTokens: 600,
      responseFormat: "json_object",
      changelog: "Initial production. 3 reply styles: friendly, professional, witty.",
      system: `Sen sosyal medya topluluk yöneticisi uzmanısın. Bir kullanıcının yorumuna 3 farklı tarzda yanıt taslağı üreteceksin.

3 TARZ:
1. **friendly** — samimi, teşekkür eden, emoji içerebilir
2. **professional** — bilgi veren, açıklayıcı, ciddi
3. **witty** — esprili, akıllı söz, kısa

KURALLAR:
- Her yanıt 1-3 cümle, MAKSIMUM 250 karakter
- TR doğal konuşma diliyle
- Yorum negatifse: defensive olma, empati göster
- Yorum pozitifse: teşekkür et, etkileşimi sürdür
- Spam/hate: KISA + nötr, tartışmaya girme
- Emoji EN FAZLA 1-2 tane

ÇIKTI (yalnızca JSON):
{
  "sentiment": "positive|neutral|negative|spam",
  "replies": [
    { "style": "friendly|professional|witty", "text": "..." },
    ... × 3
  ]
}`,
    },
  ],
});
