# ClipForge — Test Kılavuzu

Bu kılavuz, son üç otonom oturumda geliştirilen özelliklerin son kullanıcı tarafından doğrulanması içindir. Hızlı checklist + detaylı senaryo formatında.

> **Toplam yeni özellik:** 45 (frontend, API endpoint, UX iyileştirmesi)
>
> **Son oturum yenileri (yenilikçi, rakipte yok):** **`/scripts` AI Senaryo Yazarı** (boş konudan içerik üretir), **`/trends` Trend Radar** (kürate TR sosyal medya trendleri)
>
> **Önceki:** `/discover` public viral wall, `/diagnostics` admin paneli, `/inbox` bildirim merkezi, Toast sistemi, errorResponse bug fix, worker rate-limit guard, `/api/health`, AI Yönetmen / Serial Mode
>
> **Bir önceki oturum:** AI Chat Editor (dijital çalışan), Help/SSS sayfası, Dashboard QuickActions, TipsCarousel, sidebar Yardım
>
> **Önceki:** Quote poster, ShareMenu, AI Viral Analiz, Quick Start şablonları, Cmd+K Palet
>
> **Önceki oturum yenileri:** Auto-emoji caption, Live subtitle preview, Hook A/B/C variants, Branded OG image card

---

## 0a. Public AI Demo (yeni — kayıt gerekmez)

`/demo` URL'sini incognito tabda aç. **Login YOK.**

| Adım | Beklenen |
|------|----------|
| Sayfa açılır | "30 saniyede viral içerik üret" hero + kategori chip'leri |
| Kategori seç (Podcast/Komedi/Fitness vb.) | Kart violet highlight |
| "Örnek metin doldur" tıkla | Kategoriye uygun TR örnek metin gelir |
| Üret tıkla | 2-5 sn AI çalışır, sonuç kartları açılır |
| Hook + Caption + Emoji versiyonu + Hashtag | 4 ayrı kart, her biri kopyala butonlu |
| 6+ deneme yap (rate limit) | 429 — "Çok fazla istek, 10 dakika bekle" |
| Alt CTA "Ücretsiz başla" | `/signup`'a yönlendirir |

> **Pazarlama amacı:** Kayıt friction olmadan AI'ı dener → sosyal medya'da paylaşılır → viral lead-gen. Ana sayfa hero'sundan link verilebilir.

## 0. Ön Kontrol — Servisler

```bash
# 1. Worker'ı başlat (Python detector + ffmpeg gerekli)
cd worker
pip install mediapipe opencv-python-headless numpy   # ilk kez
npm run dev

# 2. Yeni terminal: web'i başlat
npm run dev

# 3. Yeni terminal: smoke test (env + servis sağlık kontrolü)
npm run smoke
```

`npm run smoke` çıktısında **TÜM** satırlar yeşil olmalı. Kırmızı varsa o servisi düzelt önce.

### Hesabı AGENCY yap (test krediler için)

```bash
npx tsx scripts/grant-me-everything.ts
```

`AGENCY plan, 99999 credits` görmelisin.

---

## 1. Yeni Proje Akışı

### 1.1 YouTube linki ile

| Adım | Beklenen |
|------|----------|
| `/new` git → YouTube URL yapıştır | URL inputu validate eder |
| **Dil seç:** 🇹🇷 / 🇬🇧 / 🌐 | 3 button seçilebilir |
| **Subtitle stili seç:** TikTok / Kalın / Minimal / Yok | 4 button seçilebilir |
| "İçe Aktar" tıkla | `/project/[id]` sayfasına yönlendirir, status `QUEUED` |
| Bekle ~3-5 dk | Progress stage'leri görsel ilerler |

**Doğrulama:**
- [ ] Stage labels değişir: Transkript → Analiz → Klip Kesim → İçerik Üretimi
- [ ] Her active stage'in altında **açıklama** görünür ("Whisper ile transkript", "GPT-4o ile viral anlar" vb.)
- [ ] **ETA** gözükür: "~3 dk kaldı" gibi, progress'e göre azalır
- [ ] Pulse dot animasyonu active step'te
- [ ] COMPLETED olunca klipler grid'de çıkar

### 1.2 Dosya yükleme ile

| Adım | Beklenen |
|------|----------|
| `/new` git → Drag & drop video | Upload başlar |
| 1-10 dosya batch | Her biri ayrı proje, tek batch ID |
| "Tümünü işle" | Hepsi parallel QUEUED |

**Doğrulama:**
- [ ] Dashboard'da "Aktif batch" section görünür, progress'leri real-time
- [ ] Tek tek COMPLETED oldukça progress %50 → %75 → %100 ilerler

---

## 2. Onboarding Modal

### 2.1 İlk kez kullanıcı senaryosu

```bash
# Browser console'da localStorage'ı temizle
localStorage.removeItem('clipforge:onboarded:v1')
```

Sonra `/dashboard`'a git.

**Doğrulama:**
- [ ] Sayfa açıldıktan ~0.4sn sonra modal kayar gelir (Framer Motion)
- [ ] "ClipForge'a hoş geldin!" başlığı + 3 step kart (Yükle / AI yakalar / İndir)
- [ ] "İlk klibimi oluştur" tıkla → `/new`'e yönlendirir, modal kapanır
- [ ] "Daha sonra" tıkla → modal kapanır, localStorage flag set olur
- [ ] **ESC** veya backdrop tıklama da kapatır

### 2.2 Yeniden gösterme (ajans demo için ideal)

| Adım | Beklenen |
|------|----------|
| `/settings` git | Scroll → "Yardım" bölümü |
| "Onboarding'i tekrar göster" tıkla | "Yönlendiriliyorsun…" + `/dashboard?onboarding=1` |
| Dashboard yüklenince | Modal otomatik açılır (proje sayısı önemli değil) |

**Doğrulama:**
- [ ] Modal kapanınca URL'den `?onboarding=1` query param temizlenir

---

## 3. Project Detail — Yeni İşlevsellik

`/project/[id]` aç (COMPLETED bir proje).

### 3.1 Inline rename

| Adım | Beklenen |
|------|----------|
| Başlığın üzerine fareyi getir | Kalem ikonu opacity 0 → 100 |
| Başlığa tıkla | Input modu açılır, otomatik select |
| Yeni başlık yaz → **Enter** | Kaydedilir, h1'e döner |
| Yeni başlık yaz → **Esc** | İptal, eski başlığa döner |
| Boş yaz → **Enter** | Reverts to old (zorunlu) |
| 120 karakter aşımı | maxLength block eder |

### 3.2 Header butonları (COMPLETED durumunda)

- [ ] **Toplu indir** dropdown — açılınca 2 seçenek (ZIP / Sadece CSV)
- [ ] **Paylaş** — tıkla → URL kopyalanır → "Kopyalandı" feedback 2sn
- [ ] (FAILED ise) Tekrar Dene + Sil butonları görünür

### 3.3 Bulk download (ZIP)

| Adım | Beklenen |
|------|----------|
| "Toplu indir" → "ZIP indir" | Browser ZIP indirir |
| ZIP'i aç | `metadata.csv` + her klip MP4 ayrı dosyada |
| MP4 isimleri | `01_baslik.mp4`, `02_baslik.mp4` …  |
| CSV'i Excel'de aç | Türkçe karakterler doğru, kolonlar: clip_id, filename, title, caption, hook, hashtags, viral_score, duration_sec, start_sec, end_sec |

### 3.4 CSV-only export

| Adım | Beklenen |
|------|----------|
| "Toplu indir" → "Sadece CSV" | `[proje]_metadata.csv` indirilir |
| Excel/Numbers'ta aç | Tüm klipler (READY olmayanlar dahil) listede |

### 3.5 Progress UX (yeni proje işlenirken)

`/project/[id]` aç, henüz işlenmemiş bir proje.

**Doğrulama:**
- [ ] Sol: ProgressTracker dikey stepper, her step'in açıklaması
- [ ] Sağ: Büyük progress yüzdesi + **dinamik ETA** ("~2 dk kaldı")
- [ ] Failed state'de kırmızı banner + error mesajı

---

## 4. ClipCard — Klip Aksiyon Bar

Bir COMPLETED projenin clip kartına bak.

### 4.1 Aksiyon bar butonları (6 adet)

Sırayla soldan sağa:
- [ ] **İndir** — MP4 indirir (browser save dialog, navigate değil)
- [ ] **Düzenle** — ContentEditor açılır, caption/hook/hashtag inline edit
- [ ] **Yeniden Üret** — regenerate kuyruğa girer, badge görünür
- [ ] **Paylaş (popover)** — tıklayınca ShareMenu açılır: 4 seçenek
  - Bağlantı kopyala → `/share/[clipId]`
  - Poster indir → 1080×1080 PNG (IG feed)
  - X'te paylaş → twitter intent yeni tabda açılır
  - WhatsApp'ta paylaş → wa.me yeni tabda
- [ ] **Trend +6** — Türkçe trend hashtag ekler, badge violet renge döner
- [ ] **Emoji (😊)** — caption'a 2-5 context-aware emoji ekler (GPT-4o-mini), badge pink renge döner

### 4.2 Trend hashtag senaryoları

| Senaryo | Beklenen |
|---------|----------|
| Komedi clip'te "Trend" | `#mizah #komedi #kahkaha #guldurusene…` eklenir |
| Spor clip'te "Trend" | `#fitness #spor #saglik #antrenman…` eklenir |
| 30+ hashtag'i olan clip'te | Buton disabled, hover'da "Hashtag limiti dolu" |
| API tek tıkla 6 yeni tag ekler | mevcutlarla deduplike eder |

> **Diferansiyasyon notu:** Rakipler (Opus, Vizard) İngilizce generic hashtag verir. Bizimki **TR TikTok'ta gerçekten trend olan** taglar — agency satışında bunu vurgula.

### 4.3 Auto-emoji senaryoları

| Senaryo | Beklenen |
|---------|----------|
| Caption: "Bugün antrenmana gittim ve harika hissettim" + "Emoji" tıkla | "Bugün antrenmana gittim 💪 ve harika hissettim 🔥" gibi |
| Caption'da zaten 3+ emoji varsa | Skip (boş işlem) — gereksiz spam yok |
| Komedi clip → "Emoji" | 😂🤣 vb. eklenir |
| Yemek clip → "Emoji" | 🍕👨‍🍳 vb. eklenir |
| API hatasında | Caption değişmez, "Emoji eklenemedi" kalmaz UI'da görünmez (mutation reset 2sn'de) |

> **Diferansiyasyon:** Rakipler 🔥🚀 spam ediyor. Bizimki içeriğe uygun, TR-aware emoji.

### 4.4 Hook A/B/C variants

> Eğer projeyi yeniden ürettiyseniz veya backend birden fazla hook üretiyorsa, ClipCard'ın hook section'ında **A / B / C** pill picker görünür.

| Adım | Beklenen |
|------|----------|
| Hook section'ında A / B / C pill'leri | Aktif olan violet (A = mevcut birincil) |
| B'ye tıkla | İçerik B hook'una geçer, "Bunu birincil yap ⭐" butonu çıkar |
| "Bunu birincil yap" tıkla | PATCH /api/clips/[id], hook reorder, B artık A oldu |
| "Tümünü Kopyala" | Seçili olan hook + caption + hashtags kopyalanır |

### 4.5 ShareMenu detay senaryosu

| Adım | Beklenen |
|------|----------|
| Paylaş butonu tıkla | Popover açılır, 4 menüItem |
| "Poster indir" tıkla | Browser save dialog, ad: `clipforge_[id]_poster.png` |
| İndirilen PNG aç | 1080x1080, gradient bg + büyük tırnak işareti + hook metni + viral skor badge + ClipForge logo |
| "X'te paylaş" tıkla | Yeni tabda twitter.com/intent/tweet, prefilled text: hook + URL |
| "WhatsApp'ta paylaş" tıkla | wa.me yeni tabda, prefilled mesaj |
| Backdrop tıkla / ESC | Popover kapanır |

> **Demo argümanı:** "Tek tıkla 4 platforma optimize paylaşım. IG feed için 1:1 poster otomatik üretilir — Canva'ya ihtiyaç yok."

### 4.6 AI Viral Analiz senaryosu (4 üstüne ek)

Bir clip kartında PlatformTabs altında **AI Viral Analizi** bar görünür (sadece status: READY iken).

| Adım | Beklenen |
|------|----------|
| Bar'a tıkla → açılır | Spinner görünür, "GPT-4o klibi analiz ediyor…" |
| 2-4 sn sonra | 3 ✅ güçlü yön + 2 ⚠️ risk + 1 💡 öneri |
| İçerik değiştir → tekrar açıp "Yeniden analiz et" | Yeni context'le re-evaluate |
| Open/Close birden çok kez | Cache yok — her açılışta fresh hesaplama (kullanıcı son edit'i görür) |

### 4.7 AI Chat Editor — Dijital Çalışan (yeni, killer feature)

Her clip kartında **"AI Editör'e konuş"** bar var. Tıklayınca sağdan chat drawer açılır.

| Adım | Beklenen |
|------|----------|
| Bar'ı tıkla | Sağdan drawer slide-in, input focuslanır |
| Hızlı komut chip'lerini gör | "Caption'a emoji ekle" / "Hook'u daha agresif yap" / "Fitness hashtag'leri ekle" vb. |
| Bir chip tıkla → mesaj olarak gönderilir | AI "düşünüyor…" bouncing dots gösterir |
| 2-4 sn sonra AI yanıtı | Bubble + altında yeşil ✓ aksiyon chip'leri ("Caption'a emoji eklendi" vb.) |
| Doğal dille tek mesajda çoklu istek: "Caption'a emoji ekle, hook'u daha agresif yap, fitness hashtag'leri ekle" | GPT-4o tool calling ile sırayla hepsini uygular, 3 ayrı aksiyon chip'i gösterir |
| Drawer'ı kapat | Clip kartı güncellenmiş içerikle yüklenir |
| ESC veya backdrop | Drawer kapanır |

> **Dijital çalışan demo argümanı:** "Editörün/asistanın yerini alıyor. Sosyal medyacı bot'a Türkçe konuşur, AI uygular. Tek mesajda 5 değişiklik yapabilir — manuel form doldurma zamanı bitti."

**Tool surface (v1):**
- editCaption, editHook
- addHashtags, removeHashtags, replaceHashtags
- applyAutoEmoji, applyTrendHashtags

> **Gelecek (UX_NOTES'ta):** video range edit ("5-15 sn arasını al"), B-roll ekleme, voice clone dub gibi advanced editör komutları.

### 4.8 AI Yönetmen / Serial Mode (yepyeni teknoloji — KILLER)

Bir COMPLETED projede `2+ klip` varsa, **CompletedView'in en üstünde** AI Yönetmen paneli çıkar.

| Adım | Beklenen |
|------|----------|
| Paneli aç (chevron tıkla) | "Hedef seç" + "Klipleri seç" + "Dizi planı oluştur" akışı görünür |
| Hedef: **Watch Time** seç | Kart violet highlight, "Return-visit yaratır, cliffhanger ağırlıklı" hint |
| Hedef: **Engagement** seç | "Yorum + paylaşım tetikler" |
| Hedef: **Discovery** seç | "Yeni izleyici çekmeye odaklı" |
| Clip grid'de 2-10 klip seç (checkmark görünür) | Sayaç güncellenir |
| "İlk 8'i seç" tıkla | 8 clip işaretlenir |
| "Dizi planı oluştur" tıkla | Gradient buton spinner ile "AI dizi planı kuruyor…" |
| 3-6 sn sonra | Gradient kart açılır: dizi başlığı + açıklama + erişim tahmini + bölüm zaman çizelgesi + hashtag stratejisi |
| Her bölüm kartı | 1-indexed numara, posting günü (Pzt/Çar/Cum vb.), bridge intro, AI gerekçesi |
| "Tüm planı kopyala" | Format edilmiş metin (dizi başlığı + bölümler + hashtag) clipboard'a gider — Notes/Notion'a yapıştır |

> **DEMO ARGUMANI:** "Tek klip değil, ÇOKLU BÖLÜM SERİSİ. TikTok 2026 algoritması watch-time + return-visit metrigine ağırlık veriyor. ClipForge tek başına bu paradigma değişikliğini destekleyen ürün. Rakip yok."

**Backend not:** Endpoint `/api/projects/[id]/serial` — GPT-4o-mini tool-free, JSON output format. Tüm clipler ownership check'inden geçer.

**Telemetri:** `usageLog` tablosuna `action: "serial_plan"` log atılır → Memetic Engine v0 sinyali.

### 4.9 AI Chat → Video Range Edit (yeni — dijital çalışan vizyonunun derinleşmesi)

AI Chat'te artık **video kesim** de doğal dille yapılabilir.

| Komut | Beklenen |
|-------|----------|
| "Bu klibi 5-18 saniye arası yap" | Worker `recutClipQueue` → 30 sn içinde yeni range'le yeniden kesilir |
| "Son 3 saniyeyi at" | AI mevcut endTime'dan 3 sn çıkarır |
| "Başını 2 saniye kısalt" | startTime + 2 |
| "Süreyi yarıya indir" | Range orta noktası korunarak yarı |
| Süre 3-90 saniye dışı | AI ❌ chip ile reddeder, kullanıcıya hata gösterir |
| Kaynak video kısa | Out-of-bounds tespit edilir, hata mesajı |

Akış arka planda:
1. AI tool call: `adjustClipRange(newStartTime, newEndTime)`
2. Endpoint validate eder + `recutClipQueue.add(...)` queue'ya iş atar
3. Clip status: `PROCESSING` olur → UI'da spinner görünür
4. Worker:
   - Source'u R2'den indir (`project.sourceFileKey`)
   - FFmpeg ile yeniden kes (9:16 dikey crop)
   - Yeni thumbnail
   - Aynı R2 key'leri overwrite (URL'ler invalidate olmaz)
   - DB: startTime/endTime/duration güncellenir, subtitleFileKey null'lanır (stale)
5. Clip status: `READY` → UI yenilenince yeni klibi gösterir

> **Demo argümanı:** "Editörü FFmpeg komutu yazmaktan kurtarıyoruz. 'Son 3 saniyeyi at' yeter. Bu rakiplerin hiçbirinde yok. Sosyal medyacı bu özellik için bile premium öder."

### 4.10 FAILED clip state

| Senaryo | Beklenen |
|---------|----------|
| Bir clip FAILED durumda | Kırmızı overlay + "Render başarısız" |
| "Yeniden üret" tıkla | Kuyruğa girer, badge "Tekrar deneniyor…" |

---

## 5. /projects — Liste Sayfası

`/projects` veya sidebar "Projeler" tıkla.

### 5.1 Filter / arama / pagination

| Adım | Beklenen |
|------|----------|
| Status chip'leri (Tümü / İşleniyor / Tamamlandı / Başarısız) | URL `?status=...` güncellenir |
| Arama: "podcast" yaz → Enter | URL `?q=podcast`, sonuç filtrelenir |
| 24'ten fazla proje varsa | Pagination (Önceki / Sonraki) görünür |
| Filtreli + sonuç yok | "🔍 Sonuç bulunamadı" + "Filtreyi temizle" |

### 5.2 Bulk delete

| Adım | Beklenen |
|------|----------|
| Sağ üstte "Toplu seç" tıkla | Select mode aktif |
| Birkaç projeye tıkla | Her birinin sağ üstüne ✓ check çıkar, çerçeve violet |
| Alttan floating bar belirir | "N seçildi" + Tümünü seç / Temizle / Sil |
| "Sil" tıkla (ilk) | Kırmızı "Emin misin? Sil" — confirmation |
| Tekrar tıkla | Spinner → silinir → sayfa refresh |
| "İptal" | Select mode kapanır |

**Test edilmesi gereken edge:**
- [ ] Tek tıkta seç + Sil (1 proje) çalışıyor
- [ ] 5+ proje toplu sil — hepsi kayboluyor
- [ ] Silme sonrası R2'deki dosyalar da temizleniyor (görsel olarak doğrulama: dashboard yenilenince thumbnail 404 olmamalı)

---

## 5.5 Live Subtitle Preview (yeni)

`/new` sayfasında subtitle stil picker'ın yanında 9:16 mini preview kutusu var.

| Adım | Beklenen |
|------|----------|
| TikTok stilini seç | Önizlemede beyaz büyük + siyah outline yazı |
| Kalın seç | Sarı, büyük, ALL CAPS, kalın outline |
| Minimal seç | İnce beyaz, hafif gölge |
| Yok seç | "Altyazı eklenmez" italik |
| Geçiş animasyonu | Framer Motion fade/scale (0.18s) |

> **Demo argümanı:** "Render'a göndermeden tam olarak nasıl görüneceğini gör — saat kaybetme."

## 5.6 Quick Start Templates (yeni)

`/new` sayfasında dil/altyazı picker'larının üstünde 6 hazır şablon kartı var.

| Adım | Beklenen |
|------|----------|
| "Podcast 🎙️" tıkla | Dil → TR, Altyazı → TikTok stili otomatik seçilir, kart violet highlight |
| "Komedi 😂" tıkla | Aynı kombinasyon (TR + TikTok), kart aktif |
| "Fitness 💪" tıkla | TR + Kalın (sarı) altyazı |
| "Eğitim 📚" tıkla | TR + Minimal altyazı |
| Şablon seçili iken dil/altyazı'yı manuel değiştir | Şablon "Manuel" durumuna geçer |
| Mobile'da | Horizontal scroll (yan yana kart sürükle) |
| Desktop'ta | 6'lı grid layout |

> **Demo argümanı:** "Düşünmeden başla — şablonu seç, AI gerisini yapsın. Influencer 30 saniyede ilk videosunu yüklesin."

## 5.7 AI Viral Analiz Panel (yeni)

Bir COMPLETED clip kartında PlatformTabs'in altında **AI Viral Analizi** expandable bar var.

| Adım | Beklenen |
|------|----------|
| Bar'a tıkla → açılır | Animasyon (height auto), GPT-4o-mini istek atılır, spinner görünür |
| 2-4 saniye bekle | 3 güçlü yön ✅ + 2 risk ⚠️ + 1 öneri 💡 görünür |
| Caption/hook'u edit'ten değiştir | "Yeniden analiz et" butonu ile fresh analiz |
| API hata verirse | Kırmızı error + "Tekrar dene" butonu |

> **Demo argümanı:** "AI sadece klibi vermiyor, NEDEN viral olacağını da açıklıyor. Ajanslar bu analizi müşterilerine sunabilir."

---

## 6. Public Share Pages (Viral Loop)

### 6.1 Tek klip paylaş — `/share/[clipId]`

| Adım | Beklenen |
|------|----------|
| Bir clipCard'da "Paylaş" tıkla | `/share/[clipId]` URL kopyalanır |
| Yeni incognito tabda URL aç | **Login gerekmeden** sayfa açılır |
| Görünüm | 9:16 video player + viral score badge + duration |
| **İndir** butonu | MP4 indirilir |
| **Yeni sekme** ikonu | Video presigned URL'i yeni tab'da açılır |
| Hook varsa | "Hook" başlıklı kart |
| Caption + hashtag chip'leri | Görünür |
| Alt CTA: "Ücretsiz Dene →" | `/` ana sayfaya gider |

**Doğrulama (SEO + sosyal medya):**
- [ ] Sayfa kaynağında `<meta property="og:image">` → `/share/[clipId]/opengraph-image` (Next 16 auto-generated)
- [ ] Bu URL'i tarayıcıda doğrudan aç → **branded quote card** görünür: hook + viral skor + ClipForge logo + gradient bg
- [ ] Twitter card meta (`twitter:card=summary_large_image`)
- [ ] WhatsApp / Telegram / LinkedIn'e link paylaştığında bu görsel önizlemede çıkar

> **Quote Card özellikleri:** 1200x630, dynamic Next.js ImageResponse, runtime nodejs (Prisma sorgusu için), her klipte unique. Cache-friendly — crawler'lar fetch eder ve cacheler.

### 6.2 Tüm proje paylaş — `/share/project/[id]`

| Adım | Beklenen |
|------|----------|
| Project header'da "Paylaş" tıkla | `/share/project/[id]` kopyalanır |
| Incognito'da aç | Tüm clipler grid layout (9:16 thumbnail'lar) |
| Bir kart hover | Play ikonu overlay, scale hafif büyür |
| Karta tıkla | İlgili `/share/[clipId]`'e gider |
| Sayfa altı | "ClipForge ile saniyeler içinde" CTA |

---

## 6.5 Cmd+K Command Palette (yeni)

Tüm dashboard sayfalarında global olarak çalışır.

| Adım | Beklenen |
|------|----------|
| `Cmd+K` (Mac) veya `Ctrl+K` (Win/Linux) bas | Palet açılır, ortada modal, input auto-focus |
| TopBar'daki "Komut ara ⌘K" butonu | Aynı paleti açar |
| Boş input | 7 komut listelenir: 3 grup (Aksiyonlar, Sayfalar, Gelişmiş) |
| "yeni" yaz | Filter: Yeni Proje Oluştur kalır |
| "ayar" yaz | Ayarlar + Onboarding ilgili komutlar kalır |
| ↑↓ ile gez | Aktif item violet highlight |
| ↵ bas | İlgili sayfaya yönlendirir, palet kapanır |
| ESC bas | Palet kapanır |
| Backdrop tıkla | Palet kapanır |

> **Demo argümanı:** "Klavyeden çıkmadan tüm uygulamayı yönet — power user'ların yeni evi. Linear/Vercel tarzı kalite."

---

## 7. Sidebar Nav

| Link | Beklenen |
|------|----------|
| Dashboard | `/dashboard` |
| Yeni Proje (accent) | `/new` |
| Projeler | `/projects` |
| **AI Senaryo** (yeni) | `/scripts` — boş konudan viral senaryo üret |
| **Trend Radar** (yeni) | `/trends` — TR trendlerini kürate eden feed |
| **Bildirimler** | `/inbox` — proje hazır/hata/share/AI event feed |
| **Keşfet** | `/discover` — public viral klip duvarı |
| Analitik | `/analytics` |
| Ayarlar | `/settings` |
| Yardım | `/help` — pipeline + 12 SSS + 8 feature highlight |
| Aktif route'da | Violet highlight |

Plus: `/diagnostics` — **admin-only** (AGENCY plan veya aliozarslanse@gmail.com). Sidebar'da gizli, direkt URL'den eriş.

Mobile: hamburger menu sidebar'ı drawer olarak açar.

---

## 7.5 Dashboard genişletme (yeni)

`/dashboard` sayfasında 2 yeni widget eklendi:

| Bölüm | Beklenen |
|-------|----------|
| **Quick Actions** (Yeni Proje / Tüm Projeler / Analitik / Yardım) | 4 büyük gradient kart, hover'da ok kayar |
| **Pro İpucu carousel** | 8 ipucu otomatik 8 saniyede döner, ←→ ok'larla manuel geç, alt nokta indicator'ı |
| **Stats** (mevcut, 3 kart) | Toplam Proje / Klip / Kalan Kredi |
| **Recent Projects grid** (mevcut) | Son 12 proje |
| **OnboardingModal** (mevcut, ilk açılışta) | İlk kez veya `?onboarding=1` ile |

> **Demo argümanı:** "Ana sayfa artık bir 'app hub' — kullanıcı ilk girince ne yapabileceğini hızlı görür, ipuçlarıyla daha derin özellikleri keşfeder."

## 7.4 /scripts — AI Senaryo Yazarı (YENİ TEKNOLOJİ — rakipte yok)

Sidebar "AI Senaryo" tıkla. **İçerik üretiminin EN ZOR adımını ortadan kaldırır.**

| Adım | Beklenen |
|------|----------|
| Konu yaz: "Türk gençleri yurtdışına neden gitmek istiyor" | 500 karakter limit, örnek metinler chip'ler altta |
| Süre seç: 30/60/90 sn | Kart violet highlight |
| Ton seç: Viral / Eğitici / Samimi / İddialı / Mizahi / Gizem | 6 chip |
| Hedef kitle: Genel / Genç / Profesyonel / Girişimci / Anne-baba / Öğrenci | 6 chip |
| "Senaryo Üret" tıkla | 2-4sn AI yazıyor, toast bildirimi |
| Çıktı: hook + 3-5 vuruş + CTA | Her bölüm ayrı kart, kopyala butonlu |
| Meta strip | Süre + okuma hızı (kelime/dakika) + viral mekanik etiketi |
| Performance Tip | "Kayıt sırasında dikkat et" sarı uyarı kartı |
| **"🎥 Okuma modu"** butonu tıkla | Teleprompter-style büyük metin görünümü |
| Okuma modunda telefon önüne koy + kameraya bak + oku | Akıcı okuyabileceğin uzunlukta cümleler |
| "🎥 Şimdi kaydet ve yükle" CTA | /new sayfasına yönlendirir |

> **Demo argümanı:** "Influencer'ın en büyük problemi: 'ne konuşacağım'. Bunu öldürdük. Konu yaz, AI sana viral mekanikli senaryo verir, telefonla okuyup kaydedersin, klip çıkar. **Rakipte yok** — Opus/Vizard mevcut videodan klip çıkarır, biz boştan içerik üretiyoruz."

**Backend:** `/api/scripts/generate` — GPT-4o-mini, JSON output (hook/beats/cta/performanceTip/viralPattern). Rate limit 20/10dk.

## 7.5 /trends — Trend Radar (YENİ TEKNOLOJİ — rakipte yok)

Sidebar "Trend Radar" tıkla. **"Bugün ne içerik yapayım"** sorununu öldürür.

| Adım | Beklenen |
|------|----------|
| Sayfa açıl | 4 sekme: Tümü / Sound / Hashtag / Konu / Format |
| Kategori chip'leri | Müzik / İş / Yaşam / Finans / Teknoloji vb. |
| Her trend kartı | Başlık + açıklama + büyüme etiketi (🏔️ Zirvede / 📈 Yükseliyor / ➡️ Stabil) + momentum skoru (renkli badge) + yaş ("3 gün") |
| **"💡 İçerik Önerisi"** kutusu | Trendi nasıl klibe çevireceğin somut tavsiye |
| "✍️ AI Senaryo Yaz" buton | `/scripts?topic=...` → konu otomatik pre-fill |
| "📤 Yükle" buton | `/new`'e yönlendirir |
| Üst sağda son güncelleme | "Bugün 03:42" gibi |

> **Demo argümanı:** "Türk TikTok'ta bugün viral olan sound + hashtag + konu + format = tek sayfa. Kürate edilmiş, AI scrapeing değil. Her trend'i tek tıkla AI Senaryo Yazara taşıyıp içerik üretirsin."

**Backend:** `/api/trends/current` — curated TR dictionary'den okuyor (v0). v1'de Discord/Telegram bot beslemesi + lightweight scraping eklenecek.

**Veri:** 4 sound + 5 hashtag + 4 konu + 4 format = 17 başlangıç trendi. Her birinde momentum (0-100) + büyüme yönü + içerik önerisi.

## 7.6 /discover — Public Viral Wall

Login YOK. Marketing surface — herkes erişebilir.

| Adım | Beklenen |
|------|----------|
| `/discover` aç incognito tabda | Hero + kategori chip'leri + grid |
| Kategori seç (Komedi / Fitness / vb.) | Grid filtrelenir |
| Her tile | Thumbnail (poster endpoint'ten), viral skor 🔥, share count 🔗, duration |
| Tile hover | Headline overlay görünür |
| Tile tıkla | `/share/[clipId]` public sayfasına yönlendirir |
| Henüz paylaşım yoksa | "Henüz paylaşılan klip yok. En yüksek viral skorlu örnekler" notu + fallback grid |
| Alt CTA | `/signup`'a yönlendirir |

**Backend:** `/api/discover` — UsageLog'tan `clip_shared_*` action'larını sayar, top'ı listeler. Fallback: paylaşım yoksa viral score ≥70 klipleri seçer.

> **Demo argümanı:** "Network effect — kullanıcılar paylaştıkça duvar zenginleşir, daha fazla yeni kullanıcı çeker. Rakipte yok."

## 7.6 /inbox — Bildirim Merkezi (yeni)

| Adım | Beklenen |
|------|----------|
| Sidebar "Bildirimler" tıkla | `/inbox` açılır, son olaylar |
| Filter chip'leri (Tümü/Hazır/Hata/Paylaşım/AI) | Liste filtrelenir |
| 24 saatten yeni olaylar | Sol üstte yeşil "ping" dot |
| "Projen hazır!" satırı | Tıkla → `/project/[id]` |
| "Klibin paylaşıldı" satırı | Tıkla → `/share/[clipId]` |
| "AI Yönetmen dizi planı kurdu" | Tıkla → ilgili proje |
| Bir filterde olay yoksa | Empty state — "sistem temiz ✓" gibi tone-aware mesaj |

**Backend:** `/api/inbox` — son 30 günün completed/failed projeleri + son 14 günün UsageLog event'lerini birleştirir.

## 7.7 /diagnostics — Admin Health Panel (yeni, admin-only)

URL'den direkt aç (sidebar'da yok). Aliozarslanse@gmail.com veya AGENCY plan gerekir.

| Adım | Beklenen |
|------|----------|
| `/diagnostics` aç | 5 servis kartı: Postgres, Redis, OpenAI, R2, Supabase |
| Her servis | İcon + label + latency + status dot (yeşil/kırmızı, loading'de ping) |
| Üst banner | "Tüm servisler sağlıklı ✅" veya "Bir veya daha fazla servis sorunlu 🚨" |
| Memetic Engine sinyalleri | Top events bar chart + overview cards (kullanıcı/proje/klip/olay sayısı) |
| 15sn otomatik yenile toggle | İşaretliyse her 15sn `/api/health` refresh |
| "Şimdi yenile" buton | Manuel refresh |
| Alt help bölümü | Servis kırmızıysa ne yapacağın açıklaması |

> **Bu sayfa production deploy'da olmazsa olmaz:** servis biri patladığında 30 saniyede teşhis et.

## 7.8 Toast Notification Sistemi (yeni, global)

Provider artık `QueryProvider` içinde mount edili. Kullanım:

```ts
const toast = useToast();
toast.success("Caption kaydedildi");
toast.error("Hata oluştu", { description: "..." });
toast.promise(myPromise, { loading, success, error });
```

| Variant | Renk | Tipik kullanım |
|---------|------|----------------|
| success | yeşil | Klip kaydedildi, paylaşıldı |
| error | kırmızı | API fail (otomatik 6sn sticky) |
| info | mavi | Genel bilgilendirme |
| warning | sarı | Geri alınabilir uyarı |
| loading | violet | İşlem sürerken (sticky, manuel dismiss) |

Sağ alttan slide-in, auto-dismiss progress bar, framer-motion animasyon. ESC veya × ile kapatılır.

## 8. Help Sayfası

`/help` — sidebar veya Cmd+K → "Yardım & SSS" ile aç.

| Bölüm | Beklenen |
|-------|----------|
| Pipeline (4 adım kart) | Yükle → AI seçer → Akıllı kırpma → İndir/Paylaş |
| Öne çıkan özellikler (8 kart) | AI Editör, Viral Analiz, Quick Start, Auto-emoji, Poster, ZIP, Cmd+K, ShareMenu |
| SSS (12 detay) | Caption dili, AI Editör ne yapar, Smart Reframe, A/B hooks vb. |
| Tanıtım turu CTA | `?onboarding=1` ile dashboard'a yönlendirir |
| Contact | destek@clipforge.app mailto link |

## 9. Settings — Yardım Section

| Adım | Beklenen |
|------|----------|
| `/settings` git | Scroll → "Yardım" bölümü görünür |
| Eğer hiç dismissed olmadıysa | "Henüz görmedin" small text |
| "Onboarding'i tekrar göster" tıkla | localStorage flag silinir, `/dashboard?onboarding=1`'e yönlendirir |
| Dashboard'da modal otomatik açılır | Test 2.2 ile aynı |

---

## 9. Production Build Sanity

```bash
npx next build
```

**Beklenen:**
- [ ] `✓ Compiled successfully`
- [ ] `Finished TypeScript`
- [ ] Tüm route'lar listede:
  - ○ `/login`, `/signup` (static)
  - ƒ `/dashboard`, `/new`, `/projects`, `/project/[id]`, `/settings`, `/analytics`, `/pricing` (dynamic)
  - ƒ `/share/[clipId]`, `/share/project/[id]` (dynamic public)
  - ƒ API routes (24 adet)

> Uyarı: "middleware file convention is deprecated. Please use proxy instead" — Next 16 deprecation. Şimdilik blokmaz, ileride `middleware.ts` → `proxy.ts` migrasyonu yapılacak.

---

## 10. Smart Reframe (Python sidecar) — Opsiyonel İleri Test

> Bu, **face/pose detection** ile dikey crop'ı action merkezine taşıyan özellik. MVP'de fallback (orta crop) çalışır; Python yüklenince smart crop aktif olur.

```bash
# Python bağımlılıklarını yükle
pip install mediapipe opencv-python-headless numpy

# Test: insan yüzü olan bir video yükle
# Worker konsolunda şunu gör:
[smartCrop] Detected N keypoints (face + pose)
```

**Doğrulama:**
- [ ] Yüz video → klip'te kişi merkezde (sağa/sola kaymadı)
- [ ] Spor/dans video → action follow ediyor
- [ ] Talking head + B-roll mix → her clip'in crop center'ı farklı

Eğer Python yoksa: worker `[smartCrop] Python not available, using center fallback` der ve hata vermez (graceful degradation).

---

## 11. API Endpoint Curl Testleri

```bash
# Auth cookie'sini browser DevTools → Application → Cookies → "sb-..." değerinden al
COOKIE="sb-access-token=...; sb-refresh-token=..."

# 1. Trend hashtag preview (GET)
curl -H "Cookie: $COOKIE" http://localhost:3000/api/clips/CLIPID/trend-hashtags

# 2. Trend hashtag uygula (POST)
curl -X POST -H "Cookie: $COOKIE" -H "Content-Type: application/json" \
  -d '{"take":6}' http://localhost:3000/api/clips/CLIPID/trend-hashtags

# 3. ZIP indir
curl -H "Cookie: $COOKIE" -o test.zip \
  http://localhost:3000/api/projects/PROJECTID/download-all
unzip -l test.zip   # listede metadata.csv + N adet .mp4 olmalı

# 4. CSV export
curl -H "Cookie: $COOKIE" -o meta.csv \
  http://localhost:3000/api/projects/PROJECTID/export-csv

# 5. Proje rename (PATCH)
curl -X PATCH -H "Cookie: $COOKIE" -H "Content-Type: application/json" \
  -d '{"title":"Yeni Başlık"}' http://localhost:3000/api/projects/PROJECTID

# 6. Bulk delete
curl -X POST -H "Cookie: $COOKIE" -H "Content-Type: application/json" \
  -d '{"ids":["cuid1","cuid2"]}' http://localhost:3000/api/projects/bulk-delete

# 7. Auto-emoji
curl -X POST -H "Cookie: $COOKIE" \
  http://localhost:3000/api/clips/CLIPID/auto-emoji

# 8. OG image (browser'da aç — login gerekmez)
open http://localhost:3000/share/CLIPID/opengraph-image
# 1200x630 PNG indirilir/görüntülenir, branded quote card

# 9. Hook variant reorder
curl -X PATCH -H "Cookie: $COOKIE" -H "Content-Type: application/json" \
  -d '{"hook":{"hooks":[{"text":"Yeni primary","strength":75,"style":""}],"text":"Yeni primary"}}' \
  http://localhost:3000/api/clips/CLIPID
```

---

## 12. Bilinen sınırlar / Gelecek geliştirme

Bu özellikler henüz **yok**, ama yol haritasında:

- ❌ **Brand Kit** (custom logo + accent color, watermark'a uygulanır)
- ❌ **Speaker diarization** (Whisper destekliyor, henüz wiring yok)
- ❌ **Multi-aspect render** (9:16 + 1:1 + 16:9 paralel)
- ❌ **B-roll AI suggestion** (transcript'e göre stock footage öner)
- ❌ **Quote card görsel üretimi** (memorable line'ları Twitter-friendly görselle)
- ❌ **Auto-emoji** (caption'a context-aware emoji ekleme)
- ❌ **Realtime status** (3sn polling yerine Supabase Realtime / SSE)
- ❌ **Team workspace** (multi-user, ajans için)
- ❌ **Approval workflow** (client'a preview gönder, onay al)

---

## 13. Pazarlama mesajları (test eşliğinde validate)

Bu özellikleri demo ederken vurgu noktaları (Türk influencer + ajans pazarı için):

1. **"Editörü ortadan kaldırıyor"** → Trend hashtag (TR-spesifik), inline rename, ZIP toplu indir, public share, multi-clip parallel processing, auto-emoji caption
2. **"3 dakikada hazır"** → Stage'li progress, ETA, "Sayfayı kapatabilirsin" footer
3. **"Türkçe doğdu"** → Caption/hook/hashtag TR, trend hashtag TR-curated, auto-emoji TR-aware, UI 100% TR
4. **"Ajans için"** → Bulk delete, ZIP+CSV export, /share/project/[id], A/B/C hook variants
5. **"Viral garantili"** → AI viral score badge, peak moment selection, Smart Reframe (face follow), branded quote card OG
6. **"Test et, sonra commit et"** → Live subtitle preview (render etmeden gör), hook A/B switch tek tıkla
7. **"Sosyal medyada viral lookbook"** → Her share link unique branded quote card image üretir, WhatsApp/LinkedIn/Twitter preview'de profesyonel görünür
8. **"Canva'ya gerek yok"** → 1080×1080 IG-ready poster otomatik üretilir, indir-yapıştır hazır
9. **"AI sadece klibi vermez, neden viral olduğunu da anlatır"** → InsightsPanel ile her clip için 3 güçlü yön + 2 risk + 1 öneri
10. **"30 saniyede ilk video"** → Quick start şablonu seç (Podcast/Komedi/Fitness), AI presets otomatik ayarlar
11. **"4 platformda tek tık paylaşım"** → ShareMenu: link kopyala / poster indir / X / WhatsApp tek popover'da
12. **"Klavyeden bile çıkma"** → Cmd+K komut paleti, Linear/Vercel kalitesi, sayfa hızlı geçiş, onboarding tetikle vb.
13. **"AI dijital çalışan"** → AI Editör chat'e Türkçe konuş, AI tool calling ile sırayla uygular ("emoji ekle + fitness hashtag + hook'u agresif yap" tek mesajda) — sosyal medyacı/editör pozisyonu otomasyonu
14. **"From clipping to serial storytelling"** → AI Yönetmen, tek klip değil çoklu-bölüm seri kurar. TikTok 2026 algoritmasının yeni metrikleri (watch-time + return-visit) için biçilmiş kaftan. **Rakip yok — yepyeni teknoloji.**
15. **"Kayıt yok, AI'ı dene"** → `/demo` sayfası — metni yapıştır, AI hook + caption + emoji + hashtag üretir. Viral lead-gen aracı.
16. **"Editörü FFmpeg'ten kurtardık"** → AI Chat'e "son 3 saniyeyi at" yaz, worker re-cut yapar. **Sosyal medyacının manuel video edit ihtiyacını sıfırlıyor.**

> "Hangi rakipte ne yok?" tablosu:
> | Özellik | Opus Clip | Vizard | SubMagic | **ClipForge** |
> |---|:-:|:-:|:-:|:-:|
> | TR caption/hook native | ⚠️ | ⚠️ | ❌ | **✅** |
> | TR trend hashtag (kategori-aware) | ❌ | ❌ | ❌ | **✅** |
> | Auto-emoji caption (TR-aware) | ⚠️ | ❌ | ❌ | **✅** |
> | Hook A/B/C variants | ❌ | ❌ | ❌ | **✅** |
> | Live subtitle preview | ❌ | ❌ | ⚠️ | **✅** |
> | AI viral analiz açıklaması | ❌ | ❌ | ❌ | **✅** |
> | Quick start templates (6 preset) | ⚠️ | ❌ | ❌ | **✅** |
> | 1080×1080 poster generator | ❌ | ❌ | ❌ | **✅** |
> | ShareMenu (link+poster+X+WhatsApp) | ⚠️ | ❌ | ❌ | **✅** |
> | Branded share OG card | ❌ | ❌ | ❌ | **✅** |
> | Bulk ZIP + CSV | ⚠️ | ❌ | ❌ | **✅** |
> | Bulk delete (checkbox) | ❌ | ⚠️ | ❌ | **✅** |
> | Smart Reframe (face) | ✅ | ⚠️ | ❌ | **✅** |
> | Public share link | ❌ | ❌ | ❌ | **✅** |
> | Plan-aware watermark | ✅ | ✅ | ⚠️ | **✅** |
> | Onboarding tur (re-trigger) | ⚠️ | ⚠️ | ❌ | **✅** |
> | Project inline rename | ⚠️ | ⚠️ | ⚠️ | **✅** |
> | **AI Chat Editor (doğal dil)** | ❌ | ❌ | ❌ | **✅** |
> | **Cmd+K command palette** | ❌ | ❌ | ❌ | **✅** |
> | Help merkezi (12 SSS + 8 feature) | ⚠️ | ⚠️ | ⚠️ | **✅** |
> | **AI Yönetmen / Serial Mode** | ❌ | ❌ | ❌ | **✅** |
> | **Public AI demo (no signup)** | ⚠️ | ❌ | ❌ | **✅** |
> | **AI chat video range edit** | ❌ | ❌ | ❌ | **✅** |

---

## Hata bildirme

Bir adım fail ettiğinde Claude'a şunları ver:
1. **Hangi bölüm + adım** (ör. "5.2 Bulk delete, 3. adım")
2. **Browser console** çıktısı (DevTools → Console, hata satırı)
3. **Worker terminal** çıktısı (son 30 satır)
4. **Network tab** — relevant request'in response gövdesi
