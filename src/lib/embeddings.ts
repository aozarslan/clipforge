/**
 * Embeddings — OpenAI text-embedding-3-small (1536 dim) wrapper.
 *
 * Used by:
 *   - Worker embed-clip job (one per Clip when it becomes READY)
 *   - Similar-clip search via pgvector cosine similarity
 *
 * Cost: ~$0.00002 per 1K tokens. 10K clips ≈ $1.50 total — cheap.
 */

import { openai } from "./openai";
import { prisma } from "./prisma";
import { log } from "./logger";

/** OpenAI 3-small embeddings dimensionality. Must match pgvector column. */
export const EMBEDDING_DIMS = 1536;

/** Hard cap so a runaway transcript doesn't burn money. */
const MAX_INPUT_CHARS = 8000;

interface Segment {
  text?: string;
}

function extractText(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const v = (json as { text?: unknown }).text;
  return typeof v === "string" ? v : "";
}

function transcriptText(json: unknown): string {
  if (!json) return "";
  if (typeof json === "string") return json;
  if (Array.isArray(json)) {
    return (json as Segment[]).map((s) => s.text ?? "").join(" ");
  }
  if (typeof json === "object") {
    const obj = json as { segments?: Segment[]; text?: string };
    if (Array.isArray(obj.segments)) {
      return obj.segments.map((s) => s.text ?? "").join(" ");
    }
    if (typeof obj.text === "string") return obj.text;
  }
  return "";
}

/**
 * Build the "embedding input" for a clip — concatenates hook + caption +
 * transcript so semantic search captures both topic AND framing.
 */
function buildEmbedInput(clip: {
  title: string | null;
  hook: unknown;
  caption: unknown;
  hashtags: string[];
  transcript?: unknown;
}): string {
  const parts = [
    clip.title ?? "",
    extractText(clip.hook),
    extractText(clip.caption),
    clip.hashtags.join(" "),
    transcriptText(clip.transcript).slice(0, 4000),
  ].filter(Boolean);
  return parts.join("\n\n").slice(0, MAX_INPUT_CHARS);
}

/**
 * Call OpenAI to embed a text. Returns null if empty/failure.
 */
export async function embedText(text: string): Promise<number[] | null> {
  if (!text || text.trim().length < 5) return null;
  try {
    const res = await openai().embeddings.create({
      model: "text-embedding-3-small",
      input: text.slice(0, MAX_INPUT_CHARS),
      dimensions: EMBEDDING_DIMS,
    });
    const vec = res.data[0]?.embedding;
    if (!Array.isArray(vec) || vec.length !== EMBEDDING_DIMS) {
      log.warn("embed.bad_dim", { got: vec?.length, want: EMBEDDING_DIMS });
      return null;
    }
    return vec;
  } catch (err) {
    log.error("embed.openai_failed", err);
    return null;
  }
}

/**
 * pgvector requires the embedding stored as `[0.1,0.2,...]` literal. Prisma
 * doesn't natively serialise number[] → vector, so we cast in raw SQL.
 */
function vectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`;
}

/**
 * Embed a single clip and persist into Clip.embedding. Returns true on success.
 */
export async function embedClip(clipId: string): Promise<boolean> {
  const clip = await prisma.clip.findUnique({
    where: { id: clipId },
    select: {
      id: true,
      title: true,
      hook: true,
      caption: true,
      hashtags: true,
      project: { select: { transcript: true } },
    },
  });
  if (!clip) return false;

  const text = buildEmbedInput({
    title: clip.title,
    hook: clip.hook,
    caption: clip.caption,
    hashtags: clip.hashtags,
    transcript: clip.project.transcript,
  });

  const vec = await embedText(text);
  if (!vec) return false;

  // $executeRaw with pgvector — we cast the string literal to ::vector.
  await prisma.$executeRaw`
    UPDATE "Clip"
    SET embedding = ${vectorLiteral(vec)}::vector
    WHERE id = ${clipId}
  `;

  log.info("embed.persisted", { clipId, chars: text.length });
  return true;
}

interface SimilarClipRow {
  id: string;
  title: string | null;
  viralScore: number | null;
  projectId: string;
  thumbnailKey: string | null;
  /** Cosine distance: lower = more similar (0 = identical, 1 = orthogonal) */
  distance: number;
}

/**
 * Find clips semantically similar to `clipId`, scoped to the SAME user
 * (prevents cross-user data leakage even though the worker pre-filters).
 *
 * `limit` — top N nearest neighbours. Caller may pass 5-20.
 * Returns ordered by similarity (most similar first).
 */
export async function findSimilarClips(
  clipId: string,
  userId: string,
  limit = 8
): Promise<SimilarClipRow[]> {
  // pgvector operators: `<=>` cosine distance, `<->` L2, `<#>` neg inner prod.
  // We use <=> because we built the index with vector_cosine_ops.
  // Excluding the source clip itself, and only own clips, and only with embeddings.
  const rows = await prisma.$queryRaw<SimilarClipRow[]>`
    SELECT c.id,
           c.title,
           c."viralScore",
           c."projectId",
           c."thumbnailKey",
           (c.embedding <=> (SELECT embedding FROM "Clip" WHERE id = ${clipId})) AS distance
    FROM "Clip" c
    JOIN "Project" p ON p.id = c."projectId"
    WHERE p."userId" = ${userId}
      AND c.id != ${clipId}
      AND c.embedding IS NOT NULL
      AND (SELECT embedding FROM "Clip" WHERE id = ${clipId}) IS NOT NULL
    ORDER BY c.embedding <=> (SELECT embedding FROM "Clip" WHERE id = ${clipId})
    LIMIT ${limit}
  `;
  return rows;
}

/**
 * Batch embed N clips that don't yet have an embedding. Used by:
 *   - Backfill script after pgvector setup
 *   - Periodic catch-up cron in case worker hook fails
 *
 * Returns count of successfully embedded clips.
 */
export async function backfillEmbeddings(maxClips = 50): Promise<{
  scanned: number;
  embedded: number;
  failed: number;
}> {
  // Use raw SQL since `embedding IS NULL` isn't expressible via Prisma's
  // Unsupported type filter.
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Clip" WHERE embedding IS NULL ORDER BY "createdAt" DESC LIMIT ${maxClips}
  `;

  let embedded = 0;
  let failed = 0;
  for (const row of rows) {
    const ok = await embedClip(row.id);
    if (ok) embedded++;
    else failed++;
  }
  log.info("embed.backfill_done", { scanned: rows.length, embedded, failed });
  return { scanned: rows.length, embedded, failed };
}
