/**
 * POST /api/demo/generate
 *
 * Public (no-auth) AI demo endpoint. Accepts a short text snippet and returns
 * AI-generated hook + caption + hashtags. Sells the product to anonymous
 * visitors without forcing signup.
 *
 * Strategi: konuyla ilgili tek mesajla AI'ın ne kadar iyi olduğunu göster →
 * "Tam pipeline için kayıt ol" CTA → conversion.
 *
 * Rate limit: 5 istek / IP / 10 dakika (anonim kullanım için makul, abuse'i önler).
 *
 * Body: { text: string, category?: string }
 * Returns: { hook, caption, hashtags, emojiCaption }
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { suggestTrendingHashtags } from "@/lib/trendHashtags";

const bodySchema = z.object({
  text: z.string().trim().min(20, "En az 20 karakter").max(2000, "En fazla 2000 karakter"),
  category: z
    .enum(["genel", "podcast", "komedi", "fitness", "egitim", "is", "yemek"])
    .optional()
    .default("genel"),
});

// Hardcoded suggestion seeds per category for trend hashtag fallback
const CATEGORY_SEEDS: Record<string, string> = {
  genel: "trend video",
  podcast: "podcast sohbet",
  komedi: "komik mizah",
  fitness: "fitness spor antrenman",
  egitim: "eğitim öğrenme ipucu",
  is: "iş girişim",
  yemek: "yemek tarif lezzet",
};

interface DemoResult {
  hook: string;
  caption: string;
  emojiCaption: string;
  hashtags: string[];
}

function parseJson(raw: string): { hook?: string; caption?: string } | null {
  try {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

const SYSTEM_PROMPT = `Sen Türk sosyal medya viral içerik üretici asistanısın. TikTok, Reels, YouTube Shorts için scroll-stopping içerik yazarsın.

Sana bir metin (örnek: transkript, fikir, açıklama) verilecek. Görevin:
1. **hook** (1 cümle, scroll-stopping, viral pattern — örnek: "Bunu şimdi öğrenmesen 10 yıl pişman olursun")
2. **caption** (1-3 cümle, Türkçe, doğal akıcı, CTA'lı)

Kurallar:
- Türkçe sosyal medya kültürünü bil (loss aversion, pattern interrupt, curiosity gap)
- "İçerik üretici" gibi yapay laflar kullanma
- TikTok TR audience'i hedefle
- Hook 80 karakteri geçmesin

ÇIKTI (sadece valid JSON):
{ "hook": "...", "caption": "..." }`;

async function generateEmojiVersion(caption: string): Promise<string> {
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "Verilen Türkçe caption'a 2-5 adet bağlama uygun emoji ekle. Metni değiştirme, sadece emoji ekle. Sadece emojili halini döndür.",
        },
        { role: "user", content: caption },
      ],
      temperature: 0.4,
      max_tokens: 400,
    });
    const out = completion.choices[0]?.message?.content?.trim() ?? caption;
    const ratio = out.length / Math.max(1, caption.length);
    if (ratio < 0.5 || ratio > 2.5) return caption;
    return out;
  } catch {
    return caption;
  }
}

export async function POST(request: NextRequest) {
  // Rate limit by IP — anonymous endpoint needs abuse protection.
  // Falls back to "anonymous" if Vercel doesn't set the header (dev).
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "anonymous";
  const rl = await rateLimit(`demo:generate:${ip}`, 5, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. 10 dakika bekleyip tekrar dene."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  // Call GPT-4o-mini for hook + caption
  let hook = "";
  let caption = "";
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Kategori: ${body.category}\n\nMetin:\n${body.text}` },
      ],
      temperature: 0.75,
      max_tokens: 500,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    const parsed = parseJson(raw);
    if (parsed) {
      hook = String(parsed.hook ?? "").slice(0, 120);
      caption = String(parsed.caption ?? "").slice(0, 500);
    }
  } catch (err) {
    console.error("[demo/generate] OpenAI error:", err);
    return NextResponse.json(
      errorResponse("AI yanıt veremedi. 30 saniye sonra tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  if (!hook || !caption) {
    return NextResponse.json(
      errorResponse("AI yanıtı geçersiz. Lütfen daha uzun bir metin ver."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  // Hashtag suggestion via existing engine
  const seed = CATEGORY_SEEDS[body.category] + " " + body.text.slice(0, 200);
  const { hashtags } = suggestTrendingHashtags(seed, [], 10);

  // Emoji-enhanced caption (parallel-ish; cheap)
  const emojiCaption = await generateEmojiVersion(caption);

  const result: DemoResult = {
    hook,
    caption,
    emojiCaption,
    hashtags,
  };

  return NextResponse.json(successResponse(result), {
    headers: rateLimitHeaders(rl),
  });
}
