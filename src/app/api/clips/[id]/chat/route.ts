/**
 * POST /api/clips/[id]/chat
 *
 * Conversational AI editor for a clip. User sends a natural-language instruction
 * ("hashtag'leri fitness'a çevir", "caption'a emoji ekle, hook'u daha agresif yap"),
 * GPT-4o-mini interprets and calls tools to mutate the clip.
 *
 * This is the "digital social media employee" — agencies/influencers can describe
 * edits in plain Turkish and the AI executes them. Competitors require manual UI
 * interaction; we expose a chat surface.
 *
 * Tool surface (v1):
 *   - editCaption(text)
 *   - editHook(text)
 *   - replaceHashtags(hashtags)
 *   - addHashtags(hashtags)
 *   - removeHashtags(hashtags)
 *   - applyAutoEmoji()
 *   - applyTrendHashtags()
 *
 * Body: { message: string }
 * Returns: { reply: string, actions: Action[], clip: UpdatedClipShape }
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { errorResponse, successResponse } from "@/lib/validations";
import { suggestTrendingHashtags } from "@/lib/trendHashtags";
import { recutClipQueue, type RecutClipJobData } from "@/lib/queue";

type Params = { params: Promise<{ id: string }> };

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

// ---------------------------------------------------------------------------
// Tool definitions — GPT-4o function-calling schema
// ---------------------------------------------------------------------------

const TOOLS = [
  {
    type: "function" as const,
    function: {
      name: "editCaption",
      description:
        "Klibin ana caption'ını tamamen yeni bir metinle değiştirir. Kullanıcı caption'ı düzenlemeyi/değiştirmeyi/yeniden yazmayı istediğinde kullan.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Yeni caption metni (Türkçe)" },
        },
        required: ["text"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "editHook",
      description:
        "Klibin birincil hook'unu yeni bir metinle değiştirir. Kullanıcı hook'u daha agresif/yumuşak/farklı yapmak istediğinde kullan.",
      parameters: {
        type: "object",
        properties: {
          text: { type: "string", description: "Yeni hook metni (Türkçe, kısa, scroll-stopping)" },
        },
        required: ["text"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "replaceHashtags",
      description:
        "Mevcut tüm hashtagleri silip yeni bir liste ile değiştirir. Kullanıcı 'hashtagleri tamamen değiştir' veya 'şu kategori için yeniden yaz' dediğinde kullan.",
      parameters: {
        type: "object",
        properties: {
          hashtags: {
            type: "array",
            items: { type: "string", description: "Hashtag (# olmadan)" },
            description: "Yeni hashtag listesi, # işareti olmadan",
          },
        },
        required: ["hashtags"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "addHashtags",
      description: "Mevcut hashtag listesine yenilerini ekler. Kullanıcı 'şu tagleri ekle' dediğinde kullan.",
      parameters: {
        type: "object",
        properties: {
          hashtags: {
            type: "array",
            items: { type: "string" },
            description: "Eklenecek hashtag listesi, # işareti olmadan",
          },
        },
        required: ["hashtags"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "removeHashtags",
      description: "Mevcut hashtag listesinden belirtilen tagleri siler.",
      parameters: {
        type: "object",
        properties: {
          hashtags: {
            type: "array",
            items: { type: "string" },
            description: "Silinecek hashtag listesi, # işareti olmadan",
          },
        },
        required: ["hashtags"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "applyAutoEmoji",
      description:
        "Caption'a otomatik 2-5 adet bağlama uygun emoji ekler. Kullanıcı 'emoji ekle' dediğinde kullan.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "applyTrendHashtags",
      description:
        "Türkçe trend hashtaglardan klibin kategorisine uygun 6 tanesini ekler.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "adjustClipRange",
      description:
        "Klibin başlangıç ve bitiş zamanlarını değiştirir. Worker'a job atar, video yeniden kesilir (sıfırdan render eder). Kullanıcı 'bu klibi X-Y saniye arası yap', 'son 5 saniyeyi at', 'başını kısalt' dediğinde kullan. Süre 3-90 saniye arası olmalı.",
      parameters: {
        type: "object",
        properties: {
          newStartTime: {
            type: "number",
            description: "Kaynak videoya göre yeni başlangıç saniyesi (>=0).",
          },
          newEndTime: {
            type: "number",
            description: "Kaynak videoya göre yeni bitiş saniyesi.",
          },
        },
        required: ["newStartTime", "newEndTime"],
      },
    },
  },
] as const;

// ---------------------------------------------------------------------------
// Action executors
// ---------------------------------------------------------------------------

type ActionRecord = { tool: string; summary: string };

interface ClipState {
  title: string | null;
  caption: { text: string };
  hook: { text: string; hooks?: unknown[] };
  hashtags: string[];
}

function normalizeTag(t: string): string {
  return t.replace(/^#+/, "").trim();
}

function dedupePreserveOrder(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const norm = normalizeTag(t).toLowerCase();
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      out.push(normalizeTag(t));
    }
  }
  return out;
}

async function runAutoEmojiInline(currentCaption: string): Promise<string> {
  const completion = await openai().chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content:
          "Sen Türk sosyal medya yazarı asistanısın. Verilen caption'a 2-5 adet bağlama uygun emoji ekle. Metni değiştirme, sadece emoji ekle. Sadece emojili halini döndür.",
      },
      { role: "user", content: currentCaption },
    ],
    temperature: 0.4,
    max_tokens: 400,
  });
  const out = completion.choices[0]?.message?.content?.trim() ?? currentCaption;
  // Sanity check length ratio
  const ratio = out.length / Math.max(1, currentCaption.length);
  if (ratio < 0.5 || ratio > 2.5) return currentCaption;
  return out;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  let body: { message?: string };
  try {
    body = (await request.json()) as { message?: string };
  } catch {
    return NextResponse.json(errorResponse("Invalid JSON"), { status: 400 });
  }
  const userMessage = body.message?.trim();
  if (!userMessage || userMessage.length > 800) {
    return NextResponse.json(
      errorResponse("Mesaj boş veya çok uzun (max 800 karakter)"),
      { status: 400 }
    );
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
      startTime: true,
      endTime: true,
      projectId: true,
      project: { select: { userId: true, duration: true, sourceFileKey: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  // Build the in-memory clip state we'll mutate as tools execute.
  const state: ClipState = {
    title: clip.title,
    caption: { text: extractText(clip.caption) },
    hook: { text: extractText(clip.hook), hooks: (clip.hook as { hooks?: unknown[] } | null)?.hooks },
    hashtags: [...clip.hashtags],
  };

  // System prompt — tells GPT what tools exist and the editing style we want.
  const sourceDur = clip.project.duration ?? 0;
  const systemPrompt = `Sen ClipForge'un AI editör asistanısın. Bir sosyal medya klibinin içeriğini Türkçe doğal dil ile düzenliyorsun.

ELİNDEKİ ARAÇLAR:
- editCaption: Caption'ı tamamen değiştir
- editHook: Hook'u tamamen değiştir
- replaceHashtags: Hashtagleri tamamen değiştir
- addHashtags: Yeni hashtagler ekle
- removeHashtags: Hashtagler sil
- applyAutoEmoji: Caption'a emoji ekle (no params)
- applyTrendHashtags: TR trend hashtag ekle (no params)
- adjustClipRange(newStartTime, newEndTime): Klibin video aralığını değiştir (yeniden render eder). Süre 3-90 sn arası olmalı, kaynak video sınırları içinde kalmalı.

KURALLAR:
- Birden fazla aksiyon istenirse hepsini SIRAYLA çağır (tek seferde birden çok tool call)
- Yeni metin üretirken Türkçe ol, TikTok/Reels viral tonunda (kısa, scroll-stopping)
- Caption ve hook yazarken klibin kontekstine (mevcut metin + viral skor) uygun olsun
- Tool çağırdıktan sonra kullanıcıya kısa (1-2 cümle) ne yaptığını Türkçe açıkla
- adjustClipRange'i çağırırken kullanıcı GÖRECELI ifade kullanırsa ("son 3 saniyeyi at", "başını 5 saniye kısalt") mevcut startTime/endTime'a göre hesapla
- Yeni range mevcut range içinde değilse de yapabilirsin (yeni klip de kaynak video sınırları içinde olduğu sürece)

MEVCUT KLİP:
- Başlık: ${state.title || "—"}
- Caption: "${state.caption.text || "(boş)"}"
- Hook: "${state.hook.text || "(boş)"}"
- Hashtag (${state.hashtags.length}): ${state.hashtags.slice(0, 10).join(", ") || "(boş)"}
- Viral skor: ${clip.viralScore ?? "?"}/100
- Mevcut range: ${Math.round(clip.startTime)}-${Math.round(clip.endTime)} saniye (toplam ${Math.round(clip.duration)}s)
- Kaynak video süresi: ${sourceDur ? `${sourceDur}s` : "bilinmiyor"}`;

  // Send to GPT with tool calling
  let aiReply = "";
  const actions: ActionRecord[] = [];
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ],
      tools: TOOLS as never,
      tool_choice: "auto",
      temperature: 0.5,
      max_tokens: 800,
    });

    const choice = completion.choices[0];
    aiReply = choice?.message?.content?.trim() ?? "";
    const toolCalls = choice?.message?.tool_calls ?? [];

    // Execute tools in order
    for (const tc of toolCalls) {
      if (tc.type !== "function") continue;
      const name = tc.function.name;
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc.function.arguments || "{}");
      } catch {
        // ignore malformed
      }

      switch (name) {
        case "editCaption": {
          const text = typeof args.text === "string" ? args.text.slice(0, 500) : "";
          if (text) {
            state.caption = { text };
            actions.push({ tool: "editCaption", summary: "Caption yeniden yazıldı" });
          }
          break;
        }
        case "editHook": {
          const text = typeof args.text === "string" ? args.text.slice(0, 200) : "";
          if (text) {
            state.hook = { ...state.hook, text };
            actions.push({ tool: "editHook", summary: "Hook değiştirildi" });
          }
          break;
        }
        case "replaceHashtags": {
          const tags = Array.isArray(args.hashtags) ? (args.hashtags as unknown[]).map(String) : [];
          state.hashtags = dedupePreserveOrder(tags).slice(0, 30);
          actions.push({
            tool: "replaceHashtags",
            summary: `${state.hashtags.length} hashtag ile değiştirildi`,
          });
          break;
        }
        case "addHashtags": {
          const tags = Array.isArray(args.hashtags) ? (args.hashtags as unknown[]).map(String) : [];
          state.hashtags = dedupePreserveOrder([...state.hashtags, ...tags]).slice(0, 30);
          actions.push({ tool: "addHashtags", summary: `${tags.length} hashtag eklendi` });
          break;
        }
        case "removeHashtags": {
          const remove = new Set(
            (Array.isArray(args.hashtags) ? (args.hashtags as unknown[]).map(String) : [])
              .map((t) => normalizeTag(t).toLowerCase())
          );
          const before = state.hashtags.length;
          state.hashtags = state.hashtags.filter((t) => !remove.has(normalizeTag(t).toLowerCase()));
          actions.push({
            tool: "removeHashtags",
            summary: `${before - state.hashtags.length} hashtag silindi`,
          });
          break;
        }
        case "applyAutoEmoji": {
          if (state.caption.text) {
            const next = await runAutoEmojiInline(state.caption.text).catch(() => state.caption.text);
            state.caption = { text: next };
            actions.push({ tool: "applyAutoEmoji", summary: "Caption'a emoji eklendi" });
          }
          break;
        }
        case "applyTrendHashtags": {
          const seed = `${state.title ?? ""} ${state.caption.text} ${state.hook.text}`;
          const { hashtags: suggested, category } = suggestTrendingHashtags(seed, state.hashtags, 6);
          state.hashtags = dedupePreserveOrder([...state.hashtags, ...suggested]).slice(0, 30);
          actions.push({
            tool: "applyTrendHashtags",
            summary: `${suggested.length} trend hashtag eklendi (kategori: ${category})`,
          });
          break;
        }
        case "adjustClipRange": {
          // Queue a worker re-cut job. The clip's status flips to PROCESSING
          // until the worker completes — UI shows a spinner.
          const rawStart = Number(args.newStartTime);
          const rawEnd = Number(args.newEndTime);
          if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawEnd <= rawStart) {
            actions.push({
              tool: "adjustClipRange",
              summary: "❌ Geçersiz zaman aralığı (bitiş > başlangıç olmalı)",
            });
            break;
          }
          const newDur = rawEnd - rawStart;
          if (newDur < 3 || newDur > 90) {
            actions.push({
              tool: "adjustClipRange",
              summary: `❌ Süre ${Math.round(newDur)}s — geçerli aralık 3-90 saniye`,
            });
            break;
          }
          if (!clip.project.sourceFileKey) {
            actions.push({
              tool: "adjustClipRange",
              summary: "❌ Kaynak video artık mevcut değil",
            });
            break;
          }
          if (sourceDur && rawEnd > sourceDur + 1) {
            actions.push({
              tool: "adjustClipRange",
              summary: `❌ ${Math.round(rawEnd)}s, kaynak video (${Math.round(sourceDur)}s) içinde değil`,
            });
            break;
          }

          // Enqueue the worker job
          try {
            const jobData: RecutClipJobData = {
              clipId: clip.id,
              projectId: clip.projectId,
              userId: authUser.id,
              newStartTime: rawStart,
              newEndTime: rawEnd,
            };
            await recutClipQueue.add(`recut-${clip.id}-${Date.now()}`, jobData, {
              attempts: 2,
              removeOnComplete: true,
              removeOnFail: 50,
            });
            // Mark clip as PROCESSING so the UI shows it's working
            await prisma.clip.update({
              where: { id: clip.id },
              data: { status: "PROCESSING" },
            });
            actions.push({
              tool: "adjustClipRange",
              summary: `🎬 Klip yeniden kesiliyor (${Math.round(rawStart)}s-${Math.round(rawEnd)}s, ${Math.round(newDur)}s) — 30 saniye içinde hazır`,
            });
          } catch (err) {
            console.error("[chat] enqueue recut failed:", err);
            actions.push({
              tool: "adjustClipRange",
              summary: "❌ İşlem kuyruğa alınamadı, daha sonra tekrar dene",
            });
          }
          break;
        }
      }
    }
  } catch (err) {
    console.error("[chat] OpenAI error:", err);
    return NextResponse.json(
      errorResponse("AI yanıt veremedi. Tekrar dene."),
      { status: 502 }
    );
  }

  // If no actions executed and no reply, prompt user to be more specific.
  if (actions.length === 0 && !aiReply) {
    aiReply =
      "Tam olarak ne yapmamı istediğini anlamadım. Örnek: 'caption'a emoji ekle', 'hook'u daha agresif yap', 'fitness hashtag'leri ekle'.";
  }

  // Persist state if anything changed
  if (actions.length > 0) {
    await prisma.clip.update({
      where: { id: clipId },
      data: {
        caption: { text: state.caption.text } as object,
        hook: { ...state.hook, text: state.hook.text } as object,
        hashtags: state.hashtags,
      },
    });
  }

  return NextResponse.json(
    successResponse({
      reply: aiReply || "Tamam, değişiklikleri uyguladım.",
      actions,
      clip: {
        id: clip.id,
        caption: state.caption,
        hook: { text: state.hook.text },
        hashtags: state.hashtags,
      },
    })
  );
}
