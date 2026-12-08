'use strict';
/**
 * Chống SSRF: phân giải DNS rồi chỉ cho phép kết nối tới địa chỉ IP công khai.
 * Kết nối TLS dùng chính IP đã kiểm tra (không phân giải lại) để tránh DNS rebinding.
 */
const dns = require('node:dns').promises;
const net = require('node:net');

// Bẫy: net.BlockList so khớp IPv4 với cả dải IPv6-mapped (::ffff:0:0/96), nên phải tách
// 2 danh sách riêng; địa chỉ IPv6-mapped được tách ra IPv4 rồi kiểm tra bằng danh sách IPv4.
const blockV4 = new net.BlockList();
[
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].forEach(([addr, prefix]) => blockV4.addSubnet(addr, prefix, 'ipv4'));

const blockV6 = new net.BlockList();
[
  ['::', 128], ['::1', 128], ['64:ff9b::', 96], ['100::', 64], ['2001::', 32],
  ['2001:db8::', 32], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
].forEach(([addr, prefix]) => blockV6.addSubnet(addr, prefix, 'ipv6'));

const MAPPED_V4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

function isPublicIp(ip) {
  const family = net.isIP(ip);
  if (family === 4) return !blockV4.check(ip, 'ipv4');
  if (family === 6) {
    const mapped = MAPPED_V4.exec(ip);
    if (mapped) return isPublicIp(mapped[1]);
    if (/^::ffff:/i.test(ip)) return false; // dạng mapped viết hex: từ chối cho chắc
    return !blockV6.check(ip, 'ipv6');
  }
  return false;
}

class ResolveError extends Error {
  constructor(code, message, status = 422) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new ResolveError('dns_timeout', 'Phân giải DNS quá thời gian.')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

const NOT_FOUND_CODES = new Set(['ENOTFOUND', 'ENODATA']);

/**
 * Hỏi thẳng máy chủ DNS (c-ares) xem tên miền có thật sự không tồn tại không.
 * Cần vì resolver hệ thống ở một số môi trường (Netlify/AWS Lambda) trả mã lỗi khác ENOTFOUND
 * cho tên miền không tồn tại — xem memory-bank/09-technical-traps.md.
 */
async function confirmNotFound(hostname, timeoutMs) {
  try {
    const results = await withTimeout(Promise.allSettled([dns.resolve4(hostname), dns.resolve6(hostname)]), timeoutMs);
    return results.every((r) => r.status === 'rejected' && NOT_FOUND_CODES.has(r.reason && r.reason.code));
  } catch {
    return false;
  }
}

/**
 * @returns {Promise<{ip: string, allIps: string[]}>} IP công khai đầu tiên (ưu tiên IPv4)
 */
async function resolvePublicIp(hostname, timeoutMs) {
  let records;
  try {
    records = await withTimeout(dns.lookup(hostname, { all: true, verbatim: true }), timeoutMs);
  } catch (err) {
    if (err instanceof ResolveError) throw err;
    if (NOT_FOUND_CODES.has(err.code) || (await confirmNotFound(hostname, timeoutMs))) {
      throw new ResolveError('dns_failed', 'Không tra được tên miền: tên không tồn tại hoặc chưa trỏ tới IP công khai.');
    }
    console.warn(`[dns] Lỗi phân giải ${hostname}: ${err.code || err.message}`);
    throw new ResolveError('dns_unavailable', 'Không tra được DNS lúc này, hãy thử lại sau.', 503);
  }
  // dns.lookup (getaddrinfo) bỏ bản ghi AAAA khi máy đo không có IPv6 → hỏi thêm A/AAAA trực tiếp
  // để luôn liệt kê đủ cả IPv4 lẫn IPv6. Mọi địa chỉ vẫn qua isPublicIp bên dưới.
  const extra = await withTimeout(Promise.allSettled([dns.resolve4(hostname), dns.resolve6(hostname)]), timeoutMs)
    .then((rs) => rs.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])))
    .catch(() => []);
  const allIps = [...new Set([...records.map((r) => r.address), ...extra])];
  const publicIps = allIps.filter(isPublicIp);
  if (publicIps.length === 0) {
    throw new ResolveError('not_public', 'Tên miền không trỏ tới địa chỉ IP công khai nên không kiểm tra.');
  }
  return {
    allIps: publicIps,
    ipv4: publicIps.filter((a) => net.isIPv4(a)),
    ipv6: publicIps.filter((a) => net.isIPv6(a)),
  };
}

/** Mã lỗi cho thấy chính máy đo không có đường IPv6 (không phải lỗi của máy chủ được kiểm tra). */
const NO_ROUTE_CODES = new Set(['ENETUNREACH', 'EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EPROTONOSUPPORT']);

/** Thử mở kết nối TCP. @returns {Promise<{ok: boolean, code?: string}>} */
function tcpReachable(ip, port, timeoutMs) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: ip, port });
    const done = (result) => {
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs, () => done({ ok: false, code: 'ETIMEDOUT' }));
    socket.once('connect', () => done({ ok: true }));
    socket.once('error', (err) => done({ ok: false, code: err.code }));
  });
}

/**
 * Chọn IP để đo: ưu tiên IPv6. Nếu không vào được IPv6 thì chuyển sang IPv4 và ghi lại lý do.
 * ipv6_status: 'used' | 'none' (không có AAAA) | 'no_route' (máy đo không có IPv6) | 'unreachable' (IPv6 của máy chủ không phản hồi)
 * @param {{ipv4: string[], ipv6: string[]}} ips
 * @param {(ip: string) => Promise<{ok: boolean, code?: string}>} canReach
 */
async function pickProbeIp({ ipv4, ipv6 }, canReach) {
  if (ipv6.length === 0) return { ip: ipv4[0], family: 4, ipv6_status: 'none', ipv6_error: null };
  if (ipv4.length === 0) return { ip: ipv6[0], family: 6, ipv6_status: 'used', ipv6_error: null };
  const probe = await canReach(ipv6[0]);
  if (probe.ok) return { ip: ipv6[0], family: 6, ipv6_status: 'used', ipv6_error: null };
  return {
    ip: ipv4[0],
    family: 4,
    ipv6_status: NO_ROUTE_CODES.has(probe.code) ? 'no_route' : 'unreachable',
    ipv6_error: probe.code || null,
  };
}

module.exports = { resolvePublicIp, isPublicIp, pickProbeIp, tcpReachable, ResolveError };
