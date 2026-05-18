import { redis } from "./redis";

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetAt: number; // unix timestamp (ms)
}

/**
 * Sliding-window rate limiter backed by Redis.
 *
 * @param key    Unique key, e.g. `upload:${userId}`
 * @param limit  Max requests per window
 * @param windowSec  Window size in seconds
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSec: number
): Promise<RateLimitResult> {
  const redisKey = `rl:${key}`;
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const windowStart = now - windowMs;

  // Atomic sliding window with sorted set
  const pipeline = redis.pipeline();
  pipeline.zremrangebyscore(redisKey, "-inf", windowStart); // drop expired
  pipeline.zadd(redisKey, now, `${now}-${Math.random()}`); // record hit
  pipeline.zcard(redisKey); // count in window
  pipeline.pexpire(redisKey, windowMs); // auto-expire key

  const results = await pipeline.exec();
  const count = (results?.[2]?.[1] as number) ?? 0;

  const resetAt = now + windowMs;
  const remaining = Math.max(0, limit - count);

  return {
    success: count <= limit,
    remaining,
    resetAt,
  };
}

/**
 * Returns a NextResponse-compatible headers object for rate limit info.
 */
export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
