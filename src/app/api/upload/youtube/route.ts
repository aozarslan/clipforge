import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { downloadYoutubeQueue, type DownloadYoutubeJobData } from "@/lib/queue";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { parseYoutubeUrl } from "@/lib/youtube-url";

const bodySchema = z.object({
  url: z
    .string()
    .trim()
    .min(1, "YouTube URL'i boş")
    .refine((v) => parseYoutubeUrl(v) !== null, {
      message:
        "Geçersiz YouTube linki. Örnek: https://www.youtube.com/watch?v=... veya https://youtu.be/...",
    }),
  // Output language for AI-generated content (captions/hooks/hashtags).
  // "auto" = match the transcript's detected language.
  outputLanguage: z.enum(["tr", "en", "auto"]).optional().default("tr"),
  // Burn-in subtitle style. "none" skips subtitle generation.
  subtitleStyle: z.enum(["tiktok", "bold", "minimal", "none"]).optional().default("tiktok"),
});

export async function POST(request: NextRequest) {
  // Outer try/catch to ensure ANY error gets a real message (not a generic "An unexpected error").
  try {
    // 1. Auth
    const authUser = await getServerUser();
    if (!authUser) {
      return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
    }

    // 2. Rate limit — 5 YouTube imports per 10 minutes per user
    const rl = await rateLimit(`upload:youtube:${authUser.id}`, 5, 600);
    if (!rl.success) {
      return NextResponse.json(
        errorResponse("Çok fazla istek. 10 dakika bekleyip tekrar dene."),
        { status: 429, headers: rateLimitHeaders(rl) }
      );
    }

    // 3. Parse & validate body
    let body: z.infer<typeof bodySchema>;
    try {
      body = bodySchema.parse(await request.json());
    } catch (err) {
      console.error("[upload/youtube] Body validation failed:", err);
      return NextResponse.json(errorResponse(err), { status: 400 });
    }

    // Normalize URL to canonical form so yt-dlp gets a clean input.
    const parsed = parseYoutubeUrl(body.url);
    if (!parsed) {
      // Should never hit (refine already caught it), but defensive.
      return NextResponse.json(
        errorResponse("URL parse edilemedi"),
        { status: 400 }
      );
    }
    const canonicalUrl = parsed.canonicalUrl;

    // 4. Fetch user from DB
    const user = await prisma.user.findUnique({ where: { id: authUser.id } });
    if (!user) {
      console.error(`[upload/youtube] User row missing for auth id ${authUser.id}`);
      return NextResponse.json(
        errorResponse("Kullanıcı kaydı bulunamadı. Çıkış yapıp tekrar giriş yap."),
        { status: 404 }
      );
    }

    // 5. Credit check
    if (user.creditsUsed >= user.creditsLimit) {
      return NextResponse.json(
        errorResponse("Kredi limitin doldu. Planı yükselt veya gelecek ay bekle."),
        { status: 402 }
      );
    }

    // 6. Create Project record
    let project: { id: string };
    try {
      project = await prisma.project.create({
        data: {
          userId: user.id,
          sourceUrl: canonicalUrl,
          status: "QUEUED",
          outputLanguage: body.outputLanguage,
          subtitleStyle: body.subtitleStyle,
        },
        select: { id: true },
      });
    } catch (err) {
      console.error("[upload/youtube] Project create failed:", err);
      return NextResponse.json(
        errorResponse("Proje veritabanına yazılamadı. Tekrar dene."),
        { status: 500 }
      );
    }

    // 7. Dispatch BullMQ job
    try {
      const jobData: DownloadYoutubeJobData = {
        projectId: project.id,
        userId: user.id,
        url: canonicalUrl,
      };

      await downloadYoutubeQueue.add("download-youtube", jobData, {
        jobId: `yt-${project.id}`, // idempotent — prevents duplicate jobs
      });
    } catch (err) {
      // Rollback project if queue dispatch fails
      await prisma.project.delete({ where: { id: project.id } }).catch(() => null);
      console.error("[upload/youtube] Queue dispatch error:", err);
      const msg =
        err instanceof Error
          ? `Kuyruğa eklenemedi: ${err.message}`
          : "Redis/BullMQ kuyruğuna erişilemedi. Worker çalıştığından emin ol.";
      return NextResponse.json(errorResponse(msg), { status: 500 });
    }

    return NextResponse.json(
      successResponse({ projectId: project.id }),
      { headers: rateLimitHeaders(rl) }
    );
  } catch (err) {
    // Unexpected uncaught — give the user the real message, not a generic one.
    console.error("[upload/youtube] Uncaught error:", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
