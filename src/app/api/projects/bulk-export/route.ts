/**
 * GET /api/projects/bulk-export?ids=cuid1,cuid2,cuid3
 *
 * Streams a CSV of every clip belonging to the listed projects. Used by the
 * Bulk Operations panel in /projects — agency users export an analytical
 * snapshot for spreadsheet reporting.
 *
 * Columns:
 *   project_id, project_title, clip_id, clip_title, viral_score, duration,
 *   hashtags, scheduled_for, scheduled_platform, published_at, created_at
 *
 * Auth: only projects owned by the user are included; unknown IDs are
 * silently skipped.
 * Rate limit: 10 / hr / user — CSV streaming is cheap but should not be spammed.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { rateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { errorResponse } from "@/lib/validations";

const MAX_IDS = 50;

function escapeCsv(v: string | number | null | undefined): string {
  if (v == null) return "";
  const s = String(v);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function row(values: Array<string | number | null | undefined>): string {
  return values.map(escapeCsv).join(",");
}

export async function GET(req: NextRequest) {
  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Oturum açık değil"), { status: 401 });
  }

  const rl = await rateLimit(`bulk-export:${authUser.id}`, 10, 3600);
  if (!rl.success) {
    return NextResponse.json(
      errorResponse("Çok fazla istek. Bir saat içinde tekrar dene."),
      { status: 429, headers: rateLimitHeaders(rl) }
    );
  }

  const idsRaw = req.nextUrl.searchParams.get("ids") ?? "";
  const ids = idsRaw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^c[a-z0-9]{20,}$/i.test(s))
    .slice(0, MAX_IDS);

  if (ids.length === 0) {
    return NextResponse.json(
      errorResponse("Geçerli proje ID listesi gerekli"),
      { status: 400, headers: rateLimitHeaders(rl) }
    );
  }

  // Fetch owner-scoped projects + their clips
  const projects = await prisma.project.findMany({
    where: { id: { in: ids }, userId: authUser.id },
    select: {
      id: true,
      title: true,
      clips: {
        select: {
          id: true,
          title: true,
          viralScore: true,
          duration: true,
          hashtags: true,
          scheduledFor: true,
          scheduledPlatform: true,
          publishedAt: true,
          createdAt: true,
        },
      },
    },
  });

  const header = [
    "project_id",
    "project_title",
    "clip_id",
    "clip_title",
    "viral_score",
    "duration_sec",
    "hashtags",
    "scheduled_for",
    "scheduled_platform",
    "published_at",
    "created_at",
  ];

  const lines: string[] = [header.join(",")];

  for (const p of projects) {
    for (const c of p.clips) {
      lines.push(
        row([
          p.id,
          p.title ?? "",
          c.id,
          c.title ?? "",
          c.viralScore ?? "",
          Math.round(c.duration),
          c.hashtags.join(" "),
          c.scheduledFor?.toISOString() ?? "",
          c.scheduledPlatform ?? "",
          c.publishedAt?.toISOString() ?? "",
          c.createdAt.toISOString(),
        ])
      );
    }
  }

  const body = lines.join("\n") + "\n";
  const filename = `clipforge_export_${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      ...rateLimitHeaders(rl),
    },
  });
}
