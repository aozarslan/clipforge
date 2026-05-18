import { prisma } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";

async function main() {
  // 1. User credit state
  const user = await prisma.user.findUnique({
    where: { email: "aliozarslanse@gmail.com" },
    select: {
      id: true,
      email: true,
      plan: true,
      creditsUsed: true,
      creditsLimit: true,
      stripeSubId: true,
      createdAt: true,
    },
  });

  console.log("\n=== USER ===");
  console.log(JSON.stringify(user, null, 2));
  if (user) {
    const remaining = user.creditsLimit - user.creditsUsed;
    console.log(`\n→ Kalan kredi: ${remaining} / ${user.creditsLimit}`);
  }

  if (user) {
    const stats = await prisma.project.groupBy({
      by: ["status"],
      where: { userId: user.id },
      _count: { _all: true },
    });
    console.log("\n=== PROJE DURUMU ===");
    console.log(JSON.stringify(stats, null, 2));

    const recent = await prisma.project.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: {
        id: true,
        status: true,
        progress: true,
        errorMessage: true,
        createdAt: true,
      },
    });
    console.log("\n=== SON 5 PROJE ===");
    console.log(JSON.stringify(recent, null, 2));
  }

  console.log("\n=== REDIS ===");
  try {
    const t0 = Date.now();
    const pong = await redis.ping();
    const latency = Date.now() - t0;
    console.log(`Ping: ${pong} (${latency}ms)`);

    const dbsize = await redis.dbsize().catch((e) => `error: ${(e as Error).message}`);
    console.log(`DB size: ${dbsize}`);

    const queues = [
      "process-video",
      "download-youtube",
      "transcription",
      "select-segments",
      "clip-generation",
      "content-generation",
    ];
    console.log("\nBullMQ queue depths:");
    for (const q of queues) {
      const waiting = await redis.llen(`bull:${q}:wait`).catch(() => 0);
      const active = await redis.llen(`bull:${q}:active`).catch(() => 0);
      const failed = await redis.zcard(`bull:${q}:failed`).catch(() => 0);
      console.log(`  ${q.padEnd(20)} wait=${waiting}  active=${active}  failed=${failed}`);
    }
  } catch (e) {
    console.error("Redis hatası:", (e as Error).message);
  }

  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
