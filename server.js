'use strict';
/**
 * Điểm khởi động: nạp cấu hình, kiểm tra môi trường, đăng ký router, lắng nghe, tắt êm.
 */
const http = require('node:http');
const config = require('./src/config');
const { createApiRouter } = require('./src/routes/api');
const { createCheckHistoryRepo } = require('./src/repositories/checkHistoryRepo');
const { applySecurityHeaders, serveStatic, sendError } = require('./src/lib/http');

function assertRuntime() {
  const [major, minor] = (process.versions.openssl || '0.0').split('.').map(Number);
  if (major < 3 || (major === 3 && minor < 5)) {
    throw new Error(`Cần Node.js dùng OpenSSL >= 3.5 để có nhóm X25519MLKEM768 (đang có ${process.versions.openssl}).`);
  }
}

function main() {
  assertRuntime();
  const historyRepo = createCheckHistoryRepo(config.dataDir);
  const apiRoute = createApiRouter({ config, historyRepo });

  const server = http.createServer(async (req, res) => {
    applySecurityHeaders(res);
    let url;
    try {
      url = new URL(req.url, 'http://localhost');
    } catch {
      return sendError(res, 400, 'bad_request', 'URL không hợp lệ.');
    }
    if (await apiRoute(req, res, url)) return;
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, url, config.publicDir)) return;
    sendError(res, 404, 'not_found', 'Không tìm thấy trang.');
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 15_000;

  server.listen(config.port, config.host, () => {
    console.log(`MISA PQC Shield chạy tại http://${config.host}:${config.port} (OpenSSL ${process.versions.openssl})`);
  });

  const shutdown = (signal) => {
    console.log(`Nhận ${signal}, đang tắt...`);
    try {
      historyRepo.flushNow();
    } catch (err) {
      console.error('Không lưu được lịch sử khi tắt:', err.message);
    }
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main();
