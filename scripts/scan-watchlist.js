'use strict';
/**
 * Quét danh sách tên miền công khai (scripts/watchlist.txt) và lưu vào lịch sử với nhãn "watchlist".
 * Kết quả watchlist là danh sách duy nhất được hiện tên cụ thể ở bảng xếp hạng công khai.
 *
 * Chạy: node scripts/scan-watchlist.js [đường-dẫn-danh-sách]
 */
const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const { checkDomain } = require('../src/services/pqcCheckService');
const { createCheckHistoryRepo } = require('../src/repositories/checkHistoryRepo');

const CONCURRENCY = 3;

async function main() {
  const listPath = process.argv[2] || path.join(__dirname, 'watchlist.txt');
  const domains = fs.readFileSync(listPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.replace(/#.*/, '').trim())
    .filter(Boolean);

  const repo = createCheckHistoryRepo(config.dataDir);
  let index = 0;
  let done = 0;

  async function worker() {
    while (index < domains.length) {
      const domain = domains[index++];
      try {
        const result = await checkDomain({ domain, port: 443 }, {
          allowedPorts: config.allowedTargetPorts,
          probeTimeoutMs: config.probeTimeoutMs,
          dnsTimeoutMs: config.dnsTimeoutMs,
        });
        repo.save(result, 'watchlist');
        console.log(`${String(++done).padStart(3)}/${domains.length}  ${result.grade.padEnd(2)} ${String(result.score).padStart(3)}  ${result.status.padEnd(12)} ${domain}`);
      } catch (err) {
        console.log(`${String(++done).padStart(3)}/${domains.length}  !! ${domain}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  repo.flushNow();
  console.log('Đã lưu vào data/history.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
