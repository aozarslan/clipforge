import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "ClipForge — Uzun Videoları Viral Kliplere Dönüştür";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OGImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#09090b",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Background gradient */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(ellipse 80% 60% at 50% 0%, rgba(139,92,246,0.25) 0%, transparent 70%)",
          }}
        />

        {/* Grid pattern overlay */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(139,92,246,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(139,92,246,0.06) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
        />

        {/* Logo mark */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            marginBottom: "32px",
          }}
        >
          <div
            style={{
              width: 52,
              height: 52,
              background: "#7c3aed",
              borderRadius: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path
                d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <span
            style={{
              fontSize: 34,
              fontWeight: 800,
              color: "white",
              letterSpacing: "-0.02em",
            }}
          >
            ClipForge
          </span>
        </div>

        {/* Main headline — Satori (next/og) requires display:flex on any
            <div> with multiple children. We use flex-wrap so the highlighted
            span can break naturally. */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: "0 14px",
            fontSize: 58,
            fontWeight: 900,
            color: "white",
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
            maxWidth: 900,
            marginBottom: 20,
          }}
        >
          <span>Uzun Videoları</span>
          <span style={{ color: "#a78bfa" }}>Viral Kliplere</span>
          <span>Dönüştür</span>
        </div>

        {/* Sub */}
        <div
          style={{
            fontSize: 24,
            color: "#71717a",
            textAlign: "center",
            marginBottom: 44,
          }}
        >
          AI destekli · 3 dakikada · Sıfır editing bilgisi
        </div>

        {/* Feature pills */}
        <div style={{ display: "flex", gap: 12 }}>
          {["🎯 AI Klip Seçimi", "✍️ Otomatik Caption", "📱 TikTok · Reels · Shorts"].map(
            (text) => (
              <div
                key={text}
                style={{
                  background: "rgba(139,92,246,0.12)",
                  border: "1px solid rgba(139,92,246,0.3)",
                  borderRadius: 100,
                  padding: "8px 20px",
                  fontSize: 18,
                  color: "#c4b5fd",
                  fontWeight: 600,
                }}
              >
                {text}
              </div>
            )
          )}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
