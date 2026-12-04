import { Redis } from "@upstash/redis";
import { getEnv } from "./env";

let redisClient: Redis | null = null;

function getRedis(): Redis | null {
  const env = getEnv();
  if (!env.hasUpstash) return null;
  if (!redisClient) {
    redisClient = new Redis({
      url: env.upstashUrl,
      token: env.upstashToken,
    });
  }
  return redisClient;
}

// In-memory fallback for local dev or single-instance deployments without Redis
const globalForMemory = globalThis as unknown as {
  __rateLimitBuckets?: Map<string, { count: number; resetAt: number }>;
  __ephemeralStore?: Map<string, { value: string; expiresAt: number }>;
};

const buckets =
  globalForMemory.__rateLimitBuckets ??
  (globalForMemory.__rateLimitBuckets = new Map());

const ephemeralStore =
  globalForMemory.__ephemeralStore ??
  (globalForMemory.__ephemeralStore = new Map());

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export async function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const redis = getRedis();
  const now = Date.now();

  if (redis) {
    try {
      const redisKey = `rl:${key}`;
      const count = await redis.incr(redisKey);
      if (count === 1) {
        await redis.expire(redisKey, windowSeconds);
      }
      return {
        allowed: count <= limit,
        remaining: Math.max(0, limit - count),
        resetAt: now + windowSeconds * 1000,
      };
    } catch {
      // Fall through to in-memory limiter if Redis temporarily unreachable
    }
  }

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowSeconds * 1000;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  existing.count += 1;
  return {
    allowed: existing.count <= limit,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export async function setEphemeralValue(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.set(key, value, { ex: ttlSeconds });
    return;
  }
  ephemeralStore.set(key, {
    value,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function getEphemeralValue(key: string): Promise<string | null> {
  const redis = getRedis();
  if (redis) {
    const val = await redis.get<string>(key);
    return val ?? null;
  }
  const entry = ephemeralStore.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    ephemeralStore.delete(key);
    return null;
  }
  return entry.value;
}

export async function deleteEphemeralValue(key: string): Promise<void> {
  const redis = getRedis();
  if (redis) {
    await redis.del(key);
    return;
  }
  ephemeralStore.delete(key);
}
