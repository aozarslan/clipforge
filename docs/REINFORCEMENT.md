# ClipForge — Reinforcement System Vizyonu

> Bu doküman ClipForge'un **kendi kendine iyileşen AI ürünü** olma yol haritasıdır. Sistemin nasıl bir "AI modeli gibi" davranacağını ve rakipler kopyalayamayacağı bir moat kuracağını anlatır.

---

## 1. Neden reinforcement?

Klipleme sektöründe rakiplerin tamamı **statik AI** kullanıyor:
- OpenAI / Anthropic API'sine prompt atıp dönen sonucu kullanıyorlar
- Kullanıcı feedback'i toplanmıyor, model gelişmiyor
- "AI saçma seçim yaptı" → kullanıcı baktığı klibi silip yenisini çekiyor, AI öğrenmiyor

ClipForge'da **veri akışını biz topluyoruz**. Her kullanıcı eylemi (paylaşım, silme, yeniden üretme, beğenme, düzenleme) AI için bir öğrenme sinyali. 6-12 ay sonra:

- Kürate edilmiş **Türk sosyal medya viral mekaniği** dataset'i
- Hangi hook pattern'inin TR audience'ta çalıştığını **biz biliyoruz**
- Hangi caption tonunun paylaşım oranı yüksek olduğunu **biz biliyoruz**
- Hangi viral skor aralığının gerçekten paylaşıma dönüştüğünü **biz biliyoruz**

Bu, kopyalanamaz bir moat. Opus Clip Türkiye'ye odaklanmak istese bile yıllar süren veri toplama gerekir.

---

## 2. Sinyal tipleri (3 katman)

### A) Passive — kullanıcı haberi olmadan biriken sinyaller

| Sinyal | Anlamı | Ağırlık |
|--------|--------|---------|
| `clip_viewed` | Klip kartına bakıldı (impression) | +1 |
| `clip_played` | Video başlat | +2 |
| `clip_downloaded` | MP4 indirildi (kullanıcı klibi sevdi) | +5 |
| `clip_shared_*` | Herhangi bir kanaldan paylaşıldı | +10 |
| `clip_regenerated` | Yeniden ürettir → AI ilk halini beğenmedi | -3 |
| `clip_deleted` | Silindi → AI tamamen yanlış seçim yaptı | -10 |
| `ai_chat_message` | AI Chat ile düzenledi → tweak gerekti | -1 |

**Otomatik aggregate**: `lib/telemetry.ts` → `getClipEngagement()` her clip için skor hesaplar. Bu skor, AI'ın **kendi viral skoruna karşı kalibrasyon** sinyalidir.

### B) Active — kullanıcının açıkça verdiği sinyal

**ClipFeedback** widget'ı (yeni). Her clip kartında 👍 👎. Negatif oyda reason chip:
- Hook zayıf
- Konudan uzak
- Crop kötü
- Dil yanlış
- Caption ucuz
- Hashtag uyumsuz

**Endpoint**: `POST /api/clips/[id]/feedback` → UsageLog `clip_feedback`. Idempotent (kullanıcı oyunu değiştirebilir).

**Pozitif feedback**: AI bu pattern'i tekrar üretsin
**Negatif feedback**: AI bu pattern'i azaltsın (özellikle `reason` ile birlikte → fine-tune dataset)

### C) Ground truth — gerçek dünya performansı (gelecek)

En değerli sinyal: kullanıcının paylaştığı klibin TikTok/Reels'te gerçekten kaç görüntülenme aldığı.

**Faz 2 entegrasyonları** (sırayla):
1. **Manuel girdi**: kullanıcı "bu klip 50K görüntülenme aldı" yazsın
2. **Yarı-otomatik**: ekran görüntüsü yükle → OCR ile view count çek
3. **Tam otomatik**: TikTok/Instagram OAuth bağla → analytics çek

Ground truth elde olunca:
- AI viral skor → gerçek view korelasyonu hesapla
- Eğer korelasyon düşükse → prompt rewrite
- En yüksek view alan klipler → "few-shot examples" olarak yeni promp'a inject

---

## 3. Mimari (3 katman)

```
┌─────────────────────────────────────────────────────────────┐
│  KULLANICI ETKİLEŞİMİ                                       │
│  Görüntüleme · Paylaşım · Silme · Feedback · Edit · Regen   │
└─────────────────┬───────────────────────────────────────────┘
                  │ track()
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  SİNYAL TOPLAMA (Telemetry Layer)                           │
│  • lib/telemetry.ts (server)                                │
│  • lib/track-client.ts (browser)                            │
│  • /api/telemetry/track (sink)                              │
│  → UsageLog tablosu (Postgres, JSON metadata)               │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  AGGREGATION (Memetic Engine)                               │
│  • aggregateSignals() — event counts, time series           │
│  • getClipEngagement() — per-clip score                     │
│  • /api/admin/signals — dashboard                           │
│  → /diagnostics admin panel                                 │
└─────────────────┬───────────────────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────────────────┐
│  LEARNING LOOP (henüz başlangıç aşamasında)                 │
│  v0: Prompt tweak'leri manuel                               │
│  v1: A/B prompt testing (hafta sonu eval cron)              │
│  v2: Few-shot inject (top performers'ı prompt'a koy)        │
│  v3: Fine-tuning dataset üretimi (OpenAI fine-tune API)     │
│  v4: Custom model (Llama 3 → Türk sosyal medya fine-tune)   │
└─────────────────────────────────────────────────────────────┘
```

---

## 4. Şu an nerede?

✅ **v0 yapıldı:**
- Telemetri altyapısı (`lib/telemetry.ts`, `track-client.ts`)
- ShareMenu telemetri sinyali atıyor
- `clip_feedback` endpoint + ClipFeedback widget
- `/api/admin/signals` aggregation
- `/diagnostics` admin paneli

🟡 **Eksik (yakın gelecek):**
- AI Yönetmen / AI Chat / Hook variants gibi yeni surface'lara telemetry wire et
- Aggregate clip engagement skoru `Clip` modeline persist et (DB caching)
- AI viral skoru vs. gerçek engagement skoru korelasyon raporu (`/diagnostics` extension)

❌ **Yapılacak (faz 2):**
- Prompt versioning system (`prompts/` klasörü, semantic versioning)
- A/B test framework — aynı clip'i 2 farklı prompt'la üretip dağıt, performance'ı karşılaştır
- TikTok/Instagram analytics OAuth integration
- Fine-tune dataset export script (top performer clips → JSONL)

---

## 5. Yapay zeka modeli olarak davranma — net davranışsal değişiklikler

### Bugün
```
User → ClipForge → OpenAI → Sonuç
                      ↑
                  Statik prompt
```

### 6 ay sonra (hedef)
```
User → ClipForge → Dinamik prompt seçici
                      ↓                  ↑
                   OpenAI               Geçmiş başarı sinyalleri
                      ↓
                   Sonuç → User feedback → Prompt güncellemesi
                                        ↑
                              (gece otomatik eval cron)
```

### 18 ay sonra (vizyon)
```
User → ClipForge → Custom fine-tuned model (Llama 3 → ClipForge-TR-v3)
                      ↑
              Anthropic/OpenAI'a hiç bağımlı değil
              Türk viral mekaniği biziz uzmanız
              Rakipler API tabanlı, biz model tabanlı
```

---

## 6. Maliyet & ROI

**Veri toplama (v0):** Sıfır ek maliyet — UsageLog zaten var, telemetry endpoint ucuz.

**A/B prompt testing (v1):** OpenAI çağrı sayısı %20 artar (her clip için bazen 2 varyant). Pay-as-you-go'da +%20 = ~$5-10/ay dev için.

**Fine-tuning (v3):** OpenAI fine-tune ~$30-50 / model. Aylık 1 yeni model = $50/ay. Ama prompt token sayısı düşer (few-shot examples'a gerek kalmaz), genel maliyet **düşer**.

**Custom model (v4):** Llama 3 fine-tune Replicate/Together'da $200-500. Inference cost ~10x daha ucuz. Aylık $200 ile $2K user serve edilir.

---

## 7. Yatırımcı / pazarlama mesajı

> "ClipForge sadece bir klipleme aracı değil — **Türk sosyal medya viral mekaniğinin AI modelini eğitiyor**. Her kullanıcı etkileşimi modeli geliştiriyor, rakipler bizim 6-12 aylık veri avantajımızı kapatamaz."

Bu cümle pitch deck'inde 1 slide.

---

## 8. Sıradaki adımlar (yakın iş)

- [ ] `clip_feedback` event'ini `/diagnostics` admin panele bar chart olarak ekle
- [ ] AI Chat / Hook variants gibi diğer AI surface'lara `track()` çağrıları ekle
- [ ] `Clip` modeline `engagementScore Int @default(0)` kolonu ekle (cache, daily cron rebuild)
- [ ] `/api/admin/correlations` endpoint — AI viral skor vs. user feedback korelasyonu
- [ ] Prompt versioning: `lib/prompts/hookGen.ts` v1, v2 export — endpoint hangi v'yi kullandığını telemetry'ye yazsın

Son güncelleme: oturum 9 (reinforcement v0 shipped)
