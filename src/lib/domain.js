'use strict';
/**
 * Chuẩn hoá và kiểm tra tên miền người dùng nhập.
 * Chấp nhận cả URL dán vào ("https://a.vn/path?x"), trả về hostname thuần.
 */
const net = require('node:net');
const { domainToASCII } = require('node:url');

const MAX_INPUT_LENGTH = 300;
const LABEL_RE = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

class InputError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.status = 400;
  }
}

/**
 * @param {string} input chuỗi người dùng nhập
 * @returns {string} hostname dạng ASCII (punycode), chữ thường
 */
function normalizeDomain(input) {
  if (typeof input !== 'string') throw new InputError('invalid_domain', 'Hãy nhập tên miền.');
  let value = input.trim();
  if (!value) throw new InputError('invalid_domain', 'Hãy nhập tên miền.');
  if (value.length > MAX_INPUT_LENGTH) throw new InputError('invalid_domain', 'Tên miền quá dài.');

  // Bỏ scheme, đường dẫn, query, cổng, thông tin đăng nhập nếu người dùng dán cả URL.
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  value = value.split(/[/?#]/)[0];
  value = value.replace(/^.*@/, '');
  if (value.startsWith('[')) throw new InputError('ip_not_allowed', 'Hãy nhập tên miền, công cụ không nhận địa chỉ IP.');
  value = value.replace(/:\d+$/, '').replace(/\.$/, '').toLowerCase();

  if (net.isIP(value)) throw new InputError('ip_not_allowed', 'Hãy nhập tên miền, công cụ không nhận địa chỉ IP.');

  const ascii = domainToASCII(value);
  if (!ascii || ascii.length > 253) throw new InputError('invalid_domain', 'Tên miền chưa hợp lệ. Ví dụ hợp lệ: misa.vn');
  const labels = ascii.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL_RE.test(l)) || /^\d+$/.test(labels[labels.length - 1])) {
    throw new InputError('invalid_domain', 'Tên miền chưa hợp lệ. Ví dụ hợp lệ: misa.vn');
  }
  return ascii;
}

/**
 * Phần mở rộng tên miền dùng cho thống kê: "com.vn", "vn", "com"...
 * Nhận diện đuôi 2 cấp của .vn; các đuôi khác lấy nhãn cuối.
 */
function domainSuffix(hostname) {
  const labels = hostname.split('.');
  const last = labels[labels.length - 1];
  if (last === 'vn' && labels.length >= 3) {
    const second = labels[labels.length - 2];
    const VN_SECOND_LEVEL = new Set(['com', 'net', 'org', 'edu', 'gov', 'int', 'ac', 'biz', 'info', 'name', 'pro', 'health', 'id', 'io', 'ai']);
    if (VN_SECOND_LEVEL.has(second)) return `${second}.vn`;
  }
  return last;
}

module.exports = { normalizeDomain, domainSuffix, InputError };
