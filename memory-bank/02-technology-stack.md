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
| Font | **Inter** (chữ), JetBrains Mono (số liệu, mã), từ Google Fonts | Inter theo yêu cầu chủ dự án (08/12/2026, thay Be Vietnam Pro); có đủ dấu tiếng Việt. |
| Hosting | **Netlify**: `public/` là trang tĩnh, `/api/*` là Netlify Function v2 (`netlify/functions/api.mjs`, bundler esbuild) | Runtime function là Node 24.22.3 / OpenSSL 3.5.9 (đã đo bằng `/api/health`), đủ cho X25519MLKEM768. |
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
scripts/build-stats-snapshot.js ──► netlify/data/stats-snapshot.json (chỉ watchlist)

Bản Netlify:
Trình duyệt ──► misa-pqc.netlify.app/api/* ──► netlify/functions/api.mjs ──► pqcCheckService (dùng chung src/)
                                                   └─ /api/stats trả netlify/data/stats-snapshot.json
```

## Cấu trúc thư mục

```
server.js                 Điểm khởi động, tắt êm (ghi lịch sử trước khi thoát)
src/config/index.js       Module cấu hình duy nhất (fail-fast)
src/routes/api.js         Tầng HTTP cho /api/*
src/services/             Nghiệp vụ: pqcCheckService, statsService
src/repositories/         checkHistoryRepo (tầng duy nhất biết định dạng file)
src/lib/                  domain, netGuard, tlsProbe, limits, http
scripts/                  scan-watchlist.js + watchlist.txt, build-stats-snapshot.js
netlify/functions/api.mjs Tầng HTTP cho bản Netlify (thay routes/api.js)
netlify/data/             stats-snapshot.json (Radar cho bản Netlify, được commit)
netlify.toml              Cấu hình Netlify: thư mục publish/functions, header bảo mật
test/unit.test.js         10 test đơn vị
public/                   index.html, css/, js/, assets/, vendor/, manifest.webmanifest
design/source-images/     Ảnh gốc (PNG) + bản sao logo MISA gốc
data/                     Dữ liệu khi chạy (không commit)
memory-bank/              Tài liệu này
```
