/**
 * Dynamic OG image for shared clip pages.
 *
 * Next.js convention: a file named `opengraph-image.tsx` co-located with the
 * page produces a stable, edge-rendered OG image at `<page>/opengraph-image`.
 * Replaces the previous presigned-thumbnail approach with a branded quote
 * card that includes caption + viral score — much better for social sharing
 * (LinkedIn, Twitter, WhatsApp previews).
 *
 * NOTE: We use `runtime = "nodejs"` instead of edge because Prisma's
 * standard client is incompatible with Vercel Edge runtime. The latency
 * tradeoff is acceptable since OG images are cached aggressively by crawlers.
 */

import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const alt = "ClipForge — Paylaşılan Klip";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

export default async function ShareClipOG({
  params,
}: {
  params: Promise<{ clipId: string }>;
}) {
  const { clipId } = await params;
  const clip = await prisma.clip
    .findUnique({
      where: { id: clipId },
      select: {
        id: true,
        title: true,
        caption: true,
        hook: true,
        viralScore: true,
        duration: true,
        status: true,
      },
    })
    .catch(() => null);

  // Fallback if clip missing — branded "klip bulunamadı" card
  if (!clip || clip.status !== "READY") {
    return new ImageResponse(<NotFoundCard />, { ...size });
  }

  const hookText = extractText(clip.hook);
  const captionText = extractText(clip.caption) || clip.title || "Viral Klip";
  const score = clip.viralScore != null ? Math.round(clip.viralScore) : null;
  const dur = Math.round(clip.duration);

  // Headline priority: hook (most attention-grabbing) > caption
  const headline = hookText || captionText;
  const headlineTruncated = headline.length > 140 ? headline.slice(0, 137) + "…" : headline;
  // Headline larger when shorter (better aesthetics)
  const headlineSize = headlineTruncated.length < 60 ? 64 : headlineTruncated.length < 100 ? 52 : 44;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "#09090b",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
          padding: 64,
        }}
      >
        {/* Background gradient orbs */}
        <div
          style={{
            position: "absolute",
            top: -180,
            left: -100,
            width: 500,
            height: 500,
            borderRadius: 9999,
            background: "radial-gradient(circle, rgba(139,92,246,0.35) 0%, transparent 70%)",
            filter: "blur(80px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -200,
            right: -120,
            width: 520,
            height: 520,
            borderRadius: 9999,
            background: "radial-gradient(circle, rgba(236,72,153,0.25) 0%, transparent 70%)",
            filter: "blur(90px)",
          }}
        />

        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            zIndex: 1,
          }}
        >
          <div
            style={{
              width: 44,
              height: 44,
              background: "linear-gradient(135deg, #8b5cf6, #ec4899)",
              borderRadius: 12,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 22,
              fontWeight: 900,
              color: "white",
              letterSpacing: "-0.04em",
            }}
          >
            CF
          </div>
          <span
            style={{
              fontSize: 24,
              fontWeight: 700,
              color: "white",
              letterSpacing: "-0.02em",
            }}
          >
            ClipForge
          </span>
          <span
            style={{
              marginLeft: "auto",
              fontSize: 16,
              color: "#71717a",
              fontWeight: 500,
            }}
          >
            paylaşılan klip
          </span>
        </div>

        {/* Main headline */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            zIndex: 1,
            marginTop: 24,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              fontSize: headlineSize,
              fontWeight: 900,
              color: "white",
              letterSpacing: "-0.03em",
              lineHeight: 1.1,
              maxWidth: 1000,
              textShadow: "0 4px 20px rgba(0,0,0,0.5)",
            }}
          >
            <span style={{ color: "#a78bfa", marginRight: 12 }}>"</span>
            {headlineTruncated}
            <span style={{ color: "#a78bfa", marginLeft: 8 }}>"</span>
          </div>
        </div>

        {/* Bottom metadata row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            zIndex: 1,
          }}
        >
          {score != null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                background: "rgba(139,92,246,0.15)",
                border: "2px solid rgba(139,92,246,0.5)",
                borderRadius: 100,
                padding: "10px 22px",
                fontSize: 22,
                fontWeight: 700,
                color: "#c4b5fd",
              }}
            >
              <span style={{ fontSize: 24 }}>🔥</span>
              Viral Skor: {score}
            </div>
          )}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: "rgba(255,255,255,0.06)",
              border: "1px solid rgba(255,255,255,0.1)",
              borderRadius: 100,
              padding: "10px 22px",
              fontSize: 20,
              fontWeight: 600,
              color: "#d4d4d8",
            }}
          >
            {dur}s
          </div>
          <span
            style={{
              marginLeft: "auto",
              fontSize: 18,
              color: "#71717a",
              fontWeight: 500,
            }}
          >
            clipforge.app
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}

function NotFoundCard() {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#09090b",
        fontFamily: "system-ui, sans-serif",
        color: "white",
        flexDirection: "column",
        gap: 16,
      }}
    >
      <div style={{ fontSize: 48, fontWeight: 900 }}>Klip bulunamadı</div>
      <div style={{ fontSize: 22, color: "#71717a" }}>ClipForge</div>
    </div>
  );
}
