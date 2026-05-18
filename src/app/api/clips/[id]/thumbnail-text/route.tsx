/**
 * GET /api/clips/[id]/thumbnail-text
 *
 * Auto-generated thumbnail with text overlay for YouTube Shorts.
 * Uses the clip's hook + viral score, overlays on gradient background.
 * 1280x720 (YouTube Shorts video thumbnail).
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
      select: { title: true, hook: true, viralScore: true, status: true },
    })
    .catch(() => null);

  if (!clip || clip.status !== "READY") {
    return new Response("Not found", { status: 404 });
  }

  const hookText = extractText(clip.hook) || clip.title || "Viral Klip";
  const headline = hookText.length > 80 ? hookText.slice(0, 77) + "…" : hookText;
  const score = clip.viralScore != null ? Math.round(clip.viralScore) : null;
  const headlineSize = headline.length < 40 ? 80 : headline.length < 70 ? 64 : 52;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background: "linear-gradient(135deg, #1e0a40 0%, #6d28d9 40%, #db2777 100%)",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
          padding: 56,
        }}
      >
        {/* Light pattern */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 30% 50%, rgba(255,255,255,0.18) 0%, transparent 50%)",
          }}
        />

        {/* Content */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            height: "100%",
            zIndex: 1,
          }}
        >
          <div
            style={{
              fontSize: headlineSize,
              fontWeight: 900,
              color: "white",
              letterSpacing: "-0.04em",
              lineHeight: 1.05,
              textShadow: "0 8px 30px rgba(0,0,0,0.6)",
              maxWidth: 1100,
            }}
          >
            {headline}
          </div>

          {score != null && (
            <div
              style={{
                marginTop: 32,
                display: "flex",
                alignItems: "center",
                gap: 16,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  background: "rgba(0,0,0,0.4)",
                  border: "2px solid rgba(255,255,255,0.4)",
                  borderRadius: 100,
                  padding: "12px 26px",
                  fontSize: 28,
                  fontWeight: 800,
                  color: "white",
                  backdropFilter: "blur(8px)",
                }}
              >
                🔥 {score}
              </div>
              <span
                style={{
                  fontSize: 22,
                  color: "rgba(255,255,255,0.7)",
                  fontWeight: 600,
                }}
              >
                Viral Skor
              </span>
            </div>
          )}
        </div>

        {/* Bottom brand */}
        <div
          style={{
            position: "absolute",
            bottom: 32,
            right: 56,
            display: "flex",
            alignItems: "center",
            gap: 8,
            zIndex: 1,
            opacity: 0.7,
          }}
        >
          <div
            style={{
              width: 32,
              height: 32,
              background: "linear-gradient(135deg, #8b5cf6, #ec4899)",
              borderRadius: 8,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 14,
              fontWeight: 900,
              color: "white",
            }}
          >
            CF
          </div>
          <span style={{ fontSize: 18, color: "white", fontWeight: 700 }}>ClipForge</span>
        </div>
      </div>
    ),
    {
      width: 1280,
      height: 720,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, immutable",
        "Content-Disposition": `inline; filename="clipforge_${clipId}_thumbnail.png"`,
      },
    }
  );
}
