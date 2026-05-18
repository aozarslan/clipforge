/**
 * POST /api/projects/[id]/serial
 *
 * "AI Yönetmen / Serial Mode" — pazarda eşi olmayan yeni özellik.
 *
 * User N adet klip seçer (3-8 arası). Bu endpoint:
 *   1. Klipleri narrative flow'a göre sıralar (hook strength + content arc)
 *   2. Her bölüm için kısa intro/bridge metni üretir
 *   3. Haftalık posting takvimi önerir (Pzt/Çar/Cum vb.)
 *   4. Tüm serinin "açıklama" caption'unu yazar
 *
 * Konumlandırma: TikTok 2026 algoritması "watch time + return visits" sinyallerine
 * giderek daha çok ağırlık veriyor. Tek klip yerine SERİ kurmak = izleyiciyi
 * tekrar getiren içerik = algoritma dostu.
 *
 * Body: { clipIds: string[], goal?: "engagement"|"watch_time"|"discovery" }
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { errorResponse, successResponse } from "@/lib/validations";

type Params = { params: Promise<{ id: string }> };

const bodySchema = z.object({
  clipIds: z.array(z.string().cuid()).min(2).max(10),
  goal: z.enum(["engagement", "watch_time", "discovery"]).optional().default("watch_time"),
});

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

// ---------------------------------------------------------------------------
// Serial response shape
// ---------------------------------------------------------------------------

interface SerialEpisode {
  position: number; // 1-indexed
  clipId: string;
  postingDay: string; // e.g. "Pazartesi" / "1. gün"
  bridgeIntro: string; // Short text linking to previous episode
  reasoning: string; // Why this clip is at this position
}

interface SerialPlan {
  title: string;
  description: string;
  goal: "engagement" | "watch_time" | "discovery";
  episodes: SerialEpisode[];
  estimatedReach: string; // human-readable
  hashtagStrategy: string[];
}

// ---------------------------------------------------------------------------
// Goal-specific guidance
// ---------------------------------------------------------------------------

const GOAL_GUIDANCE: Record<string, string> = {
  engagement:
    "ETKİLEŞİM odaklı: ilk klip controversial/öğretici olsun, son klip provoke etsin (yorum açar). Bölüm araları soru bırakmalı.",
  watch_time:
    "İZLEME SÜRESİ odaklı: ilk klip en güçlü hook (return visit yaratır), ortadaki bölümler narrative arc, son klip catharsis. Cliffhanger kullanılmalı.",
  discovery:
    "KEŞFEDİLME odaklı: ilk klip viral skor en yüksek (TR algoritma boost), sonraki bölümler kategori-spesifik (niş izleyici çekme).",
};

const SCHEDULE_TEMPLATES: Record<number, string[]> = {
  2: ["Pazartesi", "Perşembe"],
  3: ["Pazartesi", "Çarşamba", "Cuma"],
  4: ["Pazartesi", "Çarşamba", "Cuma", "Pazar"],
  5: ["Pazartesi", "Salı", "Çarşamba", "Cuma", "Pazar"],
  6: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Pazar"],
  7: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"],
  8: ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar", "Pazartesi+1"],
};

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Fetch clips + verify ownership in one query
  const clips = await prisma.clip.findMany({
    where: {
      id: { in: body.clipIds },
      project: { userId: authUser.id, id: projectId },
      status: "READY",
    },
    select: {
      id: true,
      title: true,
      caption: true,
      hook: true,
      viralScore: true,
      duration: true,
      hashtags: true,
    },
  });

  if (clips.length !== body.clipIds.length) {
    return NextResponse.json(
      errorResponse("Bazı klipler bulunamadı veya henüz hazır değil."),
      { status: 400 }
    );
  }

  // Build LLM input: each clip's structured metadata
  const clipDigest = clips.map((c) => ({
    id: c.id,
    title: c.title ?? "(başlıksız)",
    caption: extractText(c.caption).slice(0, 200),
    hook: extractText(c.hook).slice(0, 150),
    viral: c.viralScore ?? 0,
    duration: Math.round(c.duration),
    hashtags: c.hashtags.slice(0, 6),
  }));

  const systemPrompt = `Sen sosyal medya seri içerik yönetmenisin. TikTok / Reels / Shorts algoritmalarını bilirsin.

Sana N adet klip metadata'sı verilecek. Görevin: bu klipleri haftalık bir DİZİ olarak organize etmek. Her klip bir "bölüm" olur.

HEDEFİN: ${GOAL_GUIDANCE[body.goal] ?? GOAL_GUIDANCE.watch_time}

KURALLAR:
1. Klipleri narrative arc'a göre SIRALA (anchor → build → peak → resolution)
2. Her bölüm için "bridgeIntro" üret — önceki bölüme bağ veren 1-cümle teaser
3. İLK bölüm en güçlü hook olmalı (return visit yaratır)
4. SON bölüm cliffhanger veya çağrıya bağ (yorum/share için)
5. Tüm seriye Türkçe "title" (kısa, 4-6 kelime) ve "description" (1-2 cümle CTA içeren) ver
6. "hashtagStrategy": 5-8 hashtag — tüm serinin marka tutarlılığı için aynı taglar
7. "estimatedReach": insancıl tahmin (örn: "10K-50K görüntülenme — viral patlama potansiyeli orta")

ÇIKTI: SADECE valid JSON, başka şey yok:
{
  "title": "...",
  "description": "...",
  "estimatedReach": "...",
  "hashtagStrategy": ["...", "..."],
  "episodes": [
    {
      "position": 1,
      "clipId": "...",
      "bridgeIntro": "...",
      "reasoning": "..."
    }
  ]
}`;

  const userPrompt = `KLİPLER (${clips.length} adet):

${clipDigest
  .map(
    (c, i) =>
      `[${i + 1}] ID: ${c.id}
Başlık: ${c.title}
Hook: ${c.hook || "(yok)"}
Caption: ${c.caption || "(yok)"}
Viral skor: ${c.viral}/100
Süre: ${c.duration}s
Hashtag: ${c.hashtags.join(", ") || "(yok)"}`
  )
  .join("\n\n")}

Lütfen bu ${clips.length} klibi DİZİ olarak organize et ve istenen formatta JSON döndür.`;

  let plan: SerialPlan | null = null;
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.65,
      max_tokens: 1800,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      // Light validation + enrichment with posting days
      if (
        typeof parsed.title === "string" &&
        typeof parsed.description === "string" &&
        Array.isArray(parsed.episodes)
      ) {
        const schedule = SCHEDULE_TEMPLATES[clips.length] ?? Array.from({ length: clips.length }, (_, i) => `${i + 1}. gün`);
        const validClipIdSet = new Set(clipDigest.map((c) => c.id));
        const sanitizedEpisodes: SerialEpisode[] = [];
        for (const ep of parsed.episodes as Array<Record<string, unknown>>) {
          const clipId = String(ep.clipId ?? "");
          if (!validClipIdSet.has(clipId)) continue;
          sanitizedEpisodes.push({
            position: sanitizedEpisodes.length + 1, // 1-indexed re-stamped
            clipId,
            postingDay: schedule[sanitizedEpisodes.length] ?? "—",
            bridgeIntro: String(ep.bridgeIntro ?? "").slice(0, 280),
            reasoning: String(ep.reasoning ?? "").slice(0, 280),
          });
        }
        // Ensure all clipIds appear at least once — fallback if AI dropped some
        const seenIds = new Set(sanitizedEpisodes.map((e) => e.clipId));
        for (const c of clipDigest) {
          if (!seenIds.has(c.id)) {
            sanitizedEpisodes.push({
              position: sanitizedEpisodes.length + 1,
              clipId: c.id,
              postingDay: schedule[sanitizedEpisodes.length] ?? "—",
              bridgeIntro: "(otomatik eklendi — AI bu klibi sıralamadı)",
              reasoning: "AI bu klibi atladı, sona eklendi.",
            });
          }
        }
        plan = {
          title: String(parsed.title).slice(0, 120),
          description: String(parsed.description).slice(0, 400),
          goal: body.goal,
          episodes: sanitizedEpisodes,
          estimatedReach: String(parsed.estimatedReach ?? "Tahmin yok").slice(0, 120),
          hashtagStrategy: Array.isArray(parsed.hashtagStrategy)
            ? (parsed.hashtagStrategy as unknown[]).map(String).slice(0, 10)
            : [],
        };
      }
    }
  } catch (err) {
    console.error("[serial] OpenAI/parse error:", err);
    return NextResponse.json(
      errorResponse("AI seri planı üretemedi. Tekrar dene."),
      { status: 502 }
    );
  }

  if (!plan) {
    return NextResponse.json(
      errorResponse("AI yanıtı geçersiz format. Tekrar dene."),
      { status: 502 }
    );
  }

  // Log usage (telemetry — feeds Memetic Engine v0)
  await prisma.usageLog
    .create({
      data: {
        userId: authUser.id,
        action: "serial_plan",
        creditsUsed: 0,
        metadata: {
          projectId,
          clipCount: clips.length,
          goal: body.goal,
          title: plan.title,
        } as object,
      },
    })
    .catch(() => null); // best-effort

  return NextResponse.json(successResponse(plan));
}
