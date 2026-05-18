/**
 * Server-side R2 object proxy.
 *
 * Dashboard / thumbnail consumers request `/api/r2-proxy?key=<r2-key>` and
 * we stream the bytes back. Avoids exposing the R2 bucket or requiring a
 * public CDN URL — keeps every fetch authenticated against the user's session
 * via Next.js middleware.
 *
 * Whitelist: only keys under `clips/` are allowed, and the caller must own
 * the project the clip belongs to (checked via Prisma).
 */

import { NextRequest, NextResponse } from "next/server";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { r2 } from "@/lib/r2";
import { prisma } from "@/lib/prisma";
import { createServerClient } from "@/lib/supabase-server";

const BUCKET = process.env.R2_BUCKET_NAME ?? "";
// Cache successful thumbnail/clip responses for 1 hour in the browser.
const CACHE_HEADER = "private, max-age=3600, immutable";

export async function GET(req: NextRequest) {
  const key = req.nextUrl.searchParams.get("key");
  if (!key) {
    return NextResponse.json({ error: "Missing key" }, { status: 400 });
  }

  // Path-traversal guard
  if (key.includes("..") || !key.startsWith("clips/")) {
    return NextResponse.json({ error: "Invalid key" }, { status: 400 });
  }

  // Auth check — only the project owner can fetch their clip's thumbnail/video
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Verify ownership: key format is `clips/{userIdOrProjectFolder}/{projectId}/{clipFile}`
  const parts = key.split("/");
  if (parts.length < 4) {
    return NextResponse.json({ error: "Malformed key" }, { status: 400 });
  }
  const projectId = parts[2];
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { userId: true },
  });
  if (!project || project.userId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Fetch from R2
  try {
    const obj = await r2.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: key })
    );

    if (!obj.Body) {
      return NextResponse.json({ error: "Empty body" }, { status: 404 });
    }

    // Convert AWS SDK stream → Web ReadableStream
    const stream = obj.Body.transformToWebStream();

    return new NextResponse(stream, {
      status: 200,
      headers: {
        "Content-Type": obj.ContentType ?? "application/octet-stream",
        "Cache-Control": CACHE_HEADER,
        ...(obj.ContentLength && { "Content-Length": String(obj.ContentLength) }),
      },
    });
  } catch (err) {
    // R2 returns NoSuchKey when the object doesn't exist — surface as 404
    const message = err instanceof Error ? err.message : String(err);
    const status = message.includes("NoSuchKey") || message.includes("404") ? 404 : 500;
    return NextResponse.json(
      { error: status === 404 ? "Not found" : "R2 fetch failed", detail: message.slice(0, 200) },
      { status }
    );
  }
}
