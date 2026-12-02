import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../src/lib/rateLimit.js';

test('rate limiter isolates keys and resets buckets after the window', () => {
  let time = 1000;
  const limiter = createRateLimiter({
    limit: 2,
    windowMs: 100,
    now: () => time,
  });

  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, false);
  assert.equal(limiter.consume('127.0.0.2').allowed, true);
  time += 100;
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
});
