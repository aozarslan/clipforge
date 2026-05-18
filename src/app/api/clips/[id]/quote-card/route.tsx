/**
 * GET /api/clips/[id]/quote-card
 *
 * Twitter/X friendly quote card. Picks the most "tweetable" line from the
 * clip's transcript or caption, renders it large on a typographic card with
 * speaker attribution. 1200x675 (X/Twitter card spec).
 *
 * Use case: agency posts a teaser tweet with this image → click drives to
 * /share/[clipId]. Memorable quote = highest retweet rate.
 *
 * Selection algorithm (intentionally simple, no AI call):
 *   1. Split transcript into sentences.
 *   2. Score each: length (15-110 chars sweet spot), question-mark bonus,
 *      number presence bonus, "ben/biz/sen" personal pronoun bonus.
 *   3. Pick top-scoring sentence.
 *
 * Falls back to caption text or title if no transcript.
 */

import { ImageResponse } from "next/og";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

interface Segment {
  text: string;
  start?: number;
  end?: number;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

function transcriptText(json: unknown): string {
  if (!json) return "";
  if (typeof json === "string") return json;
  if (Array.isArray(json)) {
    return (json as Segment[])
      .map((s) => (typeof s?.text === "string" ? s.text : ""))
      .join(" ");
  }
  if (typeof json === "object") {
    const obj = json as { segments?: Segment[]; text?: string };
    if (Array.isArray(obj.segments)) {
      return obj.segments.map((s) => s.text ?? "").join(" ");
    }
    if (typeof obj.text === "string") return obj.text;
  }
  return "";
}

function splitSentences(t: string): string[] {
  return t
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 10);
}

const PRONOUNS = /\b(ben|biz|sen|siz|sana|seni|bizim|benim)\b/i;
const POWER_WORDS = /\b(asla|hiç|her zaman|sırrı|gizli|kimse|gerçek|aslında|bunu|şunu)\b/i;

function scoreSentence(s: string): number {
  const len = s.length;
  let score = 0;
  // Length sweet spot
  if (len >= 30 && len <= 110) score += 50;
  else if (len >= 15 && len <= 140) score += 25;
  else score += 5;
  if (/\?$/.test(s)) score += 15;
  if (/\d/.test(s)) score += 10;
  if (PRONOUNS.test(s)) score += 8;
  if (POWER_WORDS.test(s)) score += 12;
  // Penalize ALL CAPS or excessive punctuation
  if (s === s.toUpperCase()) score -= 20;
  return score;
}

function pickQuote(text: string): string | null {
  const sentences = splitSentences(text);
  if (sentences.length === 0) return null;
  let best = sentences[0];
  let bestScore = scoreSentence(best);
  for (const s of sentences.slice(1)) {
    const sc = scoreSentence(s);
    if (sc > bestScore) {
      best = s;
      bestScore = sc;
    }
  }
  return best;
}

export async function GET(_req: Request, { params }: Params) {
  const { id: clipId } = await params;

  const clip = await prisma.clip
    .findUnique({
      where: { id: clipId },
      select: {
        title: true,
        caption: true,
        hook: true,
        status: true,
        viralScore: true,
        project: { select: { title: true, transcript: true } },
      },
    })
    .catch(() => null);

  if (!clip || clip.status !== "READY") {
    return new Response("Not found", { status: 404 });
  }

  // Build candidate text: transcript > caption > hook > title
  const transcript = transcriptText(clip.project?.transcript);
  const captionText = extractText(clip.caption);
  const hookText = extractText(clip.hook);

  const quote =
    pickQuote(transcript) ??
    pickQuote(captionText) ??
    (hookText || clip.title || "Viral klip");

  const headline = quote.length > 200 ? quote.slice(0, 197) + "…" : quote;
  const fontSize =
    headline.length < 60
      ? 64
      : headline.length < 100
      ? 52
      : headline.length < 140
      ? 44
      : 36;

  const projectTitle = clip.project?.title ?? "ClipForge";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background:
            "linear-gradient(135deg, #0f0a1f 0%, #1e1532 35%, #2a1545 65%, #3d1c4a 100%)",
          fontFamily: "system-ui, sans-serif",
          position: "relative",
          padding: 64,
        }}
      >
        {/* Top accent */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 6,
            background: "linear-gradient(90deg, #8b5cf6 0%, #ec4899 50%, #f59e0b 100%)",
          }}
        />

        {/* Big quote glyph */}
        <div
          style={{
            position: "absolute",
            top: 36,
            left: 56,
            fontSize: 220,
            fontWeight: 900,
            color: "rgba(139, 92, 246, 0.18)",
            lineHeight: 0.8,
            fontFamily: "Georgia, serif",
          }}
        >
          “
        </div>

        {/* Quote */}
        <div
          style={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flex: 1,
            zIndex: 1,
            paddingTop: 28,
            paddingLeft: 16,
            paddingRight: 16,
          }}
        >
          <div
            style={{
              fontSize,
              fontWeight: 800,
              color: "white",
              letterSpacing: "-0.025em",
              lineHeight: 1.18,
              maxWidth: 1040,
              display: "flex",
            }}
          >
            {headline}
          </div>
        </div>

        {/* Footer: source + brand */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            paddingTop: 24,
            borderTop: "1px solid rgba(255,255,255,0.12)",
            zIndex: 1,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: "rgba(255,255,255,0.5)",
                letterSpacing: "0.2em",
                textTransform: "uppercase",
              }}
            >
              Klip alıntısı
            </span>
            <span
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: "rgba(255,255,255,0.9)",
              }}
            >
              {projectTitle.length > 50 ? projectTitle.slice(0, 47) + "…" : projectTitle}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 34,
                height: 34,
                background: "linear-gradient(135deg, #8b5cf6, #ec4899)",
                borderRadius: 9,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 13,
                fontWeight: 900,
                color: "white",
              }}
            >
              CF
            </div>
            <span style={{ fontSize: 22, color: "white", fontWeight: 800 }}>
              ClipForge
            </span>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 675,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400, immutable",
        "Content-Disposition": `inline; filename="clipforge_${clipId}_quote.png"`,
      },
    }
  );
}
