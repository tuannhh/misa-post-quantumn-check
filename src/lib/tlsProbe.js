'use strict';
/**
 * Một lần bắt tay TLS thật tới máy chủ, với danh sách nhóm trao đổi khoá do ta chỉ định.
 * Cần Node.js dùng OpenSSL >= 3.5 (có nhóm X25519MLKEM768).
 */
const tls = require('node:tls');

const PQ_GROUP = 'X25519MLKEM768';

/** Tên nhóm OpenSSL → tên chuẩn IANA hiển thị. */
const GROUP_DISPLAY = { 'P-256': 'secp256r1', 'P-384': 'secp384r1', prime256v1: 'secp256r1', secp384r1: 'secp384r1' };
const displayGroup = (g) => GROUP_DISPLAY[g] || g;

/**
 * @param {object} p
 * @param {string} p.ip         IP đã được netGuard xác nhận là công khai
 * @param {string} p.hostname   SNI
 * @param {number} p.port
 * @param {string[]} p.groups   thứ tự nhóm client chào (tên OpenSSL)
 * @param {'TLSv1.2'|'TLSv1.3'} [p.minVersion]
 * @param {'TLSv1.2'|'TLSv1.3'} [p.maxVersion]
 * @param {string} [p.ciphers]  chuỗi bộ mã OpenSSL (TLS 1.3 dùng tên TLS_AES_...)
 * @param {boolean} [p.withCert] có lấy thông tin chứng chỉ không
 * @param {number} p.timeoutMs
 */
function runProbe({ ip, hostname, port, groups, minVersion = 'TLSv1.3', maxVersion = 'TLSv1.3', ciphers, withCert = false, timeoutMs }) {
  return new Promise((resolve) => {
    const started = process.hrtime.bigint();
    let settled = false;
    const finish = (result, socket) => {
      if (settled) return;
      settled = true;
      if (socket) socket.destroy();
      resolve({ offered_groups: groups.map(displayGroup), ...result });
    };

    const options = {
      host: ip,
      port,
      servername: hostname,
      ecdhCurve: groups.join(':'),
      minVersion,
      maxVersion,
      ALPNProtocols: ['h2', 'http/1.1'],
      // Công cụ chỉ quan sát thuật toán, không đánh giá chuỗi tin cậy (xem 08-security-model).
      rejectUnauthorized: false,
    };
    if (ciphers) options.ciphers = ciphers;

    let socket;
    try {
      socket = tls.connect(options, () => {
        const ms = Number((process.hrtime.bigint() - started) / 1000000n);
        const eph = socket.getEphemeralKeyInfo() || {};
        const cipher = socket.getCipher() || {};
        const result = {
          ok: true,
          tls_version: socket.getProtocol(),
          kx_group: eph.name ? displayGroup(eph.name) : null,
          cipher_suite: cipher.standardName || cipher.name || null,
          alpn: socket.alpnProtocol || null,
          handshake_ms: ms,
          error: null,
        };
        if (withCert) result.certificate = extractCertificate(socket);
        finish(result, socket);
      });
    } catch (err) {
      finish({ ok: false, error: describeError(err) });
      return;
    }
    socket.setTimeout(timeoutMs, () => finish({ ok: false, error: 'quá thời gian chờ' }, socket));
    socket.on('error', (err) => finish({ ok: false, error: describeError(err) }, socket));
  });
}

function describeError(err) {
  const map = {
    ECONNREFUSED: 'máy chủ từ chối kết nối',
    ECONNRESET: 'máy chủ ngắt kết nối giữa chừng',
    ETIMEDOUT: 'quá thời gian chờ',
    EHOSTUNREACH: 'không tới được máy chủ',
    ENETUNREACH: 'không tới được mạng của máy chủ',
    ERR_SSL_SSLV3_ALERT_HANDSHAKE_FAILURE: 'máy chủ từ chối bắt tay với cấu hình này',
    'ERR_SSL_SSL/TLS_ALERT_HANDSHAKE_FAILURE': 'máy chủ từ chối bắt tay với cấu hình này',
    ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION: 'máy chủ không hỗ trợ phiên bản TLS này',
    ERR_SSL_UNSUPPORTED_PROTOCOL: 'máy chủ không hỗ trợ phiên bản TLS này',
    ERR_SSL_NO_SHARED_CIPHER: 'không có bộ mã chung',
    ERR_SSL_TLSV1_ALERT_INSUFFICIENT_SECURITY: 'máy chủ từ chối: không có thuật toán chung',
  };
  return map[err.code] || (err.code ? `lỗi bắt tay (${err.code})` : 'lỗi bắt tay');
}

function extractCertificate(socket) {
  try {
    const x509 = socket.getPeerX509Certificate();
    if (!x509) return null;
    const detail = socket.getPeerCertificate(true);
    let chainLength = 1;
    let cur = detail;
    const seen = new Set();
    while (cur && cur.issuerCertificate && cur.issuerCertificate !== cur && !seen.has(cur.fingerprint256)) {
      seen.add(cur.fingerprint256);
      chainLength += 1;
      cur = cur.issuerCertificate;
    }
    const key = x509.publicKey;
    const keyType = (key.asymmetricKeyType || '').toUpperCase();
    const details = key.asymmetricKeyDetails || {};
    const notAfter = new Date(x509.validTo);
    const sigAlg = x509.signatureAlgorithm || null;
    return {
      subject: oneLine(x509.subject),
      issuer: oneLine(x509.issuer),
      not_before: new Date(x509.validFrom).toISOString(),
      not_after: notAfter.toISOString(),
      days_remaining: Math.floor((notAfter.getTime() - Date.now()) / 86400000),
      san: (x509.subjectAltName || '').split(',').map((s) => s.trim().replace(/^DNS:/, '')).filter(Boolean).slice(0, 50),
      public_key_algorithm: keyType === 'EC' ? 'ECDSA' : keyType || null,
      public_key_bits: details.modulusLength || curveBits(details.namedCurve) || null,
      public_key_curve: details.namedCurve || null,
      signature_algorithm: sigAlg,
      pq_signature: /ml-?dsa|slh-?dsa|dilithium|falcon|sphincs/i.test(sigAlg || ''),
      chain_length: chainLength,
    };
  } catch {
    return null;
  }
}

function oneLine(dn) {
  return (dn || '').split('\n').filter(Boolean).join(', ');
}

function curveBits(curve) {
  return { prime256v1: 256, secp384r1: 384, secp521r1: 521 }[curve];
}

module.exports = { runProbe, PQ_GROUP };
