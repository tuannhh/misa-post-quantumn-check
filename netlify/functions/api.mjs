/**
 * Bản Netlify của /api/* (Netlify Functions v2). Dùng lại nguyên nghiệp vụ trong src/,
 * chỉ thay tầng HTTP (Request/Response) và nguồn thống kê (ảnh chụp tĩnh thay cho data/history.json).
 *
 * Khác bản server Node (src/routes/api.js):
 * - Không lưu lịch sử: function không có ổ đĩa bền, và vì vậy cũng không giữ tên miền người dùng kiểm tra.
 * - Rate limit và cache chỉ nằm trong bộ nhớ từng instance (xem memory-bank/09-technical-traps.md).
 * - Timeout ngắn hơn để cả lượt kiểm tra xong trước giới hạn thời gian của function.
 */
import pqc from '../../src/services/pqcCheckService.js';
import limits from '../../src/lib/limits.js';
import http from '../../src/lib/http.js';
import appConfig from '../../src/config/index.js';
import snapshot from '../data/stats-snapshot.json';

const { checkDomain } = pqc;
const { FixedWindowRateLimiter, TtlCache } = limits;

const PROBE_TIMEOUT_MS = Math.min(appConfig.probeTimeoutMs, 5000);
const DNS_TIMEOUT_MS = Math.min(appConfig.dnsTimeoutMs, 3000);

const limiter = new FixedWindowRateLimiter({ limit: appConfig.rateLimitPerMinute, windowMs: 60_000 });
const cache = new TtlCache(appConfig.resultCacheSeconds * 1000);

function opensslReady() {
  const [major, minor] = (process.versions.openssl || '0.0').split('.').map(Number);
  return major > 3 || (major === 3 && minor >= 5);
}

function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...http.SECURITY_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

const fail = (status, code, message, headers) => json(status, { error: { code, message } }, headers);

async function handleCheck(url, ip) {
  if (!opensslReady()) {
    return fail(503, 'runtime_unsupported', `Máy chủ chưa có OpenSSL ≥ 3.5 (đang có ${process.versions.openssl}).`);
  }
  const domain = url.searchParams.get('domain');
  const port = url.searchParams.get('port');
  const refresh = url.searchParams.get('refresh') === '1';
  const cacheKey = `${String(domain).trim().toLowerCase()}|${port || 443}`;

  if (!refresh) {
    const cached = cache.get(cacheKey);
    if (cached) return json(200, { data: { ...cached, cached: true } });
  }

  const rl = limiter.take(ip || 'unknown');
  if (!rl.allowed) {
    return fail(429, 'rate_limited', `Bạn kiểm tra quá nhanh. Hãy thử lại sau ${rl.retryAfterSec} giây.`, { 'Retry-After': String(rl.retryAfterSec) });
  }

  const result = await checkDomain({ domain, port }, {
    allowedPorts: appConfig.allowedTargetPorts,
    probeTimeoutMs: PROBE_TIMEOUT_MS,
    dnsTimeoutMs: DNS_TIMEOUT_MS,
  });
  cache.set(cacheKey, result);
  return json(200, { data: { ...result, cached: false } });
}

export default async (req, context) => {
  const url = new URL(req.url);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return fail(405, 'method_not_allowed', 'Phương thức không được hỗ trợ.');
  }
  try {
    switch (url.pathname) {
      case '/api/check':
        return await handleCheck(url, context.ip);
      case '/api/stats':
        return json(200, { data: snapshot }, { 'Cache-Control': 'public, max-age=300' });
      case '/api/health':
        return json(200, { data: { status: opensslReady() ? 'ok' : 'degraded', openssl: process.versions.openssl, node: process.versions.node } });
      default:
        return fail(404, 'not_found', 'Không tìm thấy API.');
    }
  } catch (err) {
    if (err && err.status && err.code) return fail(err.status, err.code, err.message);
    console.error('[api] Lỗi không mong đợi:', err);
    return fail(500, 'internal', 'Lỗi nội bộ, hãy thử lại sau.');
  }
};

export const config = { path: '/api/*' };
