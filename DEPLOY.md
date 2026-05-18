# ClipForge — Deployment Guide

## Overview

| Service | Platform | Purpose |
|---|---|---|
| Web App | Vercel | Next.js frontend + API routes |
| Worker | Railway / Render / Docker | BullMQ background video processing |
| Database | Supabase | PostgreSQL + Auth |
| Queue | Upstash Redis | Job queue (BullMQ) |
| Storage | Cloudflare R2 | Video files + thumbnails |
| Monitoring | Sentry | Error tracking |

---

## 1. Database (Supabase)

### Create project

1. [app.supabase.com](https://app.supabase.com) → New Project
2. Region: **eu-central-1** (Frankfurt, Türkiye'ye en yakın)
3. Note your **Project Ref** and **Database Password**

### Connection string

Settings → Database → **Session mode** connection string (port 5432):

```
postgresql://postgres:[PASSWORD]@db.[REF].supabase.co:5432/postgres
```

> **Not:** Transaction mode (port 6543) Prisma ile uyumsuz — Session mode kullan.

### Auth setup

Authentication → URL Configuration:
- **Site URL**: `https://your-domain.com`
- **Redirect URLs**: `https://your-domain.com/auth/callback`

Authentication → Providers → Google:
- Client ID ve Secret: [Google Cloud Console](https://console.cloud.google.com) → OAuth 2.0

### Run migrations

```bash
# Generate Prisma client
npx prisma generate

# Push schema to production DB (first deploy)
DATABASE_URL="postgresql://..." npx prisma db push

# Verify
DATABASE_URL="postgresql://..." npx prisma studio
```

---

## 2. Cloudflare R2

### Create bucket

1. Cloudflare Dashboard → R2 → Create Bucket
2. Name: `clipforge` (veya custom)
3. **Location**: Automatic (veya Europe)

### CORS (required for presigned uploads)

R2 Bucket → Settings → CORS Policy:

```json
[
  {
    "AllowedOrigins": ["https://your-domain.com"],
    "AllowedMethods": ["GET", "PUT", "DELETE"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  }
]
```

### API Token

R2 → Manage API Tokens → Create Token:
- Permissions: **Object Read & Write**
- Specify bucket: `clipforge`

### Public access (thumbnails)

R2 Bucket → Settings → Public Access → Allow Access → Copy the `pub-*.r2.dev` URL.

Set as `R2_PUBLIC_URL` in env.

---

## 3. Upstash Redis

1. [console.upstash.com](https://console.upstash.com) → Create Database
2. Region: **eu-west-1** (Ireland) veya **eu-central-1**
3. Type: **Regional** (Global is overkill for BullMQ)
4. Copy **Redis URL** (TLS, `rediss://...` format)

---

## 4. iyzico Production

1. Merchant Portal → **Production** tab (sol üst köşe)
2. Ayarlar → API Anahtarları → Production credentials al
3. Abonelik Yönetimi → Her plan için product/plan oluştur (adım adım):

   | Plan | Süre | Tutar (₺) |
   |---|---|---|
   | STARTER_MONTHLY | 1 ay | 599 |
   | STARTER_YEARLY | 12 ay | 5.988 |
   | PRO_MONTHLY | 1 ay | 1.499 |
   | PRO_YEARLY | 12 ay | 14.988 |
   | AGENCY_MONTHLY | 1 ay | 4.499 |
   | AGENCY_YEARLY | 12 ay | 44.988 |

4. Her planın **Reference Code**'unu kopyala → env'e ekle
5. `IYZICO_URI=https://api.iyzipay.com` (production)
6. `IYZICO_CALLBACK_URL=https://your-domain.com/api/billing/callback`

---

## 5. Sentry

```bash
npm install @sentry/nextjs
npx @sentry/wizard@latest -i nextjs
```

Wizard otomatik olarak `sentry.*.config.ts` dosyalarını yapılandırır.  
Mevcut `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts` dosyaları kullanılacak.

Vercel'de environment variables:
- `NEXT_PUBLIC_SENTRY_DSN` — herkese açık (client-side)
- `SENTRY_DSN` — sunucu tarafı
- `SENTRY_AUTH_TOKEN` — source map upload için

---

## 6. Vercel (Web App)

### Deploy

```bash
npm i -g vercel
vercel --prod
```

### Environment Variables

Vercel Dashboard → Settings → Environment Variables'a şunları ekle:

```
# App
NEXT_PUBLIC_APP_URL          https://your-domain.com

# Supabase
DATABASE_URL                 postgresql://...
NEXT_PUBLIC_SUPABASE_URL     https://[ref].supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY  eyJ...
SUPABASE_SERVICE_ROLE_KEY    eyJ...

# Cloudflare R2
CLOUDFLARE_ACCOUNT_ID        abc123
R2_ACCESS_KEY_ID             ...
R2_SECRET_ACCESS_KEY         ...
R2_BUCKET_NAME               clipforge
R2_PUBLIC_URL                https://pub-xxx.r2.dev

# Upstash Redis
UPSTASH_REDIS_URL            rediss://default:...@...upstash.io:6379

# OpenAI
OPENAI_API_KEY               sk-...

# Anthropic
ANTHROPIC_API_KEY            sk-ant-...

# iyzico
IYZICO_API_KEY               ...
IYZICO_SECRET_KEY            ...
IYZICO_URI                   https://api.iyzipay.com
IYZICO_CALLBACK_URL          https://your-domain.com/api/billing/callback
IYZICO_PLAN_STARTER_MONTHLY  ...
IYZICO_PLAN_STARTER_YEARLY   ...
IYZICO_PLAN_PRO_MONTHLY      ...
IYZICO_PLAN_PRO_YEARLY       ...
IYZICO_PLAN_AGENCY_MONTHLY   ...
IYZICO_PLAN_AGENCY_YEARLY    ...

# Sentry (optional)
NEXT_PUBLIC_SENTRY_DSN       https://...@sentry.io/...
SENTRY_DSN                   https://...@sentry.io/...
SENTRY_AUTH_TOKEN            sntrys_...
SENTRY_ORG                   your-org
SENTRY_PROJECT               clipforge
```

### Build settings (vercel.json'da mevcut)

- Build command: `prisma generate && next build`
- Output directory: `.next`
- Node.js version: 20.x

---

## 7. Worker (Railway — önerilen)

### Option A: Railway

```bash
npm i -g @railway/cli
railway login
railway init     # yeni proje oluştur
railway up       # deploy
```

Railway Dashboard → Settings:
- **Start Command**: `npm run worker`
- **Build Command**: `npm install`
- **Root Directory**: `/` (repo kökü)

Variables → aynı `.env` değerlerini ekle (`NEXT_PUBLIC_*` hariç):
```
NODE_ENV=production
WORKER_CONCURRENCY=2
# Tüm diğer env değerleri...
```

### Option B: Render

1. render.com → New → Background Worker
2. Build Command: `npm install && npx prisma generate`
3. Start Command: `npm run worker`
4. Environment Variables: aynı values
5. Plan: **Starter** ($7/ay, 512MB RAM)

### Option C: Docker (kendi sunucu)

```bash
# Build
docker build -f Dockerfile.worker -t clipforge-worker .

# Run (tek container, harici Redis kullanarak)
docker run -d \
  --name clipforge-worker \
  --restart unless-stopped \
  --env-file .env.production \
  -e WORKER_CONCURRENCY=4 \
  clipforge-worker

# Ya da docker-compose ile (Redis dahil)
docker compose up -d
docker compose logs -f worker
```

---

## 8. Deployment Checklist

### Pre-deployment

- [ ] `npm run build` hatasız tamamlanıyor
- [ ] `DATABASE_URL` production Supabase'e bağlı
- [ ] `npx prisma db push` çalıştırıldı (schema güncel)
- [ ] `.env.example`'daki tüm değişkenler Vercel'e eklendi
- [ ] Supabase Auth → Site URL production domain
- [ ] Supabase Auth → Google OAuth Redirect URLs production domain
- [ ] R2 CORS production domain içeriyor
- [ ] iyzico production credentials (sandbox değil)
- [ ] iyzico callback URL production domain
- [ ] 6 iyzico plan reference code eklendi
- [ ] Sentry DSN eklendi (opsiyonel)
- [ ] `robots.txt` sitemap URL'i production domain
- [ ] `NEXT_PUBLIC_APP_URL` production domain

### Worker

- [ ] Worker servisi deploy edildi (Railway/Render/Docker)
- [ ] Worker Redis'e bağlanıyor (`[worker] Redis connected ✓`)
- [ ] 3 worker registered görünüyor
- [ ] Test: `/new` sayfasından video yükle, worker loglarını izle

### Post-deployment

- [ ] Ana sayfa yükleniyor
- [ ] Google login çalışıyor
- [ ] Video yükleme presigned URL alıyor
- [ ] YouTube URL kabul ediliyor
- [ ] SSE progress stream çalışıyor (`/project/[id]`)
- [ ] Klip indirme çalışıyor
- [ ] iyzico checkout formu açılıyor
- [ ] iyzico callback redirect çalışıyor
- [ ] Sentry test: `throw new Error("test")` → Sentry'de görünüyor

### Performance

- [ ] Vercel Analytics açık (Dashboard → Analytics → Enable)
- [ ] Core Web Vitals: LCP < 2.5s, CLS < 0.1
- [ ] API routes P95 < 500ms (Vercel Functions tab)

---

## Monitoring

### Vercel Dashboard

- Functions → Logs: API route hataları
- Analytics: Web vitals ve sayfa görüntülemeleri
- Speed Insights: Performans metrikleri

### Worker Logs

```bash
# Railway
railway logs

# Docker
docker compose logs -f worker

# Render
# Dashboard → Logs tab
```

### Key log events to watch

```
[worker] Redis connected ✓           — startup OK
[worker] process-video job XXX completed — video OK
[worker] process-video job XXX failed  — investigate immediately
[billing/callback] User XXX upgraded to PRO — payment OK
```

### Sentry Alerts (önerilen)

1. Sentry → Alerts → New Alert Rule
2. Trigger: `event.level = error AND event.environment = production`
3. Action: Email / Slack notification
4. Threshold: 5+ errors in 1 hour

---

## Disaster Recovery

### Database backup

Supabase → Database → Backups: günlük otomatik backup (7 gün).

Manuel backup:
```bash
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d).sql
```

### R2 data

Cloudflare R2 → Settings → Object Lifecycle: 90 gün sonra eski klipleri sil.

### Redis

BullMQ işleri Redis'te tutulur. Redis restart → aktif job'lar yeniden kuyruğa alınır (BullMQ'nun stalled job recovery'si sayesinde).

Upstash otomatik backup yapar.
