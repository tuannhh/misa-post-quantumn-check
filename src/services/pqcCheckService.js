'use strict';
/**
 * Nghiệp vụ chính: kiểm tra 1 tên miền có dùng trao đổi khoá hậu lượng tử X25519MLKEM768 không.
 * Chạy 8 phép bắt tay TLS thật, tổng hợp kết luận, điểm sẵn sàng và khuyến nghị.
 */
const { runProbe, PQ_GROUP } = require('../lib/tlsProbe');
const { resolvePublicIp, pickProbeIp, tcpReachable } = require('../lib/netGuard');
const { normalizeDomain, domainSuffix, InputError } = require('../lib/domain');

const CLASSICAL = ['X25519', 'P-256', 'P-384'];
/** Thời gian chờ khi thử kết nối IPv6 trước lúc đo (ms). */
const IPV6_REACH_TIMEOUT_MS = 1500;

/** Định nghĩa các phép thử. Thứ tự này cũng là thứ tự hiển thị. */
const PROBES = [
  { name: 'pq_only', groups: [PQ_GROUP], withCert: true },
  { name: 'browser_like', groups: [PQ_GROUP, 'X25519'] },
  // OpenSSL chỉ gửi key share cho nhóm đầu tiên → nếu kết quả vẫn là PQ, máy chủ đã gửi HelloRetryRequest.
  { name: 'classical_first', groups: ['X25519', PQ_GROUP] },
  { name: 'classical_only', groups: CLASSICAL, withCert: true },
  { name: 'tls12', groups: CLASSICAL, minVersion: 'TLSv1.2', maxVersion: 'TLSv1.2', withCert: true },
  { name: 'aes256_gcm', groups: [PQ_GROUP, 'X25519'], ciphers: 'TLS_AES_256_GCM_SHA384' },
  { name: 'aes128_gcm', groups: [PQ_GROUP, 'X25519'], ciphers: 'TLS_AES_128_GCM_SHA256' },
  { name: 'chacha20', groups: [PQ_GROUP, 'X25519'], ciphers: 'TLS_CHACHA20_POLY1305_SHA256' },
];

/** Trọng số điểm sẵn sàng hậu lượng tử (tổng 100). Giải thích ở memory-bank/05-business-logic.md. */
const SCORE_WEIGHTS = Object.freeze({
  supported: 45,
  preferred: 20,
  enforced: 10,
  classical_fallback: 10,
  aes256: 5,
  chacha20: 5,
  certificate_valid: 5,
});

function validatePort(rawPort, allowedPorts) {
  const port = rawPort === undefined || rawPort === null || rawPort === '' ? 443 : Number(rawPort);
  if (!allowedPorts.includes(port)) {
    throw new InputError('port_not_allowed', `Chỉ kiểm tra được cổng ${allowedPorts.join(' hoặc ')}.`);
  }
  return port;
}

/**
 * @param {{domain: string, port?: string|number}} input
 * @param {{allowedPorts: number[], probeTimeoutMs: number, dnsTimeoutMs: number}} opts
 */
async function checkDomain(input, opts) {
  const hostname = normalizeDomain(input.domain);
  const port = validatePort(input.port, opts.allowedPorts);
  const resolved = await resolvePublicIp(hostname, opts.dnsTimeoutMs);
  // Ưu tiên đo qua IPv6; không vào được thì dùng IPv4 (lý do ghi ở ipv6_status).
  const reachMs = Math.min(IPV6_REACH_TIMEOUT_MS, opts.probeTimeoutMs);
  const target = await pickProbeIp(resolved, (addr) => tcpReachable(addr, port, reachMs));
  const { ip } = target;

  const probes = await Promise.all(
    PROBES.map(async (def) => {
      const result = await runProbe({ ...def, ip, hostname, port, timeoutMs: opts.probeTimeoutMs });
      return { name: def.name, ...result };
    }),
  );

  const certificate = pickCertificate(probes);
  probes.forEach((p) => delete p.certificate);

  const analysis = analyze(probes, certificate);
  return {
    domain: hostname,
    port,
    suffix: domainSuffix(hostname),
    ip,
    ip_family: target.family,
    ipv6_status: target.ipv6_status,
    ipv6_error: target.ipv6_error,
    ipv6: resolved.ipv6.slice(0, 8),
    ipv4: resolved.ipv4.slice(0, 8),
    all_ips: resolved.allIps.slice(0, 16),
    checked_at: new Date().toISOString(),
    ...analysis,
    probes,
    certificate,
  };
}

function pickCertificate(probes) {
  for (const p of probes) if (p.ok && p.certificate) return p.certificate;
  return null;
}

/** Tổng hợp kết luận từ kết quả các phép thử. Hàm thuần, không I/O → dễ kiểm thử. */
function analyze(probes, certificate) {
  const by = Object.fromEntries(probes.map((p) => [p.name, p]));
  const usedPq = (p) => Boolean(p && p.ok && p.kx_group === PQ_GROUP);

  const pqc = {
    supported: usedPq(by.pq_only),
    preferred: usedPq(by.browser_like),
    enforced: usedPq(by.classical_first),
    classical_fallback: Boolean(by.classical_only && by.classical_only.ok),
  };
  const tls13 = probes.some((p) => p.ok && p.tls_version === 'TLSv1.3');
  const tls12 = Boolean(by.tls12 && by.tls12.ok);
  const reachable = probes.some((p) => p.ok);

  let status;
  if (!reachable) status = 'unreachable';
  else if (pqc.supported && pqc.preferred) status = 'quantum_safe';
  else if (pqc.supported) status = 'partial';
  else if (tls13) status = 'classical';
  else status = 'legacy';

  const factors = {
    supported: pqc.supported,
    preferred: pqc.preferred,
    enforced: pqc.enforced,
    classical_fallback: pqc.classical_fallback,
    aes256: usedOk(by.aes256_gcm),
    chacha20: usedOk(by.chacha20),
    certificate_valid: Boolean(certificate && certificate.days_remaining >= 0),
  };
  const score = reachable
    ? Object.entries(SCORE_WEIGHTS).reduce((sum, [k, w]) => sum + (factors[k] ? w : 0), 0)
    : 0;

  return {
    status,
    score,
    grade: gradeOf(score, status),
    pqc,
    tls13_supported: tls13,
    tls12_supported: tls12,
    factors,
    recommendations: recommend({ status, pqc, tls12, tls13, certificate, factors }),
  };
}

function usedOk(p) {
  return Boolean(p && p.ok);
}

function gradeOf(score, status) {
  if (status === 'unreachable') return '–';
  if (score >= 90) return 'A+';
  if (score >= 80) return 'A';
  if (score >= 65) return 'B';
  if (score >= 45) return 'C';
  if (score >= 25) return 'D';
  return 'F';
}

function recommend({ status, pqc, tls12, tls13, certificate, factors }) {
  const out = [];
  if (status === 'unreachable') {
    out.push({ level: 'info', text: 'Không bắt tay TLS được với máy chủ. Kiểm tra cổng, tường lửa, hoặc máy chủ có thể chặn dải IP của công cụ.' });
    return out;
  }
  if (!tls13) out.push({ level: 'critical', text: 'Bật TLS 1.3. Không có TLS 1.3 thì không thể có trao đổi khoá hậu lượng tử.' });
  if (!pqc.supported) {
    out.push({ level: 'critical', text: 'Nâng thành phần kết thúc TLS (OpenSSL ≥ 3.5, Go ≥ 1.24, CDN/WAF đã bật PQ) và thêm X25519MLKEM768 vào danh sách nhóm.' });
    out.push({ level: 'warn', text: 'Rà cấu hình ghi cứng như "ssl_ecdh_curve X25519:prime256v1;" — dòng này tắt nhóm lai mà không báo lỗi.' });
  } else if (!pqc.preferred) {
    out.push({ level: 'warn', text: 'Máy chủ hỗ trợ nhưng chưa ưu tiên X25519MLKEM768. Đưa nhóm này lên đầu danh sách nhóm.' });
  }
  if (pqc.supported && !pqc.enforced) {
    out.push({ level: 'info', text: 'Máy chủ chưa chủ động đòi PQ khi client gửi khoá X25519 trước. Với OpenSSL ≥ 3.5 (nginx): tách PQ thành bậc riêng bằng dấu "/", ví dụ "ssl_ecdh_curve X25519MLKEM768/X25519:prime256v1;", hoặc bỏ dòng ssl_ecdh_curve để dùng mặc định. Viết bằng dấu ":" chỉ là hỗ trợ, không ép.' });
  }
  if (pqc.supported && !pqc.classical_fallback) {
    out.push({ level: 'warn', text: 'Client chưa hỗ trợ PQ đang không kết nối được bằng TLS 1.3. Giữ nhóm cổ điển làm dự phòng.' });
  }
  if (certificate && !certificate.pq_signature) {
    out.push({ level: 'info', text: 'Chứng chỉ vẫn ký bằng thuật toán cổ điển. Lên kế hoạch ML-DSA khi CA và trình duyệt hỗ trợ.' });
  }
  if (certificate && certificate.days_remaining < 30) {
    out.push({ level: certificate.days_remaining < 0 ? 'critical' : 'warn', text: `Chứng chỉ ${certificate.days_remaining < 0 ? 'đã hết hạn' : `còn ${certificate.days_remaining} ngày`}. Gia hạn sớm.` });
  }
  if (tls12) out.push({ level: 'info', text: 'TLS 1.2 vẫn mở. Chỉ tắt khi mọi client của bạn đã dùng được TLS 1.3.' });
  if (!factors.aes256) out.push({ level: 'info', text: 'Cân nhắc bật TLS_AES_256_GCM_SHA384 để có biên an toàn tốt hơn trước thuật toán Grover.' });
  out.push({ level: 'info', text: 'Kiểm tra riêng chặng từ CDN/WAF về máy chủ gốc — kết quả này chỉ phản ánh điểm kết thúc TLS đầu tiên.' });
  return out;
}

module.exports = { checkDomain, analyze, validatePort, SCORE_WEIGHTS, PROBES };
