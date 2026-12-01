import { createClient } from 'redis';

const redisHost = process.env.REDIS_HOST || '127.0.0.1';
const useTls =
  process.env.REDIS_TLS === 'true' ||
  redisHost.includes('upstash.io') ||
  Boolean(process.env.REDIS_URL?.startsWith('rediss://'));

const pingInterval = useTls ? 180000 : undefined;
const ERROR_LOG_THROTTLE_MS = 30000;

const baseSocketOptions = {
  connectTimeout: 10000,
  keepAlive: true,
  keepAliveInitialDelay: 10000,
  reconnectStrategy: (retries: number) => {
    // Exponential backoff (500ms -> 1s -> ... -> 15s max) prevents DNS/TLS
    // retry floods during transient outages while recovering once online.
    const delay = Math.min(500 * Math.pow(2, retries), 15000);
    return delay + Math.floor(Math.random() * 250);
  },
};

export const redisClient = process.env.REDIS_URL
  ? createClient({
      url: process.env.REDIS_URL,
      ...(pingInterval ? { pingInterval } : {}),
      socket: baseSocketOptions,
    })
  : createClient({
      username: process.env.REDIS_USERNAME,
      password: process.env.REDIS_PASSWORD,
      ...(pingInterval ? { pingInterval } : {}),
      socket: {
        ...baseSocketOptions,
        host: redisHost,
        port: process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 6379,
        ...(useTls ? { tls: true as const } : {}),
      },
    });

const formatRedisError = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

let lastClientErrorAt = 0;
let lastClientErrorMessage = '';

redisClient.on('error', (err) => {
  const message = formatRedisError(err);
  const now = Date.now();
  if (
    message !== lastClientErrorMessage ||
    now - lastClientErrorAt >= ERROR_LOG_THROTTLE_MS
  ) {
    lastClientErrorAt = now;
    lastClientErrorMessage = message;
    console.warn('[Redis] Warning - Redis Client Error:', message);
  }
});

redisClient.on('ready', () => {
  if (lastClientErrorAt > 0) {
    lastClientErrorAt = 0;
    lastClientErrorMessage = '';
    console.log('✅ [Redis] Connection recovered and ready');
  }
});

export const connectRedis = async () => {
  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
      console.log('✅ Connected to Redis cache successfully');
    }
  } catch (err) {
    console.warn(
      '⚠️ Redis connection failed, falling back to direct database queries:',
      formatRedisError(err),
    );
  }
};

/**
 * Safely get cached data from Redis. Returns null on miss or error.
 */
export const getCache = async <T = any>(key: string): Promise<T | null> => {
  try {
    if (!redisClient.isReady) return null;
    const data = await redisClient.get(key);
    if (!data) return null;
    return JSON.parse(data) as T;
  } catch (err) {
    console.warn(
      `[Redis] getCache error for key ${key}:`,
      formatRedisError(err),
    );
    return null;
  }
};

/**
 * Safely set cached data in Redis with TTL in seconds (default: 15 minutes = 900s).
 */
export const setCache = async (
  key: string,
  value: any,
  ttlSeconds: number = 900,
): Promise<void> => {
  try {
    if (!redisClient.isReady) return;
    const serialized = JSON.stringify(value);
    await redisClient.set(key, serialized, { EX: ttlSeconds });
  } catch (err) {
    console.warn(
      `[Redis] setCache error for key ${key}:`,
      formatRedisError(err),
    );
  }
};

/**
 * Safely delete a specific cache key from Redis.
 */
export const delCache = async (key: string): Promise<void> => {
  try {
    if (!redisClient.isReady) return;
    await redisClient.del(key);
  } catch (err) {
    console.warn(
      `[Redis] delCache error for key ${key}:`,
      formatRedisError(err),
    );
  }
};

/**
 * Safely delete all keys matching a glob pattern (e.g. "cache:products:*").
 */
export const delCacheByPattern = async (pattern: string): Promise<void> => {
  try {
    if (!redisClient.isReady) return;
    const keys: string[] = [];
    for await (const key of redisClient.scanIterator({
      MATCH: pattern,
      COUNT: 100,
    })) {
      keys.push(String(key));
    }
    if (keys.length > 0) {
      await redisClient.del(keys);
    }
  } catch (err) {
    console.warn(
      `[Redis] delCacheByPattern error for pattern ${pattern}:`,
      formatRedisError(err),
    );
  }
};
