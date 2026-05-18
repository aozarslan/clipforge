/**
 * GET /api/activity?limit=30
 *
 * Personal activity feed. Aggregates the user's UsageLog events into a
 * human-readable timeline. Used by the inbox / dashboard widget.
 *
 * Events surfaced:
 *   - clip generated
 *   - hook variant picked
 *   - feedback given (positive / negative)
 *   - voice-over synthesized
 *   - aspect render queued / completed
 *   - schedule changes
 *   - referrals rewarded
 *
 * Auth: signed-in user.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";

const VISIBLE_ACTIONS = [
  "clip_feedback",
  "hook_variant_picked",
  "render_aspect_requested",
  "render_aspect_completed",
  "voiceover",
  "ai_prompt_used",
  "title_variants_generated",
  "comment_drafted",
  "caption_generated",
];

interface ActivityItem {
  id: string;
  action: string;
  createdAt: string;
  summary: string;
  href: string | null;
  metadata: Record<string, unknown>;
}

interface FeedbackMeta {
  clipId?: string;
  rating?: "positive" | "negative";
  target?: string;
}

interface HookPickMeta {
  pattern?: string;
  position?: number;
  promptVersion?: string;
}

interface RenderMeta {
  clipId?: string;
  aspect?: string;
}

interface VoiceoverMeta {
  chars?: number;
  provider?: string;
  durationEstimateSec?: number;
}

interface PromptMeta {
  promptKey?: string;
  version?: string;
}

function summarize(action: string, m: Record<string, unknown>): { text: string; href: string | null } {
  switch (action) {
    case "clip_feedback": {
      const fm = m as FeedbackMeta;
      const tone = fm.rating === "positive" ? "👍" : "👎";
      return {
        text: `${tone} ${fm.target ?? "klibe"} geri bildirim verdin`,
        href: fm.clipId ? `/share/${fm.clipId}` : null,
      };
    }
    case "hook_variant_picked": {
      const hm = m as HookPickMeta;
      return {
        text: `Hook A/B'den "${hm.pattern}" kalıbını seçtin`,
        href: null,
      };
    }
    case "render_aspect_requested": {
      const rm = m as RenderMeta;
      return {
        text: `${rm.aspect} aspect render kuyruğa alındı`,
        href: rm.clipId ? `/share/${rm.clipId}` : null,
      };
    }
    case "render_aspect_completed": {
      const rm = m as RenderMeta;
      return {
        text: `🎬 ${rm.aspect} render hazır`,
        href: rm.clipId ? `/share/${rm.clipId}` : null,
      };
    }
    case "voiceover": {
      const vm = m as VoiceoverMeta;
      return {
        text: `🔊 Voice-over üretildi (${vm.durationEstimateSec ?? "?"}s, ${vm.provider})`,
        href: null,
      };
    }
    case "ai_prompt_used": {
      const pm = m as PromptMeta;
      return {
        text: `🧬 ${pm.promptKey} ${pm.version} çağrıldı`,
        href: null,
      };
    }
    case "title_variants_generated":
      return { text: "📝 Başlık varyantları üretildi", href: null };
    case "comment_drafted":
      return { text: "💬 Yorum cevabı üretildi", href: null };
    case "caption_generated":
      return { text: "✨ Caption Studio çalıştırıldı", href: "/captions" };
    default:
      return { text: action, href: null };
  }
}

export async function GET(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const limit = Math.min(
    100,
    Math.max(1, Number(req.nextUrl.searchParams.get("limit") ?? 30))
  );

  const rows = await prisma.usageLog.findMany({
    where: {
      userId: authUser.id,
      action: { in: VISIBLE_ACTIONS },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      action: true,
      createdAt: true,
      metadata: true,
    },
  });

  const items: ActivityItem[] = rows.map((r) => {
    const m = (r.metadata as Record<string, unknown> | null) ?? {};
    const { text, href } = summarize(r.action, m);
    return {
      id: r.id,
      action: r.action,
      createdAt: r.createdAt.toISOString(),
      summary: text,
      href,
      metadata: m,
    };
  });

  return NextResponse.json(successResponse({ items }));
}
