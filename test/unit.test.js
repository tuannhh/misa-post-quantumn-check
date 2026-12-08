'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeDomain, domainSuffix } = require('../src/lib/domain');
const { isPublicIp, pickProbeIp } = require('../src/lib/netGuard');
const { analyze, validatePort, SCORE_WEIGHTS } = require('../src/services/pqcCheckService');
const { buildStats } = require('../src/services/statsService');
const { FixedWindowRateLimiter } = require('../src/lib/limits');

test('normalizeDomain: nhận URL, bỏ scheme/path/cổng, chữ thường', () => {
  assert.equal(normalizeDomain('https://WWW.Misa.vn/abc?x=1#y'), 'www.misa.vn');
  assert.equal(normalizeDomain(' misa.vn:8443 '), 'misa.vn');
  assert.equal(normalizeDomain('user:pass@misa.vn'), 'misa.vn');
  assert.equal(normalizeDomain('misa.vn.'), 'misa.vn');
  assert.match(normalizeDomain('bộcôngthương.vn'), /^xn--[a-z0-9-]+\.vn$/);
});

test('normalizeDomain: từ chối IP, rỗng, sai định dạng', () => {
  for (const bad of ['', '   ', '127.0.0.1', '[::1]', 'localhost', 'a..vn', '-a.vn', 'a.123', 'x'.repeat(301), null]) {
    assert.throws(() => normalizeDomain(bad), (err) => err.status === 400, `phải từ chối: ${bad}`);
  }
});

test('domainSuffix: nhận diện đuôi .vn 2 cấp', () => {
  assert.equal(domainSuffix('misa.com.vn'), 'com.vn');
  assert.equal(domainSuffix('a.b.gov.vn'), 'gov.vn');
  assert.equal(domainSuffix('misa.vn'), 'vn');
  assert.equal(domainSuffix('www.misa.vn'), 'vn');
  assert.equal(domainSuffix('example.com'), 'com');
});

test('isPublicIp: chặn dải nội bộ (chống SSRF)', () => {
  for (const ip of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '192.168.1.1', '172.16.0.5', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPublicIp(ip), false, ip);
  }
  for (const ip of ['1.1.1.1', '103.161.22.147', '2606:4700::1111']) assert.equal(isPublicIp(ip), true, ip);
});

test('validatePort: chỉ 443/8443, mặc định 443', () => {
  assert.equal(validatePort(undefined, [443, 8443]), 443);
  assert.equal(validatePort('8443', [443, 8443]), 8443);
  assert.throws(() => validatePort('22', [443, 8443]));
  assert.throws(() => validatePort('abc', [443, 8443]));
});

const PQ = 'X25519MLKEM768';
const ok = (name, kx, extra = {}) => ({ name, ok: true, tls_version: 'TLSv1.3', kx_group: kx, ...extra });
const fail = (name) => ({ name, ok: false, error: 'x' });
const cert = { days_remaining: 100, pq_signature: false };

test('analyze: máy chủ hỗ trợ đầy đủ → quantum_safe, 100 điểm, A+', () => {
  const r = analyze([
    ok('pq_only', PQ), ok('browser_like', PQ), ok('classical_first', PQ), ok('classical_only', 'X25519'),
    ok('tls12', 'X25519', { tls_version: 'TLSv1.2' }), ok('aes256_gcm', PQ), ok('aes128_gcm', PQ), ok('chacha20', PQ),
  ], cert);
  assert.equal(r.status, 'quantum_safe');
  assert.equal(r.score, Object.values(SCORE_WEIGHTS).reduce((a, b) => a + b, 0));
  assert.equal(r.score, 100);
  assert.equal(r.grade, 'A+');
});

test('analyze: hỗ trợ nhưng không ưu tiên → partial', () => {
  const r = analyze([ok('pq_only', PQ), ok('browser_like', 'X25519'), ok('classical_first', 'X25519'), ok('classical_only', 'X25519')], cert);
  assert.equal(r.status, 'partial');
  assert.equal(r.pqc.preferred, false);
  assert.ok(r.recommendations.some((x) => x.text.includes('chưa ưu tiên')));
});

test('analyze: chỉ cổ điển TLS 1.3 → classical; chỉ TLS 1.2 → legacy; không kết nối → unreachable', () => {
  assert.equal(analyze([fail('pq_only'), ok('browser_like', 'X25519'), ok('classical_only', 'X25519')], cert).status, 'classical');
  assert.equal(analyze([fail('pq_only'), ok('tls12', 'X25519', { tls_version: 'TLSv1.2' })], cert).status, 'legacy');
  const u = analyze([fail('pq_only'), fail('tls12')], null);
  assert.equal(u.status, 'unreachable');
  assert.equal(u.score, 0);
  assert.equal(u.grade, '–');
});

test('buildStats: chỉ lộ tên miền watchlist, tỉ lệ tính trên số đã kết luận', () => {
  const recs = [
    { domain: 'a.vn', suffix: 'vn', status: 'quantum_safe', score: 100, source: 'watchlist', checked_at: '2026-12-08T01:00:00Z' },
    { domain: 'secret.internal.vn', suffix: 'vn', status: 'classical', score: 20, source: 'user', checked_at: '2026-12-08T02:00:00Z' },
    { domain: 'c.com.vn', suffix: 'com.vn', status: 'unreachable', score: 0, source: 'user', checked_at: '2026-12-08T00:00:00Z' },
  ];
  const s = buildStats(recs);
  assert.equal(s.total, 3);
  assert.equal(s.concluded, 2);
  assert.equal(s.pq_rate, 50);
  assert.deepEqual(s.watchlist.map((w) => w.domain), ['a.vn']);
  assert.equal(JSON.stringify(s).includes('secret.internal.vn'), false);
  assert.equal(s.updated_at, '2026-12-08T02:00:00Z');
});

test('FixedWindowRateLimiter: chặn khi vượt giới hạn', () => {
  const l = new FixedWindowRateLimiter({ limit: 2, windowMs: 60000 });
  assert.equal(l.take('ip').allowed, true);
  assert.equal(l.take('ip').allowed, true);
  const third = l.take('ip');
  assert.equal(third.allowed, false);
  assert.ok(third.retryAfterSec > 0);
  assert.equal(l.take('other').allowed, true);
});

test('pickProbeIp: ưu tiên IPv6, chuyển IPv4 khi không vào được và ghi lý do', async () => {
  const v4 = ['1.1.1.1'];
  const v6 = ['2606:4700:4700::1111'];
  const ok = async () => ({ ok: true });
  const noRoute = async () => ({ ok: false, code: 'ENETUNREACH' });
  const timeout = async () => ({ ok: false, code: 'ETIMEDOUT' });
  const never = async () => { throw new Error('không được gọi'); };

  assert.deepEqual(await pickProbeIp({ ipv4: v4, ipv6: v6 }, ok), { ip: v6[0], family: 6, ipv6_status: 'used', ipv6_error: null });
  assert.deepEqual(await pickProbeIp({ ipv4: v4, ipv6: v6 }, noRoute), { ip: v4[0], family: 4, ipv6_status: 'no_route', ipv6_error: 'ENETUNREACH' });
  assert.deepEqual(await pickProbeIp({ ipv4: v4, ipv6: v6 }, timeout), { ip: v4[0], family: 4, ipv6_status: 'unreachable', ipv6_error: 'ETIMEDOUT' });
  assert.deepEqual(await pickProbeIp({ ipv4: v4, ipv6: [] }, never), { ip: v4[0], family: 4, ipv6_status: 'none', ipv6_error: null });
  assert.deepEqual(await pickProbeIp({ ipv4: [], ipv6: v6 }, never), { ip: v6[0], family: 6, ipv6_status: 'used', ipv6_error: null });
});
