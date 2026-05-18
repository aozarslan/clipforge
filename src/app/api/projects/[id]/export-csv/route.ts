/**
 * GET /api/projects/[id]/export-csv
 *
 * Returns a CSV file with one row per clip — useful for agencies who want
 * to track caption, hook, viral score across many clips in a spreadsheet
 * without downloading the video files.
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { errorResponse } from "@/lib/validations";

type Params = { params: Promise<{ id: string }> };

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

function safeName(s: string): string {
  return s.replace(/[^\p{L}\p{N}\s_-]/gu, "_").trim().replace(/\s+/g, "_").slice(0, 60);
}

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      userId: true,
      title: true,
      clips: {
        orderBy: { viralScore: "desc" },
        select: {
          id: true,
          title: true,
          status: true,
          caption: true,
          hook: true,
          hashtags: true,
          viralScore: true,
          startTime: true,
          endTime: true,
          duration: true,
        },
      },
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }

  const header = [
    "clip_id",
    "title",
    "status",
    "caption",
    "hook",
    "hashtags",
    "viral_score",
    "duration_sec",
    "start_sec",
    "end_sec",
  ];
  const rows: string[] = [header.map(csvEscape).join(",")];

  for (const clip of project.clips) {
    rows.push(
      [
        clip.id,
        clip.title ?? "",
        clip.status,
        extractText(clip.caption),
        extractText(clip.hook),
        clip.hashtags.join(" "),
        clip.viralScore ?? "",
        Math.round(clip.duration),
        Math.round(clip.startTime),
        Math.round(clip.endTime),
      ]
        .map(csvEscape)
        .join(",")
    );
  }

  // BOM so Excel opens UTF-8 Turkish characters correctly.
  const csv = "﻿" + rows.join("\r\n") + "\r\n";

  const projectName = safeName(project.title ?? "clipforge_clips") || "clipforge_clips";
  const filename = `${projectName}_metadata.csv`;

  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
