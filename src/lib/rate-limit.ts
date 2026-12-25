import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { config } from "@/lib/config";

/**
 * Sliding-window rate limiter. Uses Upstash Redis when configured, otherwise a
 * per-process in-memory limiter (fine for a single serverless instance / demo).
 */
const upstashEnabled = Boolean(config.upstash.url && config.upstash.token);

const redis = upstashEnabled
  ? new Redis({ url: config.upstash.url, token: config.upstash.token })
  : null;

const upstashLimiter = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(20, "10 s"),
      analytics: false,
      prefix: "acs:rl",
    })
  : null;

// In-memory fallback store: identifier -> timestamps[]
const memory = new Map<string, number[]>();

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number; // epoch ms
}

export async function rateLimit(
  identifier: string,
  max = 20,
  windowSec = 10,
): Promise<RateLimitResult> {
  if (upstashLimiter) {
    const r = await upstashLimiter.limit(identifier);
    return { success: r.success, remaining: r.remaining, reset: r.reset };
  }
  const now = Date.now();
  const windowMs = windowSec * 1000;
  const hits = (memory.get(identifier) ?? []).filter((t) => t > now - windowMs);
  hits.push(now);
  memory.set(identifier, hits);
  const success = hits.length <= max;
  return {
    success,
    remaining: Math.max(0, max - hits.length),
    reset: now + windowMs,
  };
}
