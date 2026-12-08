'use strict';
/**
 * Thống kê công khai. Chỉ trả số liệu tổng hợp; danh sách tên miền cụ thể chỉ lấy từ watchlist
 * (danh sách công khai do quản trị chọn) — không lộ tên miền người dùng tự kiểm tra.
 */

const STATUSES = ['quantum_safe', 'partial', 'classical', 'legacy', 'unreachable'];

function buildStats(records) {
  const byStatus = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  const suffixMap = new Map();
  for (const r of records) {
    if (byStatus[r.status] !== undefined) byStatus[r.status] += 1;
    const s = suffixMap.get(r.suffix) || { name: r.suffix, total: 0, pq: 0 };
    s.total += 1;
    if (r.status === 'quantum_safe' || r.status === 'partial') s.pq += 1;
    suffixMap.set(r.suffix, s);
  }
  const concluded = records.filter((r) => r.status !== 'unreachable').length;
  const pqCount = byStatus.quantum_safe + byStatus.partial;

  const watchlist = records
    .filter((r) => r.source === 'watchlist')
    .sort((a, b) => b.score - a.score || a.domain.localeCompare(b.domain))
    .map(({ domain, status, score, grade, kx_group, checked_at }) => ({ domain, status, score, grade, kx_group, checked_at }));

  const suffixes = [...suffixMap.values()]
    .filter((s) => s.total >= 1)
    .sort((a, b) => b.total - a.total)
    .slice(0, 12)
    .map((s) => ({ ...s, pq_rate: s.total ? Math.round((s.pq / s.total) * 1000) / 10 : 0 }));

  const updated = records.reduce((max, r) => (r.checked_at > max ? r.checked_at : max), '');

  return {
    total: records.length,
    concluded,
    pq_supported: pqCount,
    pq_rate: concluded ? Math.round((pqCount / concluded) * 1000) / 10 : 0,
    by_status: byStatus,
    suffixes,
    watchlist,
    updated_at: updated || null,
  };
}

module.exports = { buildStats };
