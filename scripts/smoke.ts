/**
 * Smoke test — verifies the dev environment can actually run the pipeline.
 * Runs in ~10 seconds. Fails fast on missing tools, bad credentials, or
 * unreachable services so you don't waste a 5-min pipeline run discovering
 * the same.
 *
 * Run: npm run smoke
 */

import "dotenv/config";
import { spawn } from "node:child_process";
import { prisma } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

type Result = { name: string; ok: boolean; detail: string };
const results: Result[] = [];

function pass(name: string, detail = "") {
  results.push({ name, ok: true, detail });
}
function fail(name: string, detail: string) {
  results.push({ name, ok: false, detail });
}

async function checkBinary(name: string, args: string[] = ["-version"]) {
  return new Promise<void>((resolve) => {
    const proc = spawn(name, args, { stdio: ["ignore", "pipe", "pipe"] });
    const out: Buffer[] = [];
    proc.stdout?.on("data", (d: Buffer) => out.push(d));
    proc.on("close", (code) => {
      if (code === 0) {
        const firstLine = Buffer.concat(out).toString().split("\n")[0].slice(0, 80);
        pass(name, firstLine);
      } else {
        fail(name, `exit code ${code}`);
      }
      resolve();
    });
    proc.on("error", (err: NodeJS.ErrnoException) => {
      fail(name, err.code === "ENOENT" ? "not found in PATH" : err.message);
      resolve();
    });
  });
}

async function checkFfmpegFilter(filter: string) {
  // Use `ffmpeg -h filter=<name>` — exits 0 only if the filter is registered.
  // More reliable than parsing the `-filters` table (which has varying flag
  // columns across builds).
  return new Promise<void>((resolve) => {
    const proc = spawn("ffmpeg", ["-hide_banner", "-h", `filter=${filter}`], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    proc.stdout?.on("data", (d: Buffer) => out.push(d));
    proc.stderr?.on("data", (d: Buffer) => err.push(d));
    proc.on("close", (code) => {
      const combined = Buffer.concat([...out, ...err]).toString();
      // ffmpeg prints "Filter <name>" if found, "Unknown filter '<name>'" otherwise
      const found = code === 0 && combined.includes(`Filter ${filter}`);
      if (found) pass(`ffmpeg filter: ${filter}`, "available");
      else fail(`ffmpeg filter: ${filter}`, "MISSING (subtitle/watermark may fail)");
      resolve();
    });
    proc.on("error", () => {
      fail(`ffmpeg filter: ${filter}`, "ffmpeg not runnable");
      resolve();
    });
  });
}

function checkEnv(key: string, required = true) {
  const val = process.env[key];
  if (val && val.length > 0) {
    const masked = val.length > 12 ? `${val.slice(0, 6)}…${val.slice(-4)}` : "(set)";
    pass(`env: ${key}`, masked);
  } else if (required) {
    fail(`env: ${key}`, "MISSING (required)");
  } else {
    pass(`env: ${key}`, "(optional, not set)");
  }
}

async function checkRedis() {
  try {
    const pong = await redis.ping();
    if (pong === "PONG") pass("redis", "PONG");
    else fail("redis", `unexpected response: ${pong}`);
  } catch (err) {
    fail("redis", err instanceof Error ? err.message.slice(0, 80) : String(err));
  }
}

async function checkDb() {
  try {
    const result = await prisma.$queryRaw<Array<{ ok: number }>>`SELECT 1 as ok`;
    if (result[0]?.ok === 1) pass("postgres", "connected");
    else fail("postgres", "unexpected query result");
  } catch (err) {
    fail("postgres", err instanceof Error ? err.message.slice(0, 80) : String(err));
  }
}

async function checkOpenAI() {
  if (!process.env.OPENAI_API_KEY) {
    fail("openai", "OPENAI_API_KEY missing");
    return;
  }
  try {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    });
    if (res.ok) pass("openai", `auth ok (${res.status})`);
    else fail("openai", `auth failed (${res.status})`);
  } catch (err) {
    fail("openai", err instanceof Error ? err.message.slice(0, 80) : String(err));
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log("Running smoke test...\n");

  // System binaries
  await checkBinary("ffmpeg");
  await checkBinary("ffprobe");
  await checkBinary("yt-dlp", ["--version"]);

  // FFmpeg filters (drawtext/subtitles require libfreetype/libass at compile)
  await checkFfmpegFilter("drawtext");
  await checkFfmpegFilter("subtitles");
  await checkFfmpegFilter("overlay");

  // Required env vars
  checkEnv("DATABASE_URL");
  checkEnv("UPSTASH_REDIS_URL");
  checkEnv("OPENAI_API_KEY");
  checkEnv("CLOUDFLARE_ACCOUNT_ID");
  checkEnv("R2_ACCESS_KEY_ID");
  checkEnv("R2_SECRET_ACCESS_KEY");
  checkEnv("R2_BUCKET_NAME");
  checkEnv("NEXT_PUBLIC_SUPABASE_URL");
  checkEnv("SUPABASE_SERVICE_ROLE_KEY");
  // Optional
  checkEnv("ANTHROPIC_API_KEY", false);

  // Network services
  await checkRedis();
  await checkDb();
  await checkOpenAI();

  // ── Report ──
  console.log("");
  const okCount = results.filter((r) => r.ok).length;
  const failCount = results.length - okCount;

  for (const r of results) {
    const icon = r.ok ? "✓" : "✗";
    const color = r.ok ? "\x1b[32m" : "\x1b[31m";
    console.log(`${color}${icon}\x1b[0m  ${r.name.padEnd(36)}  ${r.detail}`);
  }

  console.log("");
  console.log(`Summary: \x1b[32m${okCount} pass\x1b[0m  \x1b[31m${failCount} fail\x1b[0m`);

  if (failCount > 0) {
    console.log("\n⚠ Some checks failed. Pipeline may not work end-to-end.");
    process.exit(1);
  } else {
    console.log("\n✓ Environment looks ready. You can run a real pipeline test.");
  }
}

main()
  .catch((err) => {
    console.error("Smoke test crashed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await redis.quit().catch(() => null);
  });
