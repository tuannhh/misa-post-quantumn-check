'use strict';
/**
 * Module cấu hình duy nhất của ứng dụng. Mọi nơi khác đọc cấu hình qua đây,
 * không tự đọc process.env. Giá trị sai → dừng ngay lúc khởi động (fail-fast).
 */
const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..', '..');

function readInt(name, fallback, { min, max }) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Biến môi trường ${name}="${raw}" không hợp lệ (cần số nguyên ${min}..${max}).`);
  }
  return value;
}

const config = Object.freeze({
  rootDir: ROOT_DIR,
  publicDir: path.join(ROOT_DIR, 'public'),
  dataDir: path.join(ROOT_DIR, 'data'),
  host: process.env.HOST || '127.0.0.1',
  port: readInt('PORT', 5180, { min: 1, max: 65535 }),
  /** Cổng đích được phép kiểm tra (chống dùng công cụ để quét cổng tuỳ ý). */
  allowedTargetPorts: Object.freeze([443, 8443]),
  /** Thời gian chờ cho mỗi lần bắt tay TLS (ms). */
  probeTimeoutMs: readInt('PROBE_TIMEOUT_MS', 7000, { min: 1000, max: 30000 }),
  dnsTimeoutMs: readInt('DNS_TIMEOUT_MS', 4000, { min: 500, max: 15000 }),
  /** Số lần kiểm tra tối đa mỗi IP trong 1 phút. */
  rateLimitPerMinute: readInt('RATE_LIMIT_PER_MINUTE', 12, { min: 1, max: 1000 }),
  /** Số phiên kiểm tra chạy đồng thời tối đa trên toàn server. */
  maxConcurrentChecks: readInt('MAX_CONCURRENT_CHECKS', 4, { min: 1, max: 64 }),
  /** Kết quả cùng tên miền:cổng được dùng lại trong khoảng này (giây). */
  resultCacheSeconds: readInt('RESULT_CACHE_SECONDS', 600, { min: 0, max: 86400 }),
  /** Tin header X-Forwarded-For chỉ khi chạy sau reverse proxy tin cậy. */
  trustProxy: process.env.TRUST_PROXY === '1',
});

module.exports = config;
