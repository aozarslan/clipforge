/**
 * GET /api/projects/[id]/download-all
 *
 * Streams a ZIP archive containing every READY clip's MP4 plus a `metadata.csv`
 * with viral scores, captions, hooks, and hashtags. Agencies use this for
 * bulk download / client handoff.
 *
 * Streaming via `archiver` keeps memory low even for projects with many clips.
 * Each clip is pulled from R2 and piped into the archive without buffering.
 */

import { NextRequest, NextResponse } from "next/server";
import { createRequire } from "node:module";
import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getServerUser } from "@/lib/supabase-server";
import { prisma } from "@/lib/prisma";
import { r2 } from "@/lib/r2";
import { errorResponse } from "@/lib/validations";

// archiver is CJS-only; use createRequire to bypass Turbopack's ESM-default
// import handling, which fails to find `default` on archiver's CJS export.
const nodeRequire = createRequire(import.meta.url);
type ArchiverFactory = (
  format: "zip" | "tar",
  options?: { zlib?: { level?: number } }
) => {
  on(event: "data", cb: (chunk: Buffer) => void): void;
  on(event: "end", cb: () => void): void;
  on(event: "error", cb: (err: Error) => void): void;
  append(source: string | NodeJS.ReadableStream, opts: { name: string }): void;
  finalize(): Promise<void>;
  abort(): void;
};
function archiver(format: "zip" | "tar", options?: { zlib?: { level?: number } }) {
  const mod = nodeRequire("archiver") as ArchiverFactory;
  return mod(format, options);
}

// Vercel serverless function — allow up to 5 min for large projects.
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

const BUCKET = process.env.R2_BUCKET_NAME ?? "";

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  // RFC 4180: quote if contains comma, newline, or quote; escape quotes by doubling.
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function rowToCsv(row: unknown[]): string {
  return row.map(csvEscape).join(",");
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

/**
 * Sanitize a string for use as a filename inside the ZIP. Keeps letters,
 * numbers, spaces, dashes, underscores; replaces everything else with `_`.
 */
function safeName(s: string): string {
  return s.replace(/[^\p{L}\p{N}\s_-]/gu, "_").trim().replace(/\s+/g, "_").slice(0, 60);
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function GET(_req: NextRequest, { params }: Params) {
  const { id: projectId } = await params;

  const authUser = await getServerUser();
  if (!authUser) {
    return NextResponse.json(errorResponse("Unauthorized"), { status: 401 });
  }

  // Fetch project + its READY clips, verify ownership in one query.
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: {
      userId: true,
      title: true,
      clips: {
        where: { status: "READY", fileKey: { not: null } },
        orderBy: { viralScore: "desc" },
        select: {
          id: true,
          title: true,
          caption: true,
          hook: true,
          hashtags: true,
          viralScore: true,
          startTime: true,
          endTime: true,
          duration: true,
          fileKey: true,
        },
      },
    },
  });

  if (!project || project.userId !== authUser.id) {
    return NextResponse.json(errorResponse("Not found"), { status: 404 });
  }
  if (project.clips.length === 0) {
    return NextResponse.json(errorResponse("Bu projede indirilebilir klip yok"), { status: 400 });
  }

  // Build CSV metadata.
  const csvHeader = [
    "clip_id",
    "filename",
    "title",
    "caption",
    "hook",
    "hashtags",
    "viral_score",
    "duration_sec",
    "start_sec",
    "end_sec",
  ];
  const csvRows: string[] = [rowToCsv(csvHeader)];

  // Track filenames to avoid collisions when two clips share a title.
  const usedNames = new Set<string>();
  const clipFiles: Array<{ filename: string; key: string }> = [];

  for (let i = 0; i < project.clips.length; i++) {
    const clip = project.clips[i];
    const base = safeName(clip.title ?? `clip_${i + 1}`) || `clip_${i + 1}`;
    let filename = `${String(i + 1).padStart(2, "0")}_${base}.mp4`;
    // Defensive deduplication
    let counter = 2;
    while (usedNames.has(filename)) {
      filename = `${String(i + 1).padStart(2, "0")}_${base}_${counter}.mp4`;
      counter++;
    }
    usedNames.add(filename);

    if (clip.fileKey) {
      clipFiles.push({ filename, key: clip.fileKey });
    }

    csvRows.push(
      rowToCsv([
        clip.id,
        filename,
        clip.title ?? "",
        extractText(clip.caption),
        extractText(clip.hook),
        clip.hashtags.join(" "),
        clip.viralScore ?? "",
        Math.round(clip.duration),
        Math.round(clip.startTime),
        Math.round(clip.endTime),
      ])
    );
  }

  const csvContent = csvRows.join("\r\n") + "\r\n";

  // ---------------------------------------------------------------------------
  // Create archive — stream chunks to a TransformStream that we hand back to
  // the Response. This avoids buffering the entire ZIP in memory.
  // ---------------------------------------------------------------------------

  const { readable, writable } = new TransformStream<Uint8Array>();
  const writer = writable.getWriter();

  const archive = archiver("zip", {
    zlib: { level: 6 }, // medium compression — MP4s are already compressed so this is mostly for the CSV
  });

  // Pipe archiver's Node Readable into our Web WritableStream.
  archive.on("data", (chunk: Buffer) => {
    writer.write(new Uint8Array(chunk)).catch(() => {
      // Client disconnected — abort archiver.
      archive.abort();
    });
  });
  archive.on("end", () => {
    writer.close().catch(() => null);
  });
  archive.on("error", (err) => {
    console.error("[download-all] archiver error:", err);
    writer.abort(err).catch(() => null);
  });

  // Async pump: append CSV first, then each clip from R2.
  (async () => {
    try {
      archive.append(csvContent, { name: "metadata.csv" });

      for (const { filename, key } of clipFiles) {
        try {
          const obj = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
          if (obj.Body) {
            // AWS SDK v3 Body is a Node Readable in the runtime we care about.
            const nodeStream = obj.Body as unknown as NodeJS.ReadableStream;
            archive.append(Readable.from(nodeStream), { name: filename });
          }
        } catch (err) {
          console.warn(`[download-all] Skipping ${key}:`, err);
        }
      }

      await archive.finalize();
    } catch (err) {
      console.error("[download-all] pump error:", err);
      writer.abort(err).catch(() => null);
    }
  })();

  const projectName = safeName(project.title ?? "clipforge_clips") || "clipforge_clips";
  const downloadName = `${projectName}.zip`;

  return new Response(readable, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${downloadName}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
      "Cache-Control": "no-store",
    },
  });
}
