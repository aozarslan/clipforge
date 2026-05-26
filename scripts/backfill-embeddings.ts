/**
 * Backfill embeddings for clips that don't have one yet.
 *
 * Usage:
 *   ./node_modules/.bin/tsx --env-file=.env scripts/backfill-embeddings.ts [maxClips]
 *
 * Default maxClips = 50. Run repeatedly if you have more clips.
 */

import { backfillEmbeddings } from "../src/lib/embeddings";

async function main() {
  const maxClips = parseInt(process.argv[2] ?? "50", 10);
  console.log(`=== Embedding backfill (max ${maxClips} klip) ===\n`);

  const result = await backfillEmbeddings(maxClips);

  console.log("\nSonuç:");
  console.log(`  Tarandı:  ${result.scanned}`);
  console.log(`  Embed'li: ${result.embedded}`);
  console.log(`  Başarısız: ${result.failed}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
