/**
 * GET /api/clips/[id]/insights
 *
 * Returns an AI-generated viral analysis for a clip:
 *  - 3 strengths (why it could perform well)
 *  - 2 risks (what could hold it back)
 *  - 1 actionable suggestion
 *
 * Costs ~$0.002 per call (GPT-4o-mini). Not cached — each click re-evaluates
 * with the current caption/hook/hashtags so users see updates after edits.
 *
 * Differentiation: agencies use this to justify clip picks to clients
 * ("AI says this hook lands because it triggers loss-aversion in TR audiences").
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { errorResponse, successResponse } from "@/lib/validations";

type Params = { params: Promise<{ id: string }> };

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

const SYSTEM_PROMPT = `Sen Türk sosyal medya viral içerik analisti uzmanısın. TikTok, Reels ve YouTube Shorts için kısa video performans tahmini yaparsın.

Sana bir klip metadata'sı verilecek: caption, hook, viral skor, süre. Senden istenen:

1. **Güçlü yönler (3 madde):** Bu klibin TikTok/Reels/Shorts'ta neden viral olabileceğini, somut viral mekaniklerle açıkla (örn: "loss aversion tetikliyor", "pattern interrupt yapıyor", "TR audiencein güveniyor ifadesi", "scroll stop hook'u var")

2. **Riskler (2 madde):** Klibin performansını düşürebilecek noktalar (örn: "ilk 1 saniye zayıf", "hook fazla genel", "platform algoritması ile uyumsuz format")

3. **Öneri (1 cümle):** Hızlıca yapılabilecek somut bir iyileştirme

KURALLAR:
- TR sosyal medya kültürünü, viral mekanikleri ve algoritma davranışını bil
- Genel "iyi içerik" lafları kullanma — somut, eyleme dönük cinslerden konuş
- Her bullet 1-2 cümle, kısa ve net
- Yapay zeka jargonu yok ("sentiment analysis" gibi terimler yerine "duygu", "merak" vb. kullan)

ÇIKTI FORMATI (yalnızca JSON, başka şey yok):
{
  "strengths": ["...", "...", "..."],
  "risks": ["...", "..."],
  "suggestion": "..."
}`;

interface Insights {
  strengths: string[];
  risks: string[];
  suggestion: string;
}

function parseInsights(raw: string): Insights | null {
  try {
    // Clean any code-fence wrappers the model might add
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned);
    if (
      Array.isArray(parsed.strengths) &&
      Array.isArray(parsed.risks) &&
      typeof parsed.suggestion === "string"
    ) {
      return {
        strengths: parsed.strengths.slice(0, 3).map(String),
        risks: parsed.risks.slice(0, 2).map(String),
        suggestion: String(parsed.suggestion),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      hashtags: true,
      viralScore: true,
      duration: true,
      project: { select: { userId: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // Build the user message — give the model everything that matters.
  const captionText = extractText(clip.caption) || clip.title || "";
  const hookText = extractText(clip.hook);
  const userMsg = [
    `Caption: ${captionText || "(yok)"}`,
    `Hook: ${hookText || "(yok)"}`,
    `Viral skor (AI): ${clip.viralScore ?? "?"}/100`,
    `Süre: ${Math.round(clip.duration)} saniye`,
    `Hashtag sayısı: ${clip.hashtags.length}`,
    clip.hashtags.length > 0 ? `Hashtag örnekleri: ${clip.hashtags.slice(0, 6).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let insights: Insights | null = null;
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMsg },
      ],
      temperature: 0.6,
      max_tokens: 700,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim();
    if (raw) {
      insights = parseInsights(raw);
    }
  } catch (err) {
    console.error("[insights] OpenAI error:", err);
    return NextResponse.json(
      errorResponse("Analiz üretilemedi. Tekrar dene."),
      { status: 502 }
    );
  }

  if (!insights) {
    return NextResponse.json(
      errorResponse("AI yanıtı geçersiz format. Tekrar dene."),
      { status: 502 }
    );
  }

  return NextResponse.json(successResponse(insights));
}
