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

/**
 * @returns {Promise<{ip: string, allIps: string[]}>} IP công khai đầu tiên (ưu tiên IPv4)
 */
async function resolvePublicIp(hostname, timeoutMs) {
  let records;
  try {
    records = await withTimeout(dns.lookup(hostname, { all: true, verbatim: true }), timeoutMs);
  } catch (err) {
    if (err instanceof ResolveError) throw err;
    if (err.code === 'ENOTFOUND' || err.code === 'ENODATA') {
      throw new ResolveError('dns_failed', 'Không tra được tên miền: tên không tồn tại hoặc chưa trỏ tới IP công khai.');
    }
    throw new ResolveError('dns_unavailable', 'Không tra được DNS lúc này, hãy thử lại sau.', 503);
  }
  const allIps = [...new Set(records.map((r) => r.address))];
  const publicIps = allIps.filter(isPublicIp);
  if (publicIps.length === 0) {
    throw new ResolveError('not_public', 'Tên miền không trỏ tới địa chỉ IP công khai nên không kiểm tra.');
  }
  const ip = publicIps.find((a) => net.isIPv4(a)) || publicIps[0];
  return { ip, allIps: publicIps };
}

module.exports = { resolvePublicIp, isPublicIp, ResolveError };
