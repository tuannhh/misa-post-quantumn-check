'use strict';
/**
 * Lưu kết quả kiểm tra gần nhất của mỗi tên miền:cổng vào file JSON (data/history.json).
 * Ghi theo kiểu atomic (ghi file tạm rồi rename) và gom ghi (debounce) để không ghi đĩa liên tục.
 * Đây là tầng duy nhất biết định dạng lưu trữ.
 */
const fs = require('node:fs');
const path = require('node:path');

const MAX_RECORDS = 50000;

function createCheckHistoryRepo(dataDir) {
  const file = path.join(dataDir, 'history.json');
  /** @type {Map<string, object>} */
  const records = new Map();
  let timer = null;

  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (Array.isArray(raw.records)) raw.records.forEach((r) => records.set(`${r.domain}:${r.port}`, r));
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`[history] Bỏ qua file lịch sử hỏng: ${err.message}`);
  }

  function flushNow() {
    timer = null;
    fs.mkdirSync(dataDir, { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, records: [...records.values()] }));
    fs.renameSync(tmp, file);
  }

  function scheduleFlush() {
    if (timer) return;
    timer = setTimeout(() => {
      try {
        flushNow();
      } catch (err) {
        console.error(`[history] Ghi lịch sử thất bại: ${err.message}`);
      }
    }, 1500);
    timer.unref();
  }

  return {
    /** Lưu bản tóm tắt (không lưu IP hay chi tiết chứng chỉ). source: 'user' | 'watchlist'. */
    save(result, source) {
      const key = `${result.domain}:${result.port}`;
      const prev = records.get(key);
      records.set(key, {
        domain: result.domain,
        port: result.port,
        suffix: result.suffix,
        status: result.status,
        score: result.score,
        grade: result.grade,
        kx_group: (result.probes.find((p) => p.name === 'browser_like') || {}).kx_group || null,
        checked_at: result.checked_at,
        // Một tên miền đã thuộc watchlist thì giữ nhãn watchlist.
        source: prev && prev.source === 'watchlist' ? 'watchlist' : source,
      });
      if (records.size > MAX_RECORDS) records.delete(records.keys().next().value);
      scheduleFlush();
    },
    all() {
      return [...records.values()];
    },
    flushNow,
  };
}

module.exports = { createCheckHistoryRepo };
