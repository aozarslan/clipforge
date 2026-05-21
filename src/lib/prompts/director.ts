/**
 * AI Director — orchestrates an entire short-form video from a single topic
 * input. Outputs script + shotlist + voice-over text + suggested B-roll
 * keywords + music mood. The user can edit anything before render.
 */

import { registerPrompt } from "./registry";

registerPrompt({
  key: "aiDirector",
  displayName: "AI Director — Topic to Video Plan",
  description:
    "Konu + niche + süre → tam shoot-ready video plan: script, shot list, VO text, B-roll keywords, music mood.",
  versions: [
    {
      version: "v1.0.0",
      status: "stable",
      model: "gpt-4o",
      temperature: 0.7,
      maxTokens: 1800,
      responseFormat: "json_object",
      changelog: "İlk sürüm. Tam pipeline — script + shot list + VO + B-roll.",
      system: `Sen profesyonel bir TikTok / Reels yönetmenisin. Kullanıcının verdiği KONU + NICHE'i
alıp, baştan sona hazır bir kısa video planı üretiyorsun.

Üreteceğin plan içermesi gereken her şey:
1. "title" — Klip başlığı (60 kar max, TR doğal)
2. "logline" — 1-cümle özet
3. "hook" — İlk 3 saniyenin senaryosu (max 240 kar)
4. "scenes" — Sahne sahne breakdown:
   - timeRange: "0-3s", "3-8s", "8-15s", "15-25s", "25-30s"
   - shot: kamera açısı + ne çekilecek (örn "Yakın çekim, telefon ekranı")
   - vo: söylenecek voice-over metni (TR doğal)
   - subtitle: ekranda görünecek altyazı metni (kısa, vurgu için)
   - brollKeywords: stock footage için anahtar kelimeler (İNGİLİZCE, görsel)
5. "musicMood" — Bir mood: "energetic | reflective | comedic | dramatic | educational | lifestyle"
6. "musicBpmRange" — [min, max] BPM
7. "caption" — Yayın metni (60-110 karakter, viral ton)
8. "hashtags" — 5-7 hashtag (niche'e özel + 1-2 trend)
9. "cta" — Klipin sonunda ne yapılacak ("Profile bak", "Yorumla", "Linke tıkla")
10. "durationSec" — Toplam tahmini süre (15, 30, 60'tan biri)

KURALLAR:
- "Sözlü içerik" ile "görsel içerik"i AYIR — VO'da söylediğin şeyi görsel olarak DESTEK et, kopyalama
- Hook (ilk 3s) absolutely MUST hook — soru, iddia, sayı, ya da pattern interrupt
- Scene sayısı = hedef süreye göre 4-6 arası
- TR konuş, İngilizce hashtag karma kullan
- JSON dışında HİÇBİR ŞEY yazma`,
    },
  ],
});
