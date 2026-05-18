# ClipForge — UX Yol Haritası (Kullanıcı Notları)

Bu dosya, Ali'nin "sonra yapacağım" ve "geniş UX kasacağım" dediği maddeleri biriktirir. Otonom geliştirmede önce tek tek kapatırız.

## Şu an açık beklenen kullanıcı aksiyonları

- [ ] `pip install mediapipe opencv-python-headless numpy` (Smart Reframe Python detector)
- [ ] `npx tsx scripts/grant-me-everything.ts` (AGENCY plan + 99999 kredi)
- [ ] Worker fresh restart: `cd worker && npm run dev`
- [ ] `localStorage.removeItem('clipforge:onboarded:v1')` → dashboard'da onboarding tekrar gör
- [ ] `TEST_GUIDE.md` checklist'ini sırayla geç, fail eden bölümleri Claude'a bildir

## Ali'nin "geniş UX" planı için bilet kuyruğu

> Otonom geliştirmede önceliklendireceğimiz — Ali "sonra yaparım" dedikçe buraya ekleyeceğim.

### UI/UX iyileştirmeleri
- [ ] **Tema seçici** (light/dark/system)
- [ ] **Mobile bottom nav** (sidebar yerine mobilde alt tab bar)
- [ ] **Toast/notification sistemi** — global hook + provider
- [ ] **Loading skeleton'lar** — dashboard ilk açılışta
- [x] ~~**Command palette** (Cmd+K)~~ — DONE (oturum 4)
- [ ] **Empty state'lerin tek tek polish'i** — analytics, settings vb.
- [ ] **Dashboard widget'larını kullanıcı özelleştirsin** — drag-drop, gizle/göster
- [ ] **Project list saved views** — "favori filtreler" kaydet
- [ ] **Project favorites/pin** — bookmark

### Marketing / public-facing
- [ ] **Demo video** — landing page hero
- [ ] **Customer logos / testimonials** strip
- [ ] **Pricing page comparison tablosu** (sektör rakipleri vs ClipForge)
- [ ] **Blog/SEO sayfaları** (Türkçe içerik üretici rehberleri)
- [ ] **"Müşterilerin viral olan klipleri" galerisi** — sosyal kanıt
- [ ] **İletişim formu / Discord/WhatsApp grubu**

### Yenilikçi / "trend olcak" özellikler
- [ ] **Brand Kit** (logo + accent color + custom font watermark'ta)
- [ ] **Team workspace** (multi-user, ajans için)
- [ ] **Approval workflow** (client'a preview, onay/red, comment per clip)
- [ ] **Multi-aspect render** (9:16 + 1:1 + 16:9 paralel)
- [ ] **Speaker diarization** (Whisper destekli, isim ata)
- [ ] **AI music suggestion** (TR TikTok trending track per clip)
- [ ] **B-roll AI öneri** (transcript'e göre stock video link)
- [ ] **Auto-thumbnail with text** (başlık + viral skor gömülü)
- [ ] **Scheduled social posting** (Buffer/Hootsuite tarzı entegre)
- [ ] **Performance tracking** (gerçek view sayıları çekme, OAuth ile)
- [ ] **Voice clone dub** (klibi farklı dilde, kendi sesinle)

### Backend/infra
- [ ] **SSE / Supabase Realtime** — 3sn polling'i kaldır
- [ ] **Smart Crop v2** — per-frame dynamic FFmpeg
- [ ] **`middleware.ts` → `proxy.ts`** (Next 16 deprecation)
- [ ] **Sentry full wire**
- [ ] **Rate limiting endpoint wire**
- [ ] **Türk trend hashtag — gerçek scraping** (şu an curated dictionary)

### Pazarlama / iş geliştirme
- [ ] **Influencer pilot programı** (5-10 mikro-influencer'a free PRO + feedback)
- [ ] **Ajans demo paketi** (1 sayfa PDF + screencast video)
- [ ] **Affiliate / referral programı** (ajans %20 komisyon vb.)
- [ ] **TÜGİAD / TOBB içerik üretici dernekleri ile ortaklık**

---

## Notlandırma kuralı

Ali "sonra yapacağım", "şunu da ekleriz", "geniş UX kasıcam" gibi cümleler kurarsa → buraya bullet'lı ekle ve **devam et**. Bu dosya canlı tutulacak.

Son güncelleme: otonom oturum 7

## Otonom oturum 7'de eklenenler (test edilecekler)

- ✅ **/demo public AI page** — `/demo` URL, login yok. POST `/api/demo/generate` rate-limited (5 / 10 dakika / IP)
- ✅ **AI Chat → Video Range Edit** — `adjustClipRange(newStart, newEnd)` tool. Worker: `recutClipQueue` → `worker/jobs/recutClip.ts` → FFmpeg re-cut, R2 overwrite, DB update
- ✅ **Worker recut-clip queue registered** — `worker/queues.ts` + `worker/index.ts` (9 worker toplam)
- ✅ **AIChat quick prompts updated** — "Son 3 saniyeyi at", "Başını 2 saniye kısalt" eklendi
- ✅ **TEST_GUIDE'a yeni bölümler:** 0a (public demo), 4.9 (range edit detay), rakip tablosu +2 satır, mesajlar #15-16

## Otonom oturum 6'da eklenenler

- ✅ **STRATEGY.md** — 8 bölüm: rakip analizi (Opus 5M user, $215M değerleme), TR pazar boyutu ($86M TAM), yatırım yol haritası (4 faz), 3 yepyeni teknoloji ar-ge alanı, $50K dağılım önerisi, mindset framework, 30 günlük yol haritası
- ✅ **AI Yönetmen / Serial Mode** — `/api/projects/[id]/serial` + SerialModePanel UI

## Otonom oturum 5'te eklenenler (test edilecekler)

- ✅ **AI Chat Editor** — `/api/clips/[id]/chat` (GPT-4o tool calling) + AIChat drawer UI
  - Tool surface: editCaption, editHook, addHashtags, removeHashtags, replaceHashtags, applyAutoEmoji, applyTrendHashtags
  - Tek mesajda çoklu aksiyon desteği
  - 5 hızlı komut chip'i, Türkçe input
- ✅ **Help/SSS sayfası** — `/help` — 4 step pipeline + 8 feature + 12 SSS + CTA
- ✅ **Sidebar Yardım linki** + CommandPalette'e "Yardım & SSS" komutu
- ✅ **Dashboard QuickActions widget** — 4 gradient kart (Yeni Proje / Tüm Projeler / Analitik / Yardım)
- ✅ **Dashboard TipsCarousel** — 8 ipucu rotasyon (8 sn auto, manual nav)

## Otonom oturum 4'te eklenenler

- ✅ **Quote poster generator** — `/api/clips/[id]/poster` → 1080×1080 PNG
- ✅ **ShareMenu popover** — link kopyala / poster indir / X intent / WhatsApp intent
- ✅ **AI Viral Analiz paneli** — `/api/clips/[id]/insights` (GPT-4o-mini) + InsightsPanel UI
- ✅ **Quick Start şablonları** — /new sayfası, 6 preset
- ✅ **Cmd+K Command Palette** — global keyboard navigation

## Ali'nin "sonra yapacağım" fikirleri (bilet kuyruğu)

### AI Chat Editor genişletmesi (Ali'nin orijinal vizyonu)
- [ ] **Video range edit** — "Bu klibi 5-15 saniye arası yap" → AI startTime/endTime ayarlar, worker re-cut
- [ ] **AI sub-clip oluştur** — "Bunun 3-7. saniyesinden ayrı klip yap" → yeni Clip row
- [ ] **AI duplicate** — "Bu klibin İngilizce versiyonu" → duplicate + translate
- [ ] **AI bulk** — "Tüm kliplerimde caption'ları podcast tonuna çevir" → multi-clip chat
- [ ] **AI memory** — kullanıcının tarzını öğren, sonraki kliplerde otomatik uygula

## Otonom oturum 3'te eklenenler

- ✅ Auto-emoji caption enhancer (GPT-4o-mini)
- ✅ Live subtitle preview (frontend mock)
- ✅ Hook A/B/C variants (PlatformTabs picker + reorder API)
- ✅ Branded OG image generator (`/share/[clipId]/opengraph-image`)
