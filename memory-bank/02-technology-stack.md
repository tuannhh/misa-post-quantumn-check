# 02 — Công nghệ & kiến trúc

## Công nghệ

| Thành phần | Lựa chọn | Lý do |
|---|---|---|
| Runtime | **Node.js ≥ 24** chạy với **OpenSSL ≥ 3.5** (đang dùng Node 26.13.1 / OpenSSL 3.5.9) | OpenSSL 3.5 là bản đầu tiên có sẵn `X25519MLKEM768`. `tls.connect({ ecdhCurve })` cho phép chọn đúng nhóm cần thử. `server.js` kiểm tra phiên bản lúc khởi động (fail-fast). |
| HTTP server | `node:http` thuần, **không framework, không dependency npm** | Chỉ có 3 endpoint GET và file tĩnh. Ít dependency thì ít rủi ro chuỗi cung ứng, điều quan trọng với một công cụ bảo mật. |
| Lưu trữ | File JSON `data/history.json` | Chỉ lưu kết quả gần nhất của mỗi tên miền, không cần CSDL. Xem `03`. |
| Kiểm thử | `node --test` (có sẵn trong Node) | Không cần thêm thư viện. |
| Frontend | HTML + CSS + ES modules thuần, không có bước build | Trang đơn, dễ triển khai tĩnh. |
| Chuyển động | **GSAP 3.15.1** (core, ScrollTrigger, ScrambleTextPlugin), lưu sẵn ở `public/vendor/gsap/` | Tự phục vụ để CSP chỉ cần `script-src 'self'`. GSAP, kể cả plugin, miễn phí theo giấy phép chuẩn của GSAP. |
| Font | Be Vietnam Pro, JetBrains Mono (Google Fonts) | Hiển thị tiếng Việt tốt; font mono cho phần "kỹ thuật". |
| Ảnh minh hoạ | Tạo bằng Codex imagegen, nén sang WebP | Bản gốc PNG nằm ở `design/source-images/`. |

## Sơ đồ kiến trúc

```
Trình duyệt ──GET /api/check──► server.js ─► routes/api.js ──► services/pqcCheckService.js
   │                                │              │                 ├─ lib/domain.js     (chuẩn hoá tên miền)
   │                                │              │                 ├─ lib/netGuard.js   (DNS + chặn IP nội bộ)
   │                                │              │                 └─ lib/tlsProbe.js   (8 phép bắt tay TLS)
   │                                │              ├─ lib/limits.js  (rate limit, semaphore, cache TTL)
   │                                │              └─ repositories/checkHistoryRepo.js ──► data/history.json
   │                                └─ lib/http.js (header bảo mật, file tĩnh public/)
   └──fetch──► pq.cloudflareresearch.com/cdn-cgi/trace   (kiểm tra trình duyệt người xem, không qua server)

scripts/scan-watchlist.js ──► pqcCheckService ──► checkHistoryRepo (nhãn "watchlist")
```

## Cấu trúc thư mục

```
server.js                 Điểm khởi động, tắt êm (ghi lịch sử trước khi thoát)
src/config/index.js       Module cấu hình duy nhất (fail-fast)
src/routes/api.js         Tầng HTTP cho /api/*
src/services/             Nghiệp vụ: pqcCheckService, statsService
src/repositories/         checkHistoryRepo (tầng duy nhất biết định dạng file)
src/lib/                  domain, netGuard, tlsProbe, limits, http
scripts/                  scan-watchlist.js + watchlist.txt
test/unit.test.js         10 test đơn vị
public/                   index.html, css/, js/, assets/, vendor/, manifest.webmanifest
design/source-images/     Ảnh gốc (PNG) + bản sao logo MISA gốc
data/                     Dữ liệu khi chạy (không commit)
memory-bank/              Tài liệu này
```
