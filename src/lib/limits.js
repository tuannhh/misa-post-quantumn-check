'use strict';
/**
 * Giới hạn tài nguyên dùng chung: rate limit theo IP, giới hạn đồng thời, cache có hạn.
 * Lưu trong bộ nhớ tiến trình → chỉ đúng khi chạy 1 tiến trình (xem memory-bank/09-technical-traps.md).
 */

class FixedWindowRateLimiter {
  constructor({ limit, windowMs }) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.buckets = new Map();
  }

  /** @returns {{allowed: boolean, retryAfterSec: number}} */
  take(key) {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket || now >= bucket.resetAt) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    if (this.buckets.size > 10000) this.sweep(now);
    if (bucket.count >= this.limit) {
      return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
    }
    bucket.count += 1;
    return { allowed: true, retryAfterSec: 0 };
  }

  sweep(now) {
    for (const [k, b] of this.buckets) if (now >= b.resetAt) this.buckets.delete(k);
  }
}

class Semaphore {
  constructor(max, maxQueue = 50) {
    this.max = max;
    this.maxQueue = maxQueue;
    this.active = 0;
    this.queue = [];
  }

  /** Chạy fn khi có chỗ; trả về null nếu hàng đợi đã đầy (báo bận). */
  async run(fn) {
    if (this.active >= this.max) {
      if (this.queue.length >= this.maxQueue) return { busy: true };
      await new Promise((resolve) => this.queue.push(resolve));
    }
    this.active += 1;
    try {
      return { busy: false, value: await fn() };
    } finally {
      this.active -= 1;
      const next = this.queue.shift();
      if (next) next();
    }
  }
}

class TtlCache {
  constructor(ttlMs, maxEntries = 2000) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.map = new Map();
  }

  get(key) {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (Date.now() > hit.expiresAt) {
      this.map.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key, value) {
    if (this.ttlMs <= 0) return;
    if (this.map.size >= this.maxEntries) this.map.delete(this.map.keys().next().value);
    this.map.set(key, { value, expiresAt: Date.now() + this.ttlMs });
  }
}

module.exports = { FixedWindowRateLimiter, Semaphore, TtlCache };
