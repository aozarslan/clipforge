/**
 * Eski failed BullMQ jobları temizler. Aktif/waiting jobları dokunmaz.
 */
import { Queue } from "bullmq";
import { redis } from "../src/lib/redis";

const QUEUES = [
  "process-video",
  "download-youtube",
  "transcription",
  "select-segments",
  "clip-generation",
  "content-generation",
  "burn-subtitles",
  "remove-watermarks",
  "recut-clip",
];

async function main() {
  for (const name of QUEUES) {
    const q = new Queue(name, { connection: redis });
    const failed = await q.getFailed();
    if (failed.length === 0) {
      await q.close();
      continue;
    }
    console.log(`\n→ ${name}: ${failed.length} failed job temizleniyor`);
    for (const job of failed) {
      console.log(`  · ${job.id} — ${job.failedReason?.slice(0, 80) ?? "?"}`);
      await job.remove();
    }
    await q.close();
  }
  console.log("\n✓ Tüm failed jobs temizlendi");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
