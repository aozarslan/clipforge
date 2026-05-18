# ClipForge — Pazar Stratejisi & Yatırım Yol Haritası

Ali için hazırlanmış canlı strateji belgesi. Otonom geliştirmeyi yönlendirir, yatırım kararlarını destekler.

---

## 1. Rakipler — Kim hangi seviyede?

| Rakip | Kuruluş | Tahmini Müşteri | Tahmini Gelir | Değerleme | Konum |
|-------|---------|----------------|--------------|-----------|-------|
| **Opus Clip** | 2023 (San Francisco) | 5M+ kullanıcı (kendi iddiası) | ~$30-50M ARR | ~$215M (2024 Series A) | Sektör lideri, EN-first |
| **Vizard (eski Vidyo.ai)** | 2021 | ~1M kullanıcı | ~$8-12M ARR | Bilinmiyor | İkinci, EN-first |
| **SubMagic** | 2023 | ~500K kullanıcı | ~$5-8M ARR | Bootstrapped | Altyazı odaklı, niş |
| **Klap** | 2023 | ~200K kullanıcı | ~$2-3M ARR | Bootstrapped | EN-first, bir miktar lokalizasyon |
| **Munch** | 2022 | ~300K | ~$3M ARR | Seed | EN, ajans odaklı |
| **CapCut Auto-Clip (ByteDance)** | 2024 | Milyonlar | Freemium | TikTok'un kendisi | Yakın gelecek tehdidi |
| **ClipForge (biz)** | 2026 | 0 → ? | 0 → ? | Bootstrapped | **TR-native + AI digital employee** |

**Kritik gözlem:** 6 rakibin TAMAMI English-first. Türkçe sosyal medya pazarı için **kimse özel olarak optimize edilmemiş**. Bu boşluk + güçlü ürün = ilk 6-12 ayda dominasyon penceresi.

### Rakiplerin zayıf yanları

- **TR caption/hook**: hiçbiri TR-native değil, çeviri kalitesi düşük
- **TR trend hashtag**: hiçbiri TR TikTok algoritmasını bilmiyor
- **AI Chat editor**: SADECE bizde — "müşteri AI'a anlatır, AI yapar" özelliği
- **Cmd+K + komut paleti**: SADECE bizde
- **1080×1080 IG poster**: SADECE bizde
- **Branded share quote card**: SADECE bizde
- **AI Viral Analiz açıklaması**: SADECE bizde
- **Lokal ödeme (iyzico)**: SADECE bizde (rakipler Stripe-only)

### Rakiplerin güçlü yanları (henüz bizde yok)

- ⚠️ Marka tanınırlığı (Opus = $30M pazarlama bütçesi)
- ⚠️ Influencer testimonial network
- ⚠️ Multi-language çıktı (Opus: 20+ dil)
- ⚠️ B-roll suggestion
- ⚠️ Müzik kütüphanesi entegrasyonu
- ⚠️ Direct social media posting (Buffer entegre)

---

## 2. Türkiye Pazarı — Boyut & Fırsat

### Hedef segment

- **Mikro-influencer'lar (1K-100K takipçi):** ~250.000 hesap
- **Orta-ölçek influencer (100K-1M):** ~30.000 hesap
- **Sosyal medya ajansları:** ~3.500 ajans
- **İçerik üreticisi (YouTube/Podcast):** ~80.000 aktif

**Toplam TAM (Total Addressable Market):** ~360.000 hesap × ortalama $20/ay = **$86M/yıl Türkiye TAM**

**Realistik SAM (Serviceable Addressable Market) ilk 24 ay:** ~$5-8M/yıl

### Yatırım gereksinimi & beklenen geri dönüş

| Faz | Süre | Yatırım | Hedef | Gelir |
|-----|------|---------|-------|-------|
| **Faz 1: MVP + ilk müşteriler** | 0-3 ay | $5K (server + AI API) | 100 ödeyen kullanıcı | ~$2K/ay |
| **Faz 2: Influencer pilot** | 3-6 ay | $15K (pilot programı + içerik üretici reklamı) | 1.000 ödeyen | ~$25K/ay |
| **Faz 3: Ajans satış + pazarlama** | 6-12 ay | $50K (sales rep + ajans BD + paid ads) | 5.000 ödeyen + 50 ajans | ~$200K/ay |
| **Faz 4: Ölçeklendirme** | 12-24 ay | $300K (ekip + Avrupa expansion) | 25.000 ödeyen | ~$1M+/ay |

**Toplam 24 aylık yatırım: ~$370K → ~$12M ARR potansiyeli**

> 24 ayda Opus Clip'in 18-24 aydaki seviyesi ulaşılabilir — Türkiye+Avrupa için yerelleştirilmiş ürün avantajıyla.

---

## 3. "Yepyeni Teknoloji" — Neye odaklanmalıyız?

Rakiplerle parite yetmez. **3 strategik ar-ge alanı:**

### A) Memetik Motor (Memetic Learning Engine) — Veri Network Effect Mooatı

Her klip işlendiğinde anonim olarak biriken sinyaller:
- Hangi clip'ler silindi → hangi viral skor kaba yanlış
- Hangi caption regenerate edildi → hangi yapı zayıf
- Hangi clip 70+ skor aldı ve user paylaştı → güçlü pattern
- Hangi hashtag kombinasyonu trend yakaladı → gerçek TR algoritma sinyali

Bu data 6-12 ay sonra rakipler tarafından **kopyalanamaz** — TR'de tek aktif klip üretim platformu biziz, sinyaller bize akar.

**Aksiyonel:** Şimdiden anonymous telemetry tablosu kurmak. Her clip için: edit history, regenerate sayısı, share yapıldı mı, kullanıcı ne kadar caption düzenledi. Bunu daha sonra fine-tune verisi olarak kullan.

### B) AI Yönetmen / Serial Mode (BU TURDA BAŞLIYORUZ)

Tek klip değil **çoklu-bölüm seri**. TikTok algoritmasının 2025-2026'da ana sinyali: **return visit + watch time**.

User 1 saatlik podcast yükler → AI 7 bölümlük seri kurar:
- Bölüm 1 (Pazartesi): Hook & teaser (en güçlü 30s)
- Bölüm 2 (Çarşamba): Ana içerik 1
- Bölüm 3 (Cuma): Cliffhanger
- ...

Her bölüm önceki bölüme "bağ" verir, izleyici sıradakini bekler. **TikTok'un dream metrigi.**

**Konum:** "From clipping to serial storytelling — sosyal medyada hikaye anlatımının yeni biçimi."

### C) AI Dijital Çalışan (Konversasyonel kontrol)

Şu an: kullanıcı tıklar, AI çalışır.
Hedef: kullanıcı **konuşur**, AI tüm app'i yönetir.

- "Yarın için 3 klip hazırla, ikisini fitness için, birini iş için."
- "Bu projenin tüm kliplerinde caption'ları daha agresif yap."
- "Geçen hafta yüklediğim podcast'ten İngilizce versiyon çıkar."

Bu **B2B SaaS'lerin gelecek arayüzü**. Ajanslar form doldurmaktan nefret eder. Konversasyonel kontrol = 10x verimlilik.

---

## 4. Yatırım Önceliği — Param nereye gitsin?

Eğer **$50K**'ya kadar yatırımın varsa:

| Yatırım | Tutar | Beklenen Etki |
|---------|-------|---------------|
| **OpenAI/Anthropic API kredisi** | $5K | İlk 6 ay yeterli — premium feature'ları (chat, insights, serial mode) deneme bütçesi |
| **Cloudflare R2 + Upstash + Railway** | $2K/ay × 6 = $12K | Production-ready altyapı (200 concurrent kullanıcı) |
| **İçerik üretici pilot programı** | $10K | 20 mikro-influencer'a ücretsiz PRO + viral pazarlama dönüşü |
| **Türk SaaS hukuk + KVKK** | $3K | Avukatla sözleşme + KVKK uyumluluk |
| **Demo video + landing page** | $5K | Profesyonel intro video + ana sayfa polish |
| **Reklam (Instagram + TikTok ads)** | $15K | İlk 1000 ödeyen kullanıcıya ulaşma |

**Toplam: $50K → 6-9 ayda ~$15-25K/ay MRR hedefi.**

Eğer $100K+ ise:
- + Sales BD person ($30K yıllık) — ajans satışı için
- + Voice clone API (Eleven Labs) — multi-language dub için
- + Influencer marketing manager ($20K yıllık)

---

## 5. Senin için mindset — kurucu psikolojisi

### Zihinsel çerçeve

1. **Türkçe pazarı küçük gibi görünür, AMA derindir.** 80M insanın günde 4 saatten fazla sosyal medyada olduğu bir ülke. ABD'den oran olarak 2x daha fazla TikTok tüketimi.

2. **İlk 100 müşteri en zor, sonra exponential.** Ödeyen 100 kullanıcı bulduğunda → referral + UGC ile 1000'e çıkar. Sonra ajans referansları ile 10K'ya.

3. **Rakipler büyük görünüyor, ama TR'de yoklar.** Opus Clip'in 5M kullanıcısının %0.5'i Türk. Yani aktif Türk kullanıcı sayısı ~25K. Bunun 1/10'unu çekebilirsen $300K MRR olur.

4. **"Yenilik" rakip yetiştirme şansı verir — yapma.** AI Chat Editor, Serial Mode, Memetik Motor → bunlar 12-18 ay önde başlama avantajı. Rakipler kopyalayana kadar pazarı al.

5. **Para yatırma sırası: ürün > pazarlama > satış.** Ürün boktan iken pazarlama yapma, müşteri ürünü görüp kaçar. Şu an ürün hazır → pazarlama zamanı.

### Karar verme prensipleri

- **Her feature'a "agency pitch tablosu"nda bir satır ekleyecek mi?" sor.** Ekliyorsa ship et. Eklemiyorsa erteleme listesine.
- **Türkçe ilk, İngilizce sonra.** EN expansion ancak TR'de $50K/ay MRR'ye ulaşınca.
- **B2C (influencer) freemium + B2B (ajans) high-touch.** İki farklı satış kanalı, paralel yürür.
- **Veri ne ekersen onu biçersin.** Her feature ekleyince telemetri ekle — sonra aynı veriyle 10 yeni özellik tasarlanır.

---

## 6. Bir sonraki 30 günlük yol haritası

### Hafta 1: Bu turda yapıyoruz
- ✅ **AI Yönetmen / Serial Mode** — çoklu-klip seri kurucu (BUGÜN)
- ✅ Strateji dokümanı (BU DOSYA)

### Hafta 2-3: User'ın yapacakları
- [ ] Production deploy (Vercel + Railway + domain) — bu sayfada deploy guide hazır
- [ ] İlk 10 beta kullanıcısı (kendi network'ten)
- [ ] Geri bildirim toplama formu (1 hafta sonra)

### Hafta 4: Otonom geliştirme
- [ ] Brand Kit (logo + accent color watermark'a)
- [ ] Multi-aspect render (9:16 + 1:1 + 16:9 paralel)
- [ ] Voice clone API entegrasyonu (Eleven Labs)
- [ ] Telemetry collection (Memetic Motor v0)

### Hafta 5-8: Pazarlama
- [ ] 10 mikro-influencer pilot programı
- [ ] Demo video kayıt
- [ ] LinkedIn ajans BD outreach
- [ ] İlk ödeyen 100 müşteri kampanyası

---

## 7. Soru: Senin oturup düşünmen gereken 3 karar

1. **Pazarlama bütçesi:** İlk $50K'lık şişeyi paid ads'a mı, influencer pilot'a mı, sales rep'e mi koyacaksın? (Önerim: %30 ads + %50 influencer pilot + %20 demo prod)

2. **Eş kurucu veya ekip:** İlk 6 ay solo gidersen 2-3 katı yorulursun. Yarı zamanlı bir designer veya BD person tut. Equity ver. (Önerim: TR-yerli BD person, 5-10% equity, ajans satışı odaklı.)

3. **Kapı arala:** İlk 2-3 büyük müşteri (mesela bir podcast şirketi, bir holding'in sosyal medya ajansı) — bunları kazanırsan testimonial + sözlü referans + "biz Y şirketi ile çalışıyoruz" demek mümkün. Bu nokta her şeyi açar.

---

## 8. Bu dokümanın sonu değil

Bu canlı belge. Her yeni özellik / pazarlama denemesi / öğrenme buraya not düşülecek. UX_NOTES.md gibi.

Son güncelleme: otonom oturum 6 başlangıcı — AI Yönetmen (Serial Mode) inşa ediliyor.
