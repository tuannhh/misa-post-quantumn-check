// Gọi API backend. Hình dạng phản hồi: { data } hoặc { error: { code, message } }.
const ERR_NETWORK = 'Không kết nối được tới dịch vụ kiểm tra. Hãy kiểm tra mạng rồi thử lại.';

async function getJson(url, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
  } catch (err) {
    throw new Error(err.name === 'AbortError' ? 'Quá thời gian chờ kết quả. Hãy thử lại.' : ERR_NETWORK);
  } finally {
    clearTimeout(timer);
  }
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* phản hồi không phải JSON */
  }
  if (!res.ok || !body || body.error) {
    const msg = body && body.error ? body.error.message : `Dịch vụ trả về lỗi không mong đợi (HTTP ${res.status}).`;
    const e = new Error(msg);
    e.code = body && body.error ? body.error.code : 'http_' + res.status;
    throw e;
  }
  return body.data;
}

export function checkDomain(domain, port, refresh = false) {
  const q = new URLSearchParams({ domain, port: String(port) });
  if (refresh) q.set('refresh', '1');
  return getJson(`/api/check?${q}`, 60000);
}

export function getStats() {
  return getJson('/api/stats', 15000);
}

/**
 * Đo trình duyệt của người xem qua endpoint trace công khai của Cloudflare Research.
 * @returns {Promise<{kex: string|null, pq: boolean}>}
 */
export async function checkBrowser() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch('https://pq.cloudflareresearch.com/cdn-cgi/trace', { signal: ctrl.signal, cache: 'no-store' });
    const text = await res.text();
    const line = text.split('\n').find((l) => l.startsWith('kex='));
    const kex = line ? line.slice(4).trim() : null;
    return { kex, pq: Boolean(kex && /MLKEM|Kyber/i.test(kex)) };
  } finally {
    clearTimeout(timer);
  }
}
