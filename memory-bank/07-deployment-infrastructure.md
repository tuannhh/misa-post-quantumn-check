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

## Triển khai Netlify (đang chạy)

- URL: **https://misa-pqc.netlify.app** · Admin: `https://app.netlify.com/projects/misa-pqc` · Site ID `6cb31460-726d-413f-adcd-ffedc3d66aa3` · team `tuanbui88vn`.
- Cấu hình: `netlify.toml` (publish `public/`, functions `netlify/functions/`, bundler esbuild, header bảo mật + CSP cho file tĩnh). Function tự gắn header từ `SECURITY_HEADERS` (`src/lib/http.js`).
- **Không có bước build** và **không nối với GitHub**: deploy thủ công từ máy bằng Netlify CLI (đã đăng nhập; CLI chạy qua `npx`):

```powershell
npm test
npm run scan        # (khi muốn làm mới Radar) quét watchlist → data/history.json
npm run snapshot    # tạo netlify/data/stats-snapshot.json (chỉ watchlist)
npx -y netlify-cli deploy           # bản nháp: kiểm tra URL nháp trước
npx -y netlify-cli deploy --prod    # lên production
```

- Thư mục đã link sẵn (`.netlify/state.json`, không commit). Máy khác: `npx -y netlify-cli link --id 6cb31460-726d-413f-adcd-ffedc3d66aa3`.
- Kiểm tra sau deploy: `curl https://misa-pqc.netlify.app/api/health` phải thấy `openssl` ≥ 3.5; thử `/api/check?domain=misa.vn` (A+).
- Netlify tự chèn script `/.netlify/scripts/hud` vào HTML; CSP của trang chặn inline code của script đó nên console có 2 lỗi CSP. Đây **không** phải lỗi của trang. Muốn hết lỗi thì tắt thanh công cụ (Netlify Drawer) trong cài đặt site trên Netlify.
- Giới hạn của bản Netlify: xem bảng "Khác biệt của bản Netlify" trong `04-api-reference.md`.

## Tự triển khai trên máy chủ riêng (chưa làm)

Cần khi muốn đo được qua IPv6 hoặc lưu lịch sử. Lưu ý:
1. Đặt sau reverse proxy có HTTPS (nginx/Caddy/CDN), bật `TRUST_PROXY=1`, `HOST=0.0.0.0` hoặc socket nội bộ.
2. **Chạy một tiến trình duy nhất**: rate limit, cache và hàng chờ đều nằm trong bộ nhớ (xem `09`). Muốn chạy nhiều instance thì phải chuyển sang Redis hoặc tương đương.
3. Gắn volume bền cho `data/` để giữ lịch sử.
4. Chạy `npm run scan` định kỳ (ví dụ mỗi ngày) để làm mới Radar.
5. Server tắt êm khi nhận SIGTERM: ghi lịch sử, đóng kết nối, tối đa 5 giây.
6. Health check: `GET /api/health`.
7. Nên chặn kết nối ra từ máy chủ tới mạng nội bộ ở tầng hạ tầng (lớp bảo vệ thứ hai, bổ sung cho `netGuard`).
