# Google OAuth Setup (Supabase Frankfurt)

Magic link şu an çalışıyor — Google OAuth optional. İstediğin zaman 10-15 dakikada kur.

## 1. Google Cloud Console — OAuth Client

1. https://console.cloud.google.com/apis/credentials → **Create Credentials** → **OAuth client ID**
2. Application type: **Web application**
3. Name: **ClipForge Web**
4. **Authorized JavaScript origins:**
   - `http://localhost:3000` (dev)
   - `https://YOUR-DOMAIN.com` (production'da ekleyeceksin)
5. **Authorized redirect URIs:**
   - `https://uqmdrangmjfzykmgljtd.supabase.co/auth/v1/callback`
   - Bu URL Supabase'in callback'i — birazdan oradan tam URL'i de teyit edeceksin
6. **Create** → modal'da **Client ID** ve **Client Secret** gösterilir → kopyala, sakla

## 2. Supabase — Provider'ı aç

1. Supabase dashboard → **Authentication → Providers**
2. **Google** kartını bul → **Enable**
3. **Client ID** ve **Client Secret** alanlarını doldur
4. **"Callback URL (for OAuth)"** alanında kopyalanabilir URL var — Google Console'da Authorized redirect URI'lara onu eklediğinden emin ol
5. **Save**

## 3. Test

`http://localhost:3000/login` → Google butonuna tıkla → consent screen → callback → dashboard.

## Production'da

Custom domain aldıktan sonra:
- Google Console → OAuth client → Authorized origins/redirect URIs'a production URL'i ekle
- Supabase → Authentication → URL Configuration → Site URL'i production URL'i yap
- Vercel env vars'ta `NEXT_PUBLIC_SUPABASE_URL` aynı, Supabase aynı projeyi kullanıyor

## Troubleshooting

| Hata | Sebep | Çözüm |
|---|---|---|
| `validation_failed: provider is not enabled` | Supabase'de Google toggle off | Enable et |
| `redirect_uri_mismatch` | Google'da redirect URI eksik | Supabase callback URL'i ekle |
| `Origin not allowed` | Google'da origin eksik | Authorized origins'a ekle |
| Login sonrası 404 | Supabase Site URL yanlış | URL Configuration → Site URL set et |
