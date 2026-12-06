# ClipForge

> **English:** ClipForge is an AI-powered video clip engine that automatically turns long videos into viral short clips. Stack: Next.js 16, TypeScript, Supabase, Prisma, BullMQ + Upstash Redis, Cloudflare R2, OpenAI Whisper, Anthropic Claude, iyzico payments.

AI destekli video klip motoru. Uzun videoları otomatik olarak viral klipler haline getirir.

## Tech Stack

| Katman | Teknoloji |
|---|---|
| Framework | Next.js 16 (App Router) + TypeScript |
| Veritabanı | PostgreSQL (Supabase) + Prisma ORM |
| Auth | Supabase Auth (Google OAuth + Magic Link) |
| Queue | BullMQ + Upstash Redis |
| Storage | Cloudflare R2 |
| Transcription | OpenAI Whisper API |
| AI Content | Anthropic Claude API (Sonnet + Haiku) |
| Payment | iyzico |
| Styling | TailwindCSS + Framer Motion |

---

## Hızlı Kurulum

### 1. Gereksinimler

- Node.js 20+
- FFmpeg (`brew install ffmpeg` / `apt install ffmpeg`)
- yt-dlp (`brew install yt-dlp` / `pip install yt-dlp`)
- PostgreSQL (Supabase projesi veya yerel)
- Redis (Upstash veya yerel)

### 2. Projeyi klonla ve bağımlılıkları yükle

```bash
git clone https://github.com/your-org/clipforge.git
cd clipforge
npm install
```

### 3. Ortam değişkenlerini yapılandır

```bash
cp .env.example .env
```

`.env` dosyasını aşağıdaki kılavuza göre doldur.

### 4. Veritabanını başlat

```bash
npx prisma generate
npx prisma db push
```

### 5. Geliştirme sunucusunu çalıştır

İki ayrı terminal gerekir:

```bash
# Terminal 1 — Next.js web uygulaması
npm run dev

# Terminal 2 — BullMQ worker
npm run worker
```

Uygulama `http://localhost:3000` adresinde açılır.

---

## Ortam Değişkenleri

### App

| Değişken | Açıklama |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Uygulamanın public URL'i (örn. `http://localhost:3000`) |

### Supabase

Supabase Dashboard → Settings → API

| Değişken | Açıklama |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (Session Mode, port 5432) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (sunucu tarafı için) |

> **Not:** Supabase Auth → URL Configuration → Site URL ve Redirect URLs'i `http://localhost:3000` olarak ayarla.

### Cloudflare R2

Cloudflare Dashboard → R2 → API Tokens

| Değişken | Açıklama |
|---|---|
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare hesap ID'si |
| `R2_ACCESS_KEY_ID` | R2 API token access key |
| `R2_SECRET_ACCESS_KEY` | R2 API token secret key |
| `R2_BUCKET_NAME` | R2 bucket adı (örn. `clipforge`) |
| `R2_PUBLIC_URL` | Bucket public URL (R2 dev domain veya custom domain) |

> **Not:** R2 bucket CORS: `AllowedOrigins: ["http://localhost:3000"]`, `AllowedMethods: ["GET","PUT"]`

### Upstash Redis

Upstash Console → Redis → Connect

| Değişken | Açıklama |
|---|---|
| `UPSTASH_REDIS_URL` | `rediss://default:[token]@[host].upstash.io:6379` formatında |

### OpenAI

| Değişken | Açıklama |
|---|---|
| `OPENAI_API_KEY` | OpenAI API key (Whisper için) |

### Anthropic

| Değişken | Açıklama |
|---|---|
| `ANTHROPIC_API_KEY` | Anthropic API key (Claude için) |

### iyzico

[iyzico Merchant Portal](https://merchant.iyzipay.com) → Ayarlar

| Değişken | Açıklama |
|---|---|
| `IYZICO_API_KEY` | API key (sandbox: `sandbox-...`) |
| `IYZICO_SECRET_KEY` | Secret key |
| `IYZICO_URI` | `https://sandbox-api.iyzipay.com` (test) veya `https://api.iyzipay.com` (prod) |
| `IYZICO_CALLBACK_URL` | Ödeme sonrası callback URL |
| `IYZICO_PLAN_STARTER_MONTHLY` | Starter aylık plan reference code |
| `IYZICO_PLAN_STARTER_YEARLY` | Starter yıllık plan reference code |
| `IYZICO_PLAN_PRO_MONTHLY` | Pro aylık plan reference code |
| `IYZICO_PLAN_PRO_YEARLY` | Pro yıllık plan reference code |
| `IYZICO_PLAN_AGENCY_MONTHLY` | Agency aylık plan reference code |
| `IYZICO_PLAN_AGENCY_YEARLY` | Agency yıllık plan reference code |

**iyzico subscription plan oluşturma:**
1. Merchant Portal → Abonelik Yönetimi → Ürünler → Yeni Ürün
2. Her plan için (STARTER / PRO / AGENCY × aylık / yıllık) ayrı fiyatlandırma planı ekle
3. Reference code'ları kopyalayıp env'e yapıştır

---

## Mimari

```
clipforge/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (auth)/             # Giriş/kayıt sayfaları
│   │   ├── (dashboard)/        # Korumalı dashboard sayfaları
│   │   │   ├── dashboard/      # Ana dashboard (stats + proje grid)
│   │   │   ├── new/            # Video yükleme (dosya veya YouTube)
│   │   │   └── project/[id]/   # Proje detay + SSE progress
│   │   ├── api/
│   │   │   ├── billing/        # checkout / callback / webhook / usage
│   │   │   ├── clips/[id]/     # download / subtitle / regenerate / url
│   │   │   ├── projects/[id]/  # status (SSE)
│   │   │   └── upload/         # presigned / youtube / complete
│   │   └── pricing/            # Fiyatlandırma sayfası
│   ├── components/
│   │   ├── clip/               # ClipDetailModal
│   │   ├── layout/             # Sidebar, TopBar, DashboardShell
│   │   └── providers/          # React Query provider
│   └── lib/
│       ├── constants.ts        # Plan limits, PLAN_PRICING, QUEUE_NAMES
│       ├── iyzico.ts           # iyzico client + webhook verify
│       ├── prisma.ts           # Prisma singleton
│       ├── queue.ts            # BullMQ queue instances
│       ├── query-client.ts     # React Query client factory
│       ├── r2.ts               # R2 presigned URL helpers
│       ├── rate-limit.ts       # Redis sliding window rate limit
│       └── supabase-*.ts       # Server + browser Supabase clients
├── worker/                     # BullMQ background worker (ayrı process)
│   ├── index.ts                # Entry point + graceful shutdown
│   ├── queues.ts               # Worker factory + timeout wrapper
│   ├── jobs/
│   │   ├── pipeline.ts         # Ana video işleme pipeline
│   │   ├── transcribe.ts       # Whisper (25MB chunk splitting)
│   │   ├── selectSegments.ts   # Claude Sonnet segment seçimi
│   │   ├── generateClips.ts    # FFmpeg klip üretimi (semaphore)
│   │   ├── generateContent.ts  # Claude Haiku içerik üretimi
│   │   └── burnSubtitles.ts    # FFmpeg ASS altyazı burn-in
│   └── utils/
│       ├── ai.ts               # OpenAI + Anthropic lazy singletons
│       ├── ffmpeg.ts           # FFmpeg / yt-dlp wrappers
│       └── storage.ts          # R2 streaming download/upload
└── prisma/
    └── schema.prisma
```

### Video İşleme Pipeline

```
Kullanıcı → Upload veya YouTube URL
    ↓
BullMQ: process-video / download-youtube
    ↓
1. extractAudio()          FFmpeg — 16kHz mono WAV
2. transcribeAudio()       OpenAI Whisper — 25MB chunk splitting, word timestamps
3. selectViralSegments()   Claude Sonnet — Zod validated JSON, 3-25 klip/plan
4. cutClip() × N           FFmpeg — 9:16 crop/blur-bg, CRF23, faststart  (parallel)
   extractThumbnail() × N  FFmpeg — I-frame extraction                   (parallel)
5. generateContent() × N   Claude Haiku — caption + hook + hashtags      (semaphore 5)
6. Upload R2 → COMPLETED
```

### Altyazı Pipeline (on-demand)

```
POST /api/clips/[id]/subtitle { hookText, subtitleStyle }
    ↓
BullMQ: burn-subtitles (15 min timeout)
    ↓
1. Transcript segment'lerini filtrele (clip time range)
2. ASS dosyası oluştur — hook (0-3.5s, mid-center) + body (chunked words)
3. FFmpeg subtitles filter — libx264, CRF20
4. R2'ye yükle → hook.subtitledFileKey kaydet
```

---

## Plan Limitleri

| Plan | Video/ay | Maks. Süre | Klip/Video | Kalite | Watermark |
|---|---|---|---|---|---|
| FREE | 3 | 10 dk | 3 | 720p | ✓ |
| STARTER | 15 | 30 dk | 8 | 1080p | ✗ |
| PRO | 50 | 2 saat | 15 | 1080p | ✗ |
| AGENCY | 999 | 4 saat | 25 | 4K | ✗ |

---

## Deployment

### Vercel (Web App)

```bash
vercel --prod
```

Environment Variables → Vercel Dashboard → Settings → Environment Variables kısmına tüm `.env` değerlerini ekle.

### Railway (Worker)

Vercel Functions serverless olduğundan worker ayrı bir serviste çalışmalı.

1. [Railway](https://railway.app) → New Project → Deploy from GitHub
2. Aynı repo'yu seç
3. Settings → Start Command: `npm run worker`
4. Variables → aynı env değerlerini ekle (`NEXT_PUBLIC_*` hariç)

### Production Checklist

- [ ] Supabase Auth → Site URL ve Redirect URLs → production domain
- [ ] R2 CORS → production domain ekle
- [ ] iyzico → `IYZICO_URI=https://api.iyzipay.com` (production)
- [ ] `IYZICO_CALLBACK_URL` → production domain
- [ ] `robots.txt` → sitemap URL'i production domain ile güncelle
- [ ] `NEXT_PUBLIC_APP_URL` → production domain
- [ ] Upstash Redis → production plan (daha yüksek memory)

---

## Geliştirme Komutları

```bash
npm run dev           # Next.js geliştirme sunucusu
npm run worker        # BullMQ worker process
npm run build         # Production build
npm run start         # Production server
npx prisma studio     # Veritabanı görsel arayüzü
npx prisma db push    # Schema değişikliklerini DB'ye uygula
npx prisma generate   # Prisma client'ı yeniden üret
```

---

## Lisans

MIT
