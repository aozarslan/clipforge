/**
 * GET /api/social/tiktok/callback
 *
 * TikTok OAuth callback — kullanıcı TikTok'tan döndüğünde access token alır
 * ve SocialAccount tablosuna kaydeder.
 *
 * Akış:
 *   1. ?code + ?state geliyor
 *   2. State cookie ile karşılaştır (CSRF)
 *   3. code → access_token exchange (TikTok /v2/oauth/token/)
 *   4. /v2/user/info/ ile profile bilgilerini çek
 *   5. SocialAccount upsert (aynı user+platform+externalId varsa update)
 *   6. /settings'e yönlendir
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { log } from "@/lib/logger";

const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
const USERINFO_URL = "https://open.tiktokapis.com/v2/user/info/";

export async function GET(request: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? request.nextUrl.origin;
  const errorRedirect = (reason: string) =>
    NextResponse.redirect(`${appUrl}/settings?social_error=${encodeURIComponent(reason)}`);

  const authUser = await getServerUser();
  if (!authUser) return errorRedirect("oturum_yok");

  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    log.warn("tiktok.oauth.user_denied", { error: oauthError });
    return errorRedirect("kullanici_iptal");
  }

  if (!code || !state) {
    return errorRedirect("eksik_parametre");
  }

  // CSRF check
  const cookieState = request.cookies.get("tiktok_oauth_state")?.value;
  if (!cookieState || cookieState !== state) {
    log.warn("tiktok.oauth.state_mismatch", { userId: authUser.id });
    return errorRedirect("guvenlik_hatasi");
  }

  const clientKey = process.env.TIKTOK_CLIENT_KEY;
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET;
  if (!clientKey || !clientSecret) {
    return errorRedirect("yapilandirma_eksik");
  }

  // Exchange code → access_token
  let tokenData: {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    open_id: string;
    scope?: string;
  };

  try {
    const tokenRes = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: clientKey,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: `${appUrl}/api/social/tiktok/callback`,
      }),
    });

    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      log.error("tiktok.token_exchange_failed", new Error(`HTTP ${tokenRes.status}`), {
        userId: authUser.id,
        status: tokenRes.status,
        body: txt.slice(0, 200),
      });
      return errorRedirect("token_alinmadi");
    }

    tokenData = await tokenRes.json();
  } catch (err) {
    log.error("tiktok.token_exchange_threw", err, { userId: authUser.id });
    return errorRedirect("aglar_hatasi");
  }

  // Fetch user info
  let profile: { open_id: string; union_id?: string; username?: string; avatar_url?: string } = {
    open_id: tokenData.open_id,
  };

  try {
    const profileRes = await fetch(
      `${USERINFO_URL}?fields=open_id,union_id,username,avatar_url`,
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );
    if (profileRes.ok) {
      const json = await profileRes.json();
      const data = json?.data?.user;
      if (data) {
        profile = { ...profile, ...data };
      }
    }
  } catch {
    // Profile fetch is best-effort — token is what matters
  }

  // Persist or update
  const expiresAt = tokenData.expires_in
    ? new Date(Date.now() + tokenData.expires_in * 1000)
    : null;

  try {
    await prisma.socialAccount.upsert({
      where: {
        userId_platform_externalId: {
          userId: authUser.id,
          platform: "tiktok",
          externalId: tokenData.open_id,
        },
      },
      create: {
        userId: authUser.id,
        platform: "tiktok",
        externalId: tokenData.open_id,
        username: profile.username ?? null,
        avatarUrl: profile.avatar_url ?? null,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token ?? null,
        expiresAt,
        scopes: tokenData.scope ?? null,
        status: "active",
        lastSyncedAt: new Date(),
      },
      update: {
        username: profile.username ?? null,
        avatarUrl: profile.avatar_url ?? null,
        accessToken: tokenData.access_token,
        refreshToken: tokenData.refresh_token ?? undefined,
        expiresAt,
        scopes: tokenData.scope ?? null,
        status: "active",
        lastSyncedAt: new Date(),
      },
    });
  } catch (err) {
    log.error("tiktok.account_persist_failed", err, { userId: authUser.id });
    return errorRedirect("kayit_basarisiz");
  }

  log.info("tiktok.connected", {
    userId: authUser.id,
    tiktokUser: profile.username ?? profile.open_id,
  });

  // Clear state cookie, redirect to settings with success
  const success = NextResponse.redirect(`${appUrl}/settings?social_connected=tiktok`);
  success.cookies.delete("tiktok_oauth_state");
  return success;
}
