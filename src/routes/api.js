'use strict';
/**
 * Tầng tiếp nhận request cho /api/*. Chỉ đọc tham số, gọi service, định dạng phản hồi.
 * Hình dạng phản hồi thống nhất: { data } khi thành công, { error: { code, message } } khi lỗi.
 */
const { checkDomain } = require('../services/pqcCheckService');
const { buildStats } = require('../services/statsService');
const { FixedWindowRateLimiter, Semaphore, TtlCache } = require('../lib/limits');
const { sendJson, sendError, clientIp } = require('../lib/http');

function createApiRouter({ config, historyRepo }) {
  const limiter = new FixedWindowRateLimiter({ limit: config.rateLimitPerMinute, windowMs: 60_000 });
  const semaphore = new Semaphore(config.maxConcurrentChecks);
  const cache = new TtlCache(config.resultCacheSeconds * 1000);
  /** Gộp các request trùng tên miền đang chạy dở thành 1 lần kiểm tra. */
  const inflight = new Map();

  async function handleCheck(req, res, url) {
    const domain = url.searchParams.get('domain');
    const port = url.searchParams.get('port');
    const refresh = url.searchParams.get('refresh') === '1';
    const cacheKey = `${String(domain).trim().toLowerCase()}|${port || 443}`;

    if (!refresh) {
      const cached = cache.get(cacheKey);
      if (cached) return sendJson(res, 200, { data: { ...cached, cached: true } });
    }

    const rl = limiter.take(clientIp(req, config.trustProxy));
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec));
      return sendError(res, 429, 'rate_limited', `Bạn kiểm tra quá nhanh. Hãy thử lại sau ${rl.retryAfterSec} giây.`);
    }

    let task = inflight.get(cacheKey);
    if (!task) {
      task = semaphore
        .run(() => checkDomain({ domain, port }, {
          allowedPorts: config.allowedTargetPorts,
          probeTimeoutMs: config.probeTimeoutMs,
          dnsTimeoutMs: config.dnsTimeoutMs,
        }))
        .finally(() => inflight.delete(cacheKey));
      inflight.set(cacheKey, task);
    }

    const outcome = await task;
    if (outcome.busy) return sendError(res, 503, 'busy', 'Dịch vụ đang quá tải, hãy thử lại sau ít phút.');
    const result = outcome.value;
    cache.set(cacheKey, result);
    historyRepo.save(result, 'user');
    return sendJson(res, 200, { data: { ...result, cached: false } });
  }

  function handleStats(_req, res) {
    res.setHeader('Cache-Control', 'public, max-age=60');
    return sendJson(res, 200, { data: buildStats(historyRepo.all()) });
  }

  /** @returns {Promise<boolean>} true nếu đã xử lý request */
  return async function route(req, res, url) {
    if (!url.pathname.startsWith('/api/')) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendError(res, 405, 'method_not_allowed', 'Phương thức không được hỗ trợ.');
      return true;
    }
    try {
      if (url.pathname === '/api/check') await handleCheck(req, res, url);
      else if (url.pathname === '/api/stats') handleStats(req, res);
      else if (url.pathname === '/api/health') sendJson(res, 200, { data: { status: 'ok', openssl: process.versions.openssl } });
      else sendError(res, 404, 'not_found', 'Không tìm thấy API.');
    } catch (err) {
      if (err && err.status && err.code) {
        sendError(res, err.status, err.code, err.message);
      } else {
        console.error('[api] Lỗi không mong đợi:', err);
        sendError(res, 500, 'internal', 'Lỗi nội bộ, hãy thử lại sau.');
      }
    }
    return true;
  };
}

module.exports = { createApiRouter };
