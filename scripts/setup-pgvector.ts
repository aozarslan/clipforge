/**
 * One-shot setup script — installs pgvector extension, adds embedding column
 * + HNSW index. Idempotent: safe to run repeatedly.
 *
 * Usage:
 *   ./node_modules/.bin/tsx --env-file=.env scripts/setup-pgvector.ts
 */

import { prisma } from "../src/lib/prisma";

async function exec(label: string, sql: string) {
  process.stdout.write(`→ ${label}… `);
  try {
    await prisma.$executeRawUnsafe(sql);
    console.log("✓");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // "already exists" is fine — idempotency
    if (
      msg.includes("already exists") ||
      msg.includes("duplicate") ||
      msg.includes("does not exist") === false
    ) {
      console.log("·", msg.split("\n")[0]);
    } else {
      console.log("✗", msg);
      throw err;
    }
  }
}

async function main() {
  console.log("=== pgvector setup ===\n");

  await exec(
    "Enable vector extension",
    `CREATE EXTENSION IF NOT EXISTS vector`
  );

  await exec(
    "Add Clip.embedding column",
    `ALTER TABLE "Clip" ADD COLUMN IF NOT EXISTS "embedding" vector(1536)`
  );

  // HNSW (Hierarchical Navigable Small World) — best quality-vs-speed for
  // cosine similarity over ~10K-1M vectors. Use ivfflat if HNSW unavailable
  // on the user's pgvector version.
  await exec(
    "Create HNSW cosine index",
    `CREATE INDEX IF NOT EXISTS "Clip_embedding_hnsw_idx"
      ON "Clip" USING hnsw (embedding vector_cosine_ops)`
  );

  // Sanity check — count clips with embedding so we know baseline
  const result = await prisma.$queryRaw<Array<{ total: bigint; embedded: bigint }>>`
    SELECT
      COUNT(*)::bigint AS total,
      COUNT(embedding)::bigint AS embedded
    FROM "Clip"
  `;
  const row = result[0];
  console.log(
    `\n  Toplam klip: ${row.total} · Embed'li: ${row.embedded} · Eksik: ${row.total - row.embedded}`
  );

  console.log("\n✓ pgvector hazır. Şimdi worker embed-clip job'unu çalıştırınca eski klipler de embed olur.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("\n✗ Setup failed:", err);
    process.exit(1);
  });
