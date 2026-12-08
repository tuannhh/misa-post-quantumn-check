# 07 — Triển khai & hạ tầng

## Yêu cầu

- **Node.js ≥ 24 có OpenSSL ≥ 3.5.** Kiểm tra: `node -p process.versions.openssl`. Server tự dừng khi khởi động nếu OpenSSL thấp hơn 3.5 (`assertRuntime()` trong `server.js`).
- Máy chạy cần **ra Internet** ở cổng 443/8443 và phân giải DNS công khai.
- Không có dependency npm, nên không cần `npm install`.

## Chạy local

```powershell
npm start          # http://127.0.0.1:5180
npm test           # 10 test đơn vị
npm run scan       # quét scripts/watchlist.txt, ghi data/history.json (nhãn watchlist)
```

Trong app Claude Code, `.claude/launch.json` có cấu hình `pqc-shield` (cổng 5180) để mở preview.

## Biến môi trường

Đọc **duy nhất** ở `src/config/index.js`. Giá trị sai → dừng ngay khi khởi động.

| Biến | Mặc định | Giới hạn | Ý nghĩa |
|---|---|---|---|
| `HOST` | `127.0.0.1` | — | Địa chỉ lắng nghe. Đặt `0.0.0.0` khi chạy sau reverse proxy/container |
| `PORT` | `5180` | 1–65535 | Cổng HTTP |
| `PROBE_TIMEOUT_MS` | `7000` | 1000–30000 | Timeout mỗi phép bắt tay TLS |
| `DNS_TIMEOUT_MS` | `4000` | 500–15000 | Timeout phân giải DNS |
| `RATE_LIMIT_PER_MINUTE` | `12` | 1–1000 | Số lần kiểm tra mỗi IP mỗi phút |
| `MAX_CONCURRENT_CHECKS` | `4` | 1–64 | Số lần kiểm tra chạy đồng thời trên toàn server |
| `RESULT_CACHE_SECONDS` | `600` | 0–86400 | Thời gian dùng lại kết quả |
| `TRUST_PROXY` | (tắt) | `1` để bật | Tin `X-Forwarded-For`. **Chỉ bật khi chạy sau reverse proxy tin cậy**, nếu không người dùng có thể giả IP để vượt rate limit |

Cổng đích được phép kiểm tra (`443`, `8443`) cố định trong code, không đọc từ biến môi trường.

## Triển khai thật (chưa làm)

Khi triển khai, cần lưu ý:
1. Đặt sau reverse proxy có HTTPS (nginx/Caddy/CDN), bật `TRUST_PROXY=1`, `HOST=0.0.0.0` hoặc socket nội bộ.
2. **Chạy một tiến trình duy nhất**: rate limit, cache và hàng chờ đều nằm trong bộ nhớ (xem `09`). Muốn chạy nhiều instance thì phải chuyển sang Redis hoặc tương đương.
3. Gắn volume bền cho `data/` để giữ lịch sử.
4. Chạy `npm run scan` định kỳ (ví dụ mỗi ngày) để làm mới Radar.
5. Server tắt êm khi nhận SIGTERM: ghi lịch sử, đóng kết nối, tối đa 5 giây.
6. Health check: `GET /api/health`.
7. Nên chặn kết nối ra từ máy chủ tới mạng nội bộ ở tầng hạ tầng (lớp bảo vệ thứ hai, bổ sung cho `netGuard`).
