/**
 * POST /api/scripts/generate
 *
 * AI Script Writer — kullanıcıdan konu + parametreler alır, viral mekanik
 * kullanarak 30/60/90 saniyelik TR sosyal medya senaryosu üretir.
 *
 * Çıktı yapısı:
 *   - hook (1 cümle, ilk 3 saniye, scroll-stopper)
 *   - beats (3-5 adet kısa cümle, kronolojik akış)
 *   - cta (son cümle, paylaşım/yorum tetikler)
 *   - estimatedDuration (saniye)
 *   - readingPace (kelime/dakika)
 *   - performanceTip (kayıt sırasında uygulanacak ipucu)
 *
 * Bu **yepyeni teknoloji**: rakipler MEVCUT videodan klip çıkarır. Biz
 * "konuşulmamış" konudan içerik üretiyoruz. Senaryoyu telefonla okuyup
 * kaydeden kullanıcı doğrudan kliplenebilir video elde eder.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { openai } from "@/lib/openai";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { log } from "@/lib/logger";

const bodySchema = z.object({
  topic: z.string().trim().min(5, "Konu en az 5 karakter").max(500, "Konu en fazla 500 karakter"),
  duration: z.enum(["short", "medium", "long"]).optional().default("medium"),
  tone: z.enum(["viral", "egitici", "samimi", "iddiali", "mizahi", "gizem"]).optional().default("viral"),
  audience: z.enum(["genc", "profesyonel", "girisimci", "anne_baba", "ogrenci", "herkes"]).optional().default("herkes"),
  language: z.enum(["tr", "en"]).optional().default("tr"),
});

interface ScriptResult {
  hook: string;
  beats: string[];
  cta: string;
  estimatedDuration: number;
  readingPace: string;
  performanceTip: string;
  fullScript: string; // joined for "read me" view
  expectedViralPattern: string; // örn: "loss aversion + curiosity gap"
}

const DURATION_MAP: Record<string, { sec: number; words: number; beats: number }> = {
  short: { sec: 30, words: 75, beats: 3 },
  medium: { sec: 60, words: 150, beats: 4 },
  long: { sec: 90, words: 225, beats: 5 },
};

const TONE_GUIDE: Record<string, string> = {
  viral: "TikTok pattern interrupt + curiosity gap + loss aversion. Cliffhanger.",
  egitici: "Net öğretici, 'işte gerçek şu' tonu. Sıralı + somut.",
  samimi: "Konuşma diliyle, kişisel deneyim üzerinden. Birinci tekil.",
  iddiali: "Tartışmalı pozisyon al, savun. Karşıt görüş çağrıştır.",
  mizahi: "Komedi zamanlaması, ironi, kendinle dalga geç. Punchline ile bitir.",
  gizem: "Soru-cevap, açıklanmamış detay. İzleyiciyi sonuna kadar bekletir.",
};

const AUDIENCE_GUIDE: Record<string, string> = {
  genc: "Gen-Z/genç Y kuşağı — slang OK ama Türkçe, dijital referanslar",
  profesyonel: "İş insanı / uzman — bilgi yoğun, yetkili ton",
  girisimci: "Startup/girişim — büyüme, başarısızlık, hayal kırıklığı temaları",
  anne_baba: "30-45 yaş ebeveyn — günlük yaşam, çocuk, ev ekonomisi",
  ogrenci: "Üniversite/lise — sınav, kariyer, sosyal hayat",
  herkes: "Geniş kitle — basit dil, evrensel temalar",
};

function parseJson(raw: string): Record<string, unknown> | null {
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

export async function POST(req: NextRequest) {
  // Auth (logged-in only, this consumes 1 credit equivalent)
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  // Rate limit: 20 script per user per 10 minutes
  const rl = await rateLimit(`scripts:gen:${authUser.id}`, 20, 600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Birkaç dakika bekleyip tekrar dene."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await req.json());
  } catch (err) {
    return NextResponse.json(errorResponse(err), { status: 400 });
  }

  const cfg = DURATION_MAP[body.duration];
  const langLabel = body.language === "tr" ? "Türkçe" : "İngilizce";

  const systemPrompt = `Sen ${langLabel} sosyal medya viral içerik senaryo yazarısın. TikTok, Reels ve YouTube Shorts için 30-90 saniyelik kısa video senaryoları yazıyorsun.

Hedef: Bir kişinin önündeki kameraya bakıp doğrudan okuyabileceği, AKICI, KONUŞMA DİLİNDE, scroll-stopping bir senaryo.

PARAMETRELER:
- Süre: ${cfg.sec} saniye (yaklaşık ${cfg.words} kelime, normal konuşma hızı)
- Bölüm sayısı: 1 hook + ${cfg.beats - 1} ana vuruş + 1 CTA = ${cfg.beats + 1} kısım
- Ton: ${TONE_GUIDE[body.tone]}
- Hedef kitle: ${AUDIENCE_GUIDE[body.audience]}

KURALLAR:
1. **Hook** (ilk 3 saniye, ~8-12 kelime): pattern interrupt, scroll-stopping, soru/iddia/şok. Asla "Merhaba ben..." gibi başlama.
2. **Beats** (ana vuruşlar, her biri ~15-25 kelime): kronolojik akış, her cümle bir önceki cümleye bağlanmalı. Listeleme yapma, hikaye anlat.
3. **CTA** (son cümle, ~10-15 kelime): yorum/share/follow tetikler. "Yorumlara senin görüşün ne yaz" tipinde net.
4. ${langLabel} konuşma diliyle — "yapıyorum/yapıyoruz" değil "yapıyom/yapıoz" gibi doğal — AMA OKUNAKLI olmalı (kullanıcı okuyacak).
5. Her cümle kameraya bakıp söyleyebilecek, nefes alabilecek uzunlukta olmalı.

ÇIKTI (sadece geçerli JSON, başka şey yok):
{
  "hook": "...",
  "beats": ["beat 1", "beat 2", "beat 3"${cfg.beats >= 4 ? ', "beat 4"' : ""}${cfg.beats >= 5 ? ', "beat 5"' : ""}],
  "cta": "...",
  "performanceTip": "Kayıt sırasında dikkat etmesi gereken 1 ipucu (örn: 'Hook'u söylerken kameraya yakın gel, sonra hafif geriye çekil')",
  "expectedViralPattern": "Bu senaryonun hangi viral mekaniği kullandığı (örn: 'curiosity gap + loss aversion')"
}`;

  const userPrompt = `Konu: ${body.topic}

Yukarıdaki konuya, parametrelere ve kurallara uygun şekilde senaryoyu üret. ${langLabel} olsun, doğal konuşma akıcılığı en yüksek öncelik.`;

  let parsed: Record<string, unknown> | null = null;
  try {
    const completion = await openai().chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.85,
      max_tokens: 1200,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "";
    parsed = parseJson(raw);
  } catch (err) {
    log.error("scripts.generate.openai_failed", err, { userId: authUser.id, topic: body.topic });
    return NextResponse.json(
      errorResponse("AI senaryo üretemedi. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  if (
    !parsed ||
    typeof parsed.hook !== "string" ||
    !Array.isArray(parsed.beats) ||
    typeof parsed.cta !== "string"
  ) {
    log.warn("scripts.generate.invalid_json", { userId: authUser.id });
    return NextResponse.json(
      errorResponse("AI yanıtı geçersiz format. Tekrar dene."),
      { status: 502, headers: rateLimitHeaders(rl) }
    );
  }

  const beats = (parsed.beats as unknown[]).map(String).slice(0, cfg.beats);
  const fullScript = [parsed.hook as string, ...beats, parsed.cta as string].join("\n\n");
  // Rough word count check
  const wordCount = fullScript.split(/\s+/).length;
  const readingPace = `${Math.round((wordCount / cfg.sec) * 60)} kelime/dakika`;

  const result: ScriptResult = {
    hook: parsed.hook as string,
    beats,
    cta: parsed.cta as string,
    estimatedDuration: cfg.sec,
    readingPace,
    performanceTip: typeof parsed.performanceTip === "string" ? parsed.performanceTip : "",
    expectedViralPattern:
      typeof parsed.expectedViralPattern === "string" ? parsed.expectedViralPattern : "",
    fullScript,
  };

  log.info("scripts.generate.success", {
    userId: authUser.id,
    topic: body.topic.slice(0, 60),
    duration: body.duration,
    tone: body.tone,
    wordCount,
  });

  return NextResponse.json(successResponse(result), { headers: rateLimitHeaders(rl) });
}
