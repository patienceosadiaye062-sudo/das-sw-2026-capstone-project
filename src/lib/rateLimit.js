export function createRateLimiter({ limit, windowMs, now = Date.now } = {}) {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new TypeError('limit must be a positive whole number.');
  }
  if (!Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new TypeError('windowMs must be a positive whole number of milliseconds.');
  }
  if (typeof now !== 'function') throw new TypeError('now must be a function.');

  const buckets = new Map();
  let lastPrunedAt = 0;
  return {
    consume(key) {
      if (typeof key !== 'string' || key.length === 0) {
        throw new TypeError('A rate-limit key is required.');
      }
      const currentTime = now();
      if (!Number.isFinite(currentTime)) throw new TypeError('The rate-limit clock returned an invalid time.');

      if (currentTime - lastPrunedAt >= windowMs) {
        for (const [bucketKey, bucket] of buckets) {
          if (currentTime - bucket.startedAt >= windowMs) buckets.delete(bucketKey);
        }
        lastPrunedAt = currentTime;
      }

      let bucket = buckets.get(key);
      if (!bucket || currentTime - bucket.startedAt >= windowMs) {
        bucket = { startedAt: currentTime, count: 0 };
        buckets.set(key, bucket);
      }
      if (bucket.count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(1, bucket.startedAt + windowMs - currentTime),
        };
      }

      bucket.count += 1;
      return { allowed: true, remaining: limit - bucket.count, retryAfterMs: 0 };
    },
  };
}
