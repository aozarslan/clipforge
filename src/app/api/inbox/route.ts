/**
 * GET /api/inbox
 *
 * Notification center feed — surfaces the recent meaningful events that
 * happened to the current user. Different from raw UsageLog because we
 * curate which events become "notifications" (i.e. things the user would
 * want to see on a feed).
 *
 * Sources:
 *   1. Completed projects → "X projen hazır, N klip var"
 *   2. Recut clips → "X klibi yeniden kesildi"
 *   3. Recent shares of user's own clips → "X klibin paylaşıldı"
 *   4. Failed projects → "X projende hata oluştu"
 *   5. AI Chat completions → "AI editör X klibinde N değişiklik yaptı"
 *
 * Auth: required.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse, successResponse } from "@/lib/validations";

export interface InboxItem {
  id: string;
  type: "project_ready" | "project_failed" | "clip_shared" | "clip_recut" | "ai_action";
  title: string;
  body: string;
  href?: string;
  timestamp: string;
  icon: string;
  /** Hue affects the colored dot — "success" | "error" | "info" */
  tone: "success" | "error" | "info" | "neutral";
}

const PROJECT_COMPLETED_LABEL: Record<string, string> = {
  COMPLETED: "Tamamlandı",
  FAILED: "Başarısız",
};

export async function GET(_req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  try {
    // Recent projects (terminal state) — last 30 days
    const recentProjects = await prisma.project.findMany({
      where: {
        userId: authUser.id,
        status: { in: ["COMPLETED", "FAILED"] },
        updatedAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true,
        title: true,
        status: true,
        updatedAt: true,
        errorMessage: true,
        _count: { select: { clips: true } },
      },
    });

    // Recent significant events from UsageLog (recuts, AI actions)
    const recentEvents = await prisma.usageLog.findMany({
      where: {
        userId: authUser.id,
        action: { in: ["clip_recut", "serial_plan", "clip_shared_link", "clip_shared_poster"] },
        createdAt: { gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, action: true, metadata: true, createdAt: true },
    });

    const items: InboxItem[] = [];

    // Project completions
    for (const p of recentProjects) {
      if (p.status === "COMPLETED") {
        items.push({
          id: `project-${p.id}`,
          type: "project_ready",
          title: "Projen hazır! 🎬",
          body: `${p.title ?? "İsimsiz proje"} — ${p._count.clips} viral klip üretildi`,
          href: `/project/${p.id}`,
          timestamp: p.updatedAt.toISOString(),
          icon: "✨",
          tone: "success",
        });
      } else if (p.status === "FAILED") {
        items.push({
          id: `project-${p.id}`,
          type: "project_failed",
          title: "Projende hata oluştu",
          body: `${p.title ?? "İsimsiz proje"} — ${p.errorMessage?.slice(0, 80) ?? "Bilinmeyen hata"}`,
          href: `/project/${p.id}`,
          timestamp: p.updatedAt.toISOString(),
          icon: "⚠️",
          tone: "error",
        });
      }
    }

    // UsageLog events
    for (const ev of recentEvents) {
      const meta = (ev.metadata ?? {}) as Record<string, unknown>;
      const clipId = typeof meta.clipId === "string" ? meta.clipId : undefined;
      const projectId = typeof meta.projectId === "string" ? meta.projectId : undefined;

      if (ev.action === "clip_recut" && clipId) {
        items.push({
          id: `event-${ev.id}`,
          type: "clip_recut",
          title: "Klip yeniden kesildi",
          body: `AI Editör bir klibin aralığını değiştirdi`,
          href: projectId ? `/project/${projectId}` : undefined,
          timestamp: ev.createdAt.toISOString(),
          icon: "✂️",
          tone: "info",
        });
      } else if (ev.action === "serial_plan" && projectId) {
        items.push({
          id: `event-${ev.id}`,
          type: "ai_action",
          title: "AI Yönetmen dizi planı kurdu",
          body: typeof meta.title === "string" ? `"${meta.title}"` : "Çoklu bölüm seri hazır",
          href: `/project/${projectId}`,
          timestamp: ev.createdAt.toISOString(),
          icon: "🎬",
          tone: "info",
        });
      } else if (
        (ev.action === "clip_shared_link" || ev.action === "clip_shared_poster") &&
        clipId
      ) {
        items.push({
          id: `event-${ev.id}`,
          type: "clip_shared",
          title: "Klibin paylaşıldı",
          body:
            ev.action === "clip_shared_poster"
              ? "1080×1080 poster indirildi"
              : "Public share linki kopyalandı",
          href: `/share/${clipId}`,
          timestamp: ev.createdAt.toISOString(),
          icon: "🔗",
          tone: "info",
        });
      }
    }

    // Sort all by timestamp desc, cap at 50
    items.sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
    const sliced = items.slice(0, 50);

    // Unread count = items from last 24 hours
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    const unreadCount = sliced.filter((i) => new Date(i.timestamp).getTime() > dayAgo).length;

    return NextResponse.json(
      successResponse({ items: sliced, unreadCount, total: sliced.length })
    );
  } catch (err) {
    console.error("[inbox] aggregation failed:", err);
    return NextResponse.json(errorResponse(err), { status: 500 });
  }
}
