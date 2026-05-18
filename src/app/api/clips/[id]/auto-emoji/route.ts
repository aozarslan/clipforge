/**
 * POST /api/clips/[id]/auto-emoji
 *
 * Adds context-aware emojis to the clip's caption using GPT-4o-mini.
 * Pure caption enhancement — doesn't rewrite the text, just sprinkles
 * 2-5 relevant emojis in natural positions.
 *
 * Differentiation: TR-first prompt understands cultural context (vs. generic
 * 🔥🚀 spam from competitors).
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

const SYSTEM_PROMPT = `Sen Türkçe sosyal medya yazarı asistanısın. Görevin: verilen caption'a 2-5 adet bağlama uygun emoji eklemek.

KURALLAR:
- Caption'ın metnini DEĞİŞTİRME, sadece emoji ekle
- Emoji konumu doğal olsun (cümle sonu, vurgulu kelime sonrası)
- TR sosyal medyada gerçekten kullanılan emojiler tercih et
- Spor: 💪🏋️⚽🔥 / Komedi: 😂🤣🎭 / İş: 💼📈💡 / Yemek: 🍕🔥👨‍🍳 / Tech: 💻🚀⚡ / Müzik: 🎵🎤🔥
- Aşırıya kaçma — fazla emoji = ucuz görünür
- Caption Türkçe değilse, dili koru ve uygun emoji ekle

Sadece emoji'leri eklenmiş halini döndür, ek açıklama yapma.`;

export async function POST(_request: NextRequest, { params }: Params) {
  const { id: clipId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // Fetch clip + verify ownership
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      caption: true,
      hook: true,
      project: { select: { userId: true } },
    },
  });

  if (!clip || clip.project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const currentCaption = extractText(clip.caption);
  if (!currentCaption) {
    return NextResponse.json(errorResponse("Bu klipte caption yok"), { status: 400 });
  }

  // Idempotency-ish: if caption already has 3+ emojis, skip
  const emojiCount = [...currentCaption].filter((ch) => /\p{Emoji_Presentation}/u.test(ch)).length;
  if (emojiCount >= 3) {
    return NextResponse.json(
      successResponse({ caption: currentCaption, added: 0, skipped: true })
    );
  }

  // Call GPT-4o-mini
  let enhanced: string;
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: currentCaption },
      ],
      temperature: 0.4,
      max_tokens: 400,
    });
    enhanced = completion.choices[0]?.message?.content?.trim() ?? currentCaption;
  } catch (err) {
    console.error("[auto-emoji] OpenAI error:", err);
    return NextResponse.json(
      errorResponse("Emoji üretilemedi. Tekrar dene."),
      { status: 502 }
    );
  }

  // Safety: if model returned something wildly different (length 2x or less than 0.5x),
  // fall back to original — likely hallucinated.
  const lengthRatio = enhanced.length / Math.max(1, currentCaption.length);
  if (lengthRatio < 0.5 || lengthRatio > 2.5) {
    console.warn(`[auto-emoji] Suspicious length ratio ${lengthRatio.toFixed(2)} — reverting`);
    enhanced = currentCaption;
  }

  const newEmojiCount = [...enhanced].filter((ch) => /\p{Emoji_Presentation}/u.test(ch)).length;
  const added = Math.max(0, newEmojiCount - emojiCount);

  // Persist updated caption (preserves the JSON shape)
  await prisma.clip.update({
    where: { id: clipId },
    data: {
      caption: { text: enhanced } as object,
    },
  });

  return NextResponse.json(
    successResponse({ caption: enhanced, added, skipped: false })
  );
}
