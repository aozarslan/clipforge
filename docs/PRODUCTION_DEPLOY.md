# Production Deploy Guide

Step-by-step ClipForge'u canlıya alma.

## Pre-flight

Önce bunlar olmalı:

- [ ] Supabase Frankfurt projesi (uqmdrangmjfzykmgljtd) — DB ayakta, auth açık
- [ ] Upstash Redis — eu-west-1, TLS enable, password rotate edildi
- [ ] Cloudflare R2 bucket — clipforge-uploads, public URL hazır
- [ ] OpenAI API key — restrict edilmiş project key (sadece bizim project'e)
- [ ] Domain alındı — clipforge.app veya başka
- [ ] GitHub repo — code committed, secrets `.env.local`'de değil

## Adım 1 — GitHub repo kur

```bash
cd /Users/cornerback30/Desktop/content-repurpose-ai/clipforge
git status          # local commits temiz mi?
git remote -v       # origin set edilmiş mi?

# Eğer remote yoksa:
gh repo create aozarslan/clipforge --private --source=. --remote=origin
git push -u origin main
```

`.gitignore` kontrol: `.env`, `.env.local`, `node_modules`, `.next` ignore edildi mi? Edilmemişse hemen ekle, secret leak olur.

## Adım 2 — Vercel deploy (web app)

### CLI ile

```bash
npm install -g vercel
cd /Users/cornerback30/Desktop/content-repurpose-ai/clipforge
vercel link        # ilk seferde repo'yu Vercel projesiyle bağlar
vercel             # deploy preview
```

### Veya Vercel dashboard

1. https://vercel.com/new → GitHub repo seç (aozarslan/clipforge)
2. **Framework Preset:** Next.js (otomatik algılanır)
3. **Root Directory:** kök
4. **Build Command:** zaten `vercel.json`'da set (`prisma generate && next build`)
5. **Output:** otomatik
6. **Region:** `fra1` (vercel.json'dan gelir)

### Vercel Environment Variables

Project Settings → Environment Variables'a şunları ekle (her birini **Production** scope'a):

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
DATABASE_URL
DIRECT_URL
UPSTASH_REDIS_URL
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
CLOUDFLARE_ACCOUNT_ID
R2_ACCESS_KEY_ID
R2_SECRET_ACCESS_KEY
R2_BUCKET_NAME
R2_PUBLIC_URL
OPENAI_API_KEY
IYZICO_API_KEY
IYZICO_SECRET_KEY
IYZICO_URI
IYZICO_CALLBACK_URL
NEXT_PUBLIC_APP_URL
NODE_ENV=production
```

Bunlar `.env.local`'inde mevcut. **Tek tek kopyala**, Vercel'in CLI ile bulk import yapma — yanlış parse eder.

### Custom Domain

1. Vercel project → **Domains** → **Add Domain**
2. `clipforge.app` (veya seçtiğin) yaz
3. Vercel'in verdiği DNS kayıtlarını domain registrar'da set et (A / CNAME)
4. ~5 dk sonra SSL otomatik aktif

### Auth URL güncelle (Supabase)

Domain ayağa kalktıktan sonra:
- Supabase → **Authentication → URL Configuration**
- **Site URL:** `https://clipforge.app` (production)
- **Redirect URLs:** `https://clipforge.app/**`, `http://localhost:3000/**`

## Adım 3 — Railway deploy (worker)

### Setup

1. https://railway.com → **New Project** → **Deploy from GitHub repo**
2. Repo seç (aozarslan/clipforge)
3. Railway `railway.json`'u algılar → Dockerfile.worker ile build başlar (3-5 dk)
4. **Variables** sekmesinde Vercel'deki tüm env vars'ı kopyala (worker bu env'leri kullanır):
   - Tüm `DATABASE_URL`, `UPSTASH_*`, `R2_*`, `OPENAI_API_KEY`
   - **Hariç:** `NEXT_PUBLIC_*` (frontend için, worker'da gerekmez)
   - **Hariç:** `NEXT_PUBLIC_APP_URL`
5. Build başarılı olunca worker `Listening for jobs…` log'unu görürsün

### Scaling

Free tier 500 saat/ay verir, MVP test için yeter. Production trafik geldiğinde:
- **Vertical:** 1GB → 2GB RAM (FFmpeg + MediaPipe için)
- **Horizontal:** 1 → 2 replica (BullMQ concurrency artırır)

### Health check

Railway her 30sn'de bir worker'a ping atar. Worker yanıt vermezse otomatik restart. `Dockerfile.worker` HEALTHCHECK direktifi mevcut.

## Adım 4 — Smoke test (production)

Domain çalışınca:

```bash
# Localhost'tan production smoke
NEXT_PUBLIC_SUPABASE_URL="https://uqmdrangmjfzykmgljtd.supabase.co" \
DATABASE_URL="..." \
UPSTASH_REDIS_URL="rediss://..." \
OPENAI_API_KEY="sk-..." \
npm run smoke
```

Hepsi yeşil olmalı. Sonra:
1. `https://clipforge.app/login` → magic link signup
2. `/new` → kısa Türkçe video gönder
3. Pipeline tamamlanıyor mu izle (Railway logs)
4. Klipler dashboard'da görünüyor mu

## Adım 5 — Monitoring + Alerts

### Sentry (zaten kurulu, sadece DSN gerek)

1. https://sentry.io → ClipForge organization → new project (Next.js)
2. Project Settings → Client Keys (DSN) → kopyala
3. Vercel + Railway env vars'a ekle:
   ```
   SENTRY_DSN=https://...@sentry.io/...
   SENTRY_ORG=clipforge
   SENTRY_PROJECT=clipforge-web
   SENTRY_AUTH_TOKEN=...
   ```
4. Sentry'de Alerts → "Hata oranı > 5/dakika" rule kur → e-mail'ine push

### Vercel Analytics

Vercel project → Analytics → Enable. Free tier 100k page views/ay.

### Railway Metrics

Built-in. Project → Metrics → CPU/RAM/network. Worker container OOM riski varsa dashboard'da görürsün.

## Adım 6 — Domain DNS records (registrar'da set et)

Vercel'in verdiği kayıtlar genelde:

```
Type    Name    Value                                   TTL
A       @       76.76.21.21                             Auto
CNAME   www     cname.vercel-dns.com                    Auto
```

SSL Vercel tarafından otomatik. Let's Encrypt cert ~5 dk içinde aktif.

## Adım 7 — Rollback prep

Eğer production canlandıktan sonra critical bug çıkarsa:

```bash
vercel rollback              # Vercel: önceki deployment'a dön
railway down                 # Railway: worker durdur
```

Veya:
- Vercel dashboard → Deployments → eski deployment → **Promote to Production**

## Common Issues

| Hata | Sebep | Çözüm |
|---|---|---|
| Magic link redirect 404 | Supabase Site URL set edilmedi | Authentication → URL Configuration → Site URL |
| Worker `spawn ffmpeg ENOENT` | Dockerfile build hatası | Railway logs → build aşamasında ffmpeg install başarısız mı |
| Prisma `Can't reach DB` | Frankfurt connection_limit 1 | DATABASE_URL'de `?pgbouncer=true&connection_limit=10` |
| 500 on `/pricing` | iyzipay bundle | `next.config.ts` → `serverExternalPackages: ["iyzipay"]` (zaten var) |
| OpenAI `429 rate limit` | Daily limit aşıldı | OpenAI dashboard → usage tier yükselt veya parallel concurrency düşür |

## Post-Launch Checklist

- [ ] First user signed up via production URL
- [ ] First clip generated end-to-end
- [ ] Vercel + Railway logs temiz
- [ ] Sentry'de 0 unresolved error
- [ ] Custom domain SSL ✓
- [ ] iyzico merchant production keys (sandbox'tan geç)
- [ ] Rate limiting aktif (`src/lib/rate-limit.ts` endpoint'lere wire'lı)
- [ ] Backup stratejisi: Supabase otomatik daily backup (Pro tier)
- [ ] CSP headers prod'da aktif (vercel.json'da var)

## Cost Estimate (1000 active users)

| Service | Tier | Aylık $ |
|---|---|---|
| Vercel | Pro | $20 |
| Railway | Hobby+ | $20 |
| Supabase | Pro | $25 |
| Upstash Redis | Pay-as-you-go | $10 |
| Cloudflare R2 | Standard | $15 (storage + ops) |
| OpenAI | Usage-based | $200-500 |
| **Toplam** | | **~$300-600** |

Bu 1000 aktif kullanıcı yapar. Revenue: 1000 × $5 average = $5000/mo → 80%+ margin.
