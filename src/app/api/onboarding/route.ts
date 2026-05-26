/**
 * /api/onboarding
 *
 * POST — submit onboarding answers, AI generates 3 starter ProjectTemplates,
 *        persists them + marks user as onboarded.
 *
 * Body:
 *   {
 *     niche: string,
 *     audience: string,
 *     goal: string,
 *     skipTemplateCreation?: boolean  // if true, mark onboarded but no templates
 *   }
 *
 * Auth: signed-in user. Cost: 0 credits (sigorta için kayıt başına 1 kez).
 * Rate limit: 5/day/user (prevents abuse of free AI calls).
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { Prisma } from "@prisma/client";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse, successResponse } from "@/lib/validations";
import { getPrompt } from "@/lib/prompts";
import { log } from "@/lib/logger";

const bodySchema = z.object({
  niche: z.string().min(2).max(120),
  audience: z.string().min(2).max(200),
  goal: z.string().min(2).max(200),
  skipTemplateCreation: z.boolean().default(false),
});

interface TemplateOut {
  name: string;
  outputLanguage: string;
  subtitleStyle: string;
  targetDuration: number;
  hashtagSeed: string[];
  tone: string;
  audience: string;
}

function sanitizeTemplates(parsed: unknown): TemplateOut[] {
  if (!parsed || typeof parsed !== "object") return [];
  const obj = parsed as { templates?: unknown[] };
  if (!Array.isArray(obj.templates)) return [];
  return obj.templates
    .filter((t): t is Record<string, unknown> => !!t && typeof t === "object")
    .map((t) => ({
      name: typeof t.name === "string" ? t.name.slice(0, 80) : "",
      outputLanguage: ["tr", "en", "auto"].includes(t.outputLanguage as string)
        ? (t.outputLanguage as string)
        : "tr",
      subtitleStyle: ["tiktok", "bold", "minimal", "none"].includes(
        t.subtitleStyle as string
      )
        ? (t.subtitleStyle as string)
        : "tiktok",
      targetDuration:
        typeof t.targetDuration === "number"
          ? Math.max(10, Math.min(120, Math.round(t.targetDuration)))
          : 30,
      hashtagSeed: Array.isArray(t.hashtagSeed)
        ? (t.hashtagSeed as unknown[])
            .filter((h): h is string => typeof h === "string")
            .map((h) => h.replace(/^#+/, "").trim())
            .filter(Boolean)
            .slice(0, 10)
        : [],
      tone: typeof t.tone === "string" ? t.tone.slice(0, 60) : "",
      audience: typeof t.audience === "string" ? t.audience.slice(0, 120) : "",
    }))
    .filter((t) => t.name.length > 0)
    .slice(0, 3);
}

export async function POST(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`onboarding:${authUser.id}`, 5, 86400);
  if (!rl.success) {
    return NextResponse.json(errorResponse("Çok fazla istek."), {
      status: 429,
      headers: rateLimitHeaders(rl),
    });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(errorResponse("Geçersiz JSON"), { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(errorResponse("Geçersiz veri"), { status: 400 });
  }

  // Mark onboarded + save niche immediately so the user can skip the rest
  await prisma.user.update({
    where: { id: authUser.id },
    data: {
      onboardedAt: new Date(),
      niche: parsed.data.niche.slice(0, 120),
    },
  });

  if (parsed.data.skipTemplateCreation) {
    return NextResponse.json(
      successResponse({
        onboarded: true,
        templatesCreated: 0,
      }),
      { headers: rateLimitHeaders(rl) }
    );
  }

  // Generate 3 starter templates
  const userMsg = `niche: ${parsed.data.niche}
audience: ${parsed.data.audience}
goal: ${parsed.data.goal}`;

  const prompt = getPrompt("onboardingTemplates", { userId: authUser.id });

  let templates: TemplateOut[] = [];
  try {
    const completion = await openai().chat.completions.create({
      model: prompt.model,
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: userMsg },
      ],
      temperature: prompt.temperature,
      max_tokens: prompt.maxTokens,
      response_format: { type: "json_object" },
    });
    const raw = completion.choices[0]?.message?.content?.trim() ?? "{}";
    templates = sanitizeTemplates(JSON.parse(raw));
  } catch (err) {
    log.warn("onboarding.template_gen_failed", {
      userId: authUser.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  if (templates.length === 0) {
    // Don't fail — user is already onboarded. Just return empty.
    return NextResponse.json(
      successResponse({
        onboarded: true,
        templatesCreated: 0,
        note: "Şablon üretilemedi, daha sonra /templates'ten manual ekleyebilirsin.",
      }),
      { headers: rateLimitHeaders(rl) }
    );
  }

  // Persist — first one becomes default
  await prisma.$transaction(async (tx) => {
    // Clear existing default
    await tx.projectTemplate.updateMany({
      where: { userId: authUser.id, isDefault: true },
      data: { isDefault: false },
    });
    for (let i = 0; i < templates.length; i++) {
      const t = templates[i];
      await tx.projectTemplate.create({
        data: {
          userId: authUser.id,
          name: t.name,
          outputLanguage: t.outputLanguage,
          subtitleStyle: t.subtitleStyle,
          targetDuration: t.targetDuration,
          hashtagSeed: t.hashtagSeed,
          promptOverrides: {
            tone: t.tone,
            audience: t.audience,
          } as Prisma.InputJsonValue,
          isDefault: i === 0,
        },
      });
    }
  });

  log.info("onboarding.completed", {
    userId: authUser.id,
    templates: templates.length,
  });

  return NextResponse.json(
    successResponse({
      onboarded: true,
      templatesCreated: templates.length,
      templates,
    }),
    { headers: rateLimitHeaders(rl) }
  );
}
