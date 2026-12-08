'use strict';
/**
 * Tạo ảnh chụp thống kê cho bản Netlify (netlify/data/stats-snapshot.json).
 * Netlify Functions không có ổ đĩa bền, nên mục Radar dùng ảnh chụp này.
 * CHỈ lấy bản ghi watchlist: tên miền người dùng tự kiểm tra không bao giờ vào file công khai.
 *
 * Chạy: npm run scan  (làm mới data/history.json)  rồi  npm run snapshot
 */
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const { buildStats } = require('../src/services/statsService');

const source = path.join(config.dataDir, 'history.json');
const target = path.join(config.rootDir, 'netlify', 'data', 'stats-snapshot.json');

const raw = JSON.parse(fs.readFileSync(source, 'utf8'));
const watchlist = (raw.records || []).filter((r) => r.source === 'watchlist');
if (watchlist.length === 0) {
  console.error('Chưa có bản ghi watchlist. Chạy "npm run scan" trước.');
  process.exit(1);
}

const stats = buildStats(watchlist);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(stats, null, 2)}\n`);
console.log(`Đã ghi ${path.relative(config.rootDir, target)}: ${stats.total} tên miền, PQ ${stats.pq_rate}%, cập nhật ${stats.updated_at}`);
