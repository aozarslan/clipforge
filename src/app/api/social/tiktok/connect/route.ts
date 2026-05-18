/**
 * GET /api/social/tiktok/connect
 *
 * TikTok OAuth başlatma — kullanıcıyı TikTok'un onay sayfasına yönlendirir.
 *
 * Akış:
 *   1. CSRF için state token üret + cookie'ye yaz
 *   2. TikTok authorize URL'ine yönlendir
 *   3. TikTok kullanıcıyı `/api/social/tiktok/callback`'a geri gönderir
 *
 * Bu endpoint TikTok App credentials (TIKTOK_CLIENT_KEY + TIKTOK_CLIENT_SECRET) GEREKTİRİR.
 * Şu an için stub — env tanımlı değilse "TikTok app henüz yapılandırılmadı" mesajı.
 *
 * Production setup adımları (kullanıcı için):
 *  1. https://developers.tiktok.com → Create App
 *  2. Login Kit + Insights API scope ekle
 *  3. Redirect URL: https://clipforge.app/api/social/tiktok/callback
 *  4. Client Key + Secret'ı .env'e ekle
 *  5. App review submit (production için zorunlu)
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { errorResponse } from "@/lib/validations";

const TIKTOK_AUTH_URL = "https://www.tiktok.com/v2/auth/authorize/";

// Scopes — minimum required for ground-truth analytics
const TIKTOK_SCOPES = [
  "user.info.basic",
  "user.info.profile",
  "user.info.stats", // analytics: follower count, like count
  "video.list", // own video list
  // "video.insights" gerekirse buraya eklenir (TikTok review onayı şart)
].join(",");

export async function GET(request: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;

  if (!clientKey) {
    // Stub mode — show config instructions instead of crashing
    return NextResponse.json(
      errorResponse(
        "TikTok bağlantısı henüz yapılandırılmadı. Yöneticiye danış: TIKTOK_CLIENT_KEY env değişkeni eksik."
      ),
      { status: 503 }
    );
  }

  // CSRF token — random + tied to user
  const state = crypto.randomUUID();

  // Build authorize URL
  const params = new URLSearchParams({
    client_key: clientKey,
    scope: TIKTOK_SCOPES,
    response_type: "code",
    redirect_uri: `${appUrl}/api/social/tiktok/callback`,
    state,
  });

  const authorizeUrl = `${TIKTOK_AUTH_URL}?${params.toString()}`;

  // Redirect + set state cookie (httpOnly, secure, 10min)
  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set("tiktok_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  return response;
}
