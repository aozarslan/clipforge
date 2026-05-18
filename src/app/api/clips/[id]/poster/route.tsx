/**
 * GET /api/clips/[id]/poster
 *
 * Returns a 1080x1080 PNG quote card optimized for Instagram feed / X / LinkedIn
 * sharing. Different aspect ratio than the OG image (which is 1200x630 landscape).
 *
 * Auth: clip owner OR public (anyone with the clip ID can see the poster —
 * matches /share/[clipId] visibility rules).
 *
 * Cached aggressively — the content is static per clip ID.
 */

import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

export async function GET(_req: Request, { params }: Params) {
  const { id: clipId } = await params;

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

  if (!clip || clip.status !== "READY") {
    return new Response("Not found", { status: 404 });
  }

  const hookText = extractText(clip.hook);
  const captionText = extractText(clip.caption) || clip.title || "Viral Klip";
  const score = clip.viralScore != null ? Math.round(clip.viralScore) : null;
  const dur = Math.round(clip.duration);

  const headline = hookText || captionText;
  const headlineTruncated = headline.length > 160 ? headline.slice(0, 157) + "…" : headline;
  const headlineSize = headlineTruncated.length < 50 ? 88 : headlineTruncated.length < 100 ? 70 : 56;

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
          padding: 80,
        }}
      >
        {/* Background gradient orbs */}
        <div
          style={{
            position: "absolute",
            top: -200,
            left: -150,
            width: 700,
            height: 700,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(139,92,246,0.45) 0%, transparent 65%)",
            filter: "blur(100px)",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: -250,
            right: -200,
            width: 750,
            height: 750,
            borderRadius: 9999,
            background:
              "radial-gradient(circle, rgba(236,72,153,0.35) 0%, transparent 65%)",
            filter: "blur(120px)",
          }}
        />

        {/* Big quote mark */}
        <div
          style={{
            position: "absolute",
            top: 60,
            left: 70,
            fontSize: 220,
            fontWeight: 900,
            color: "rgba(167,139,250,0.18)",
            lineHeight: 0.8,
            fontFamily: "Georgia, serif",
            zIndex: 1,
          }}
        >
          "
        </div>

        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            zIndex: 2,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              background: "linear-gradient(135deg, #8b5cf6, #ec4899)",
              borderRadius: 16,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 26,
              fontWeight: 900,
              color: "white",
              letterSpacing: "-0.04em",
            }}
          >
            CF
          </div>
          <span
            style={{
              fontSize: 30,
              fontWeight: 700,
              color: "white",
              letterSpacing: "-0.02em",
            }}
          >
            ClipForge
          </span>
        </div>

        {/* Main headline (vertically centered) */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            zIndex: 2,
            marginTop: 40,
            marginBottom: 40,
          }}
        >
          <div
            style={{
              fontSize: headlineSize,
              fontWeight: 900,
              color: "white",
              letterSpacing: "-0.03em",
              lineHeight: 1.08,
              textShadow: "0 4px 24px rgba(0,0,0,0.6)",
              maxWidth: 920,
            }}
          >
            {headlineTruncated}
          </div>
        </div>

        {/* Bottom metadata row */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 18,
            zIndex: 2,
          }}
        >
          {score != null && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                background: "rgba(139,92,246,0.18)",
                border: "2px solid rgba(139,92,246,0.55)",
                borderRadius: 100,
                padding: "14px 28px",
                fontSize: 28,
                fontWeight: 700,
                color: "#c4b5fd",
              }}
            >
              <span style={{ fontSize: 30 }}>🔥</span>
              Viral {score}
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
              padding: "14px 28px",
              fontSize: 26,
              fontWeight: 600,
              color: "#d4d4d8",
            }}
          >
            {dur}s
          </div>
          <span
            style={{
              marginLeft: "auto",
              fontSize: 22,
              color: "#71717a",
              fontWeight: 500,
            }}
          >
            clipforge.app
          </span>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1080,
      headers: {
        // Cache aggressively — content is static per clip ID.
        // CDN caches for 1 day, browser caches for 1 hour.
        "Cache-Control": "public, max-age=3600, s-maxage=86400, immutable",
        "Content-Disposition": `inline; filename="clipforge_${clipId}_poster.png"`,
      },
    }
  );
}
