/**
 * GET /api/health
 *
 * Public diagnostic endpoint — checks each backing service and returns a
 * JSON status report. No auth required so the user can hit it from the
 * browser and see at a glance which service is failing.
 *
 * Used by:
 *  - User in browser: `http://localhost:3000/api/health` returns JSON
 *  - Admin /diagnostics page (renders this nicely)
 *  - Future uptime monitor (statuspage.io, BetterUptime, etc.)
 */

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

interface ServiceStatus {
  name: string;
  ok: boolean;
  latencyMs?: number;
  error?: string;
}

async function checkPostgres(): Promise<ServiceStatus> {
  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return { name: "postgres", ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      name: "postgres",
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 200) : "unknown",
    };
  }
}

async function checkRedis(): Promise<ServiceStatus> {
  const start = Date.now();
  try {
    const pong = await redis.ping();
    return {
      name: "redis",
      ok: pong === "PONG",
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      name: "redis",
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 200) : "unknown",
    };
  }
}

async function checkOpenAI(): Promise<ServiceStatus> {
  const start = Date.now();
  if (!process.env.OPENAI_API_KEY) {
    return { name: "openai", ok: false, error: "OPENAI_API_KEY not set" };
  }
  // Cheap GET /v1/models endpoint
  try {
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      signal: AbortSignal.timeout(5000),
    });
    return {
      name: "openai",
      ok: res.ok,
      latencyMs: Date.now() - start,
      ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
    };
  } catch (err) {
    return {
      name: "openai",
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message.slice(0, 200) : "unknown",
    };
  }
}

function checkR2EnvVars(): ServiceStatus {
  const required = [
    "CLOUDFLARE_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET_NAME",
  ];
  const missing = required.filter((k) => !process.env[k]);
  return {
    name: "r2-config",
    ok: missing.length === 0,
    ...(missing.length > 0 && { error: `Missing: ${missing.join(", ")}` }),
  };
}

function checkSupabaseEnvVars(): ServiceStatus {
  const required = [
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];
  const missing = required.filter((k) => !process.env[k]);
  return {
    name: "supabase-config",
    ok: missing.length === 0,
    ...(missing.length > 0 && { error: `Missing: ${missing.join(", ")}` }),
  };
}

export async function GET() {
  // Run all checks in parallel — fastest response.
  const [postgres, redis_, openai, r2, supabase] = await Promise.all([
    checkPostgres(),
    checkRedis(),
    checkOpenAI(),
    Promise.resolve(checkR2EnvVars()),
    Promise.resolve(checkSupabaseEnvVars()),
  ]);

  const services = [postgres, redis_, openai, r2, supabase];
  const allOk = services.every((s) => s.ok);

  return NextResponse.json(
    {
      ok: allOk,
      timestamp: new Date().toISOString(),
      services,
    },
    { status: allOk ? 200 : 503 }
  );
}
