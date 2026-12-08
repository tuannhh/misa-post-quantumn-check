# 06 — Kiến trúc giao diện

Một trang duy nhất `public/index.html`, ES modules thuần, không có bước build. Làm **desktop trước, mobile sau** (yêu cầu của chủ dự án). Mobile (≤ 767px) dùng chung HTML nhưng hiển thị như **app native**: thanh app phía trên, thanh tab phía dưới, kết quả hiện trong bottom sheet.

## Phong cách

- Chủ đề bảo mật tối: nền `--bg #05070d`, nhấn `--cyan #22d3ee`, `--green #34f5b0`, cảnh báo `--amber #fbbf24`, nguy hiểm `--red #ff3355`.
- Font: **Inter** (chữ, biến `--font` trong `app.css`), JetBrains Mono (số liệu, mã).
- Nền lưới mạng tinh thể (canvas `#latticeBg`, `fx.startLattice`) + lớp nhiễu.
- Ảnh: `public/assets/img/*.webp` (hero, minh hoạ "harvest now decrypt later", ảnh hero dọc cho mobile).
- **Logo MISA**: `public/assets/brand/logo-misa.png`, là bản sao **y nguyên byte** của `D:\Logo\Logo MISA.png` (1681×821, nền thẻ trắng). Chỉ chỉnh kích thước hiển thị bằng CSS (nav 50px, appbar 38px, footer 78px). Xem `11-coding-rules.md`.

## Các phần của trang (theo thứ tự)

| id | Nội dung |
|---|---|
| `#splash` | Màn chờ lúc tải |
| `#nav` / `#appbar` | Thanh điều hướng desktop / thanh app mobile. `#browserPill`/`#appbarBrowser` hiện kết quả kiểm tra trình duyệt |
| `#hero` | Banner giới thiệu: tiêu đề "Dữ liệu bị ghi lại / hôm nay, / giải mã ngày mai?" (dòng cuối chạy ScrambleText), console mô phỏng, sơ đồ lai mini, số ngày tới 2030, dải chạy `#tickerRow` (watchlist) |
| `#threat` | Mối đe doạ "harvest now, decrypt later": ảnh và 3 bước |
| `#check` | Ô nhập tên miền, chọn cổng, radar đang quét `#scanning`, kết quả `#result` |
| `#result` | Đồng hồ điểm/hạng, sơ đồ lai `#hybrid`, các kiểm tra `#checks`, 8 phép thử `#probes`, **địa chỉ máy chủ `#addr`** (IPv6 "Ưu tiên" trên, IPv4 dưới, nhãn "Đang đo" cho IP đã dùng, ghi chú `#addrNote` theo `ipv6_status`), chứng chỉ `#cert`, khuyến nghị `#recs`, nút hành động |
| `#stats` | Radar .vn: donut `#donutSegs`, bảng xếp hạng `#board` có bộ lọc, thanh theo đuôi tên miền `#suffixBars` |
| `#knowledge` | 8 chủ đề dạng tab (phím mũi tên chuyển tab, nút sao chép cấu hình) |
| `#glossary` | Thuật ngữ |
| `#tabbar` | Thanh tab mobile: Tổng quan · Quét (nút nổi giữa) · Radar · Kiến thức |

## Module JS (`public/js/`)

| File | Vai trò |
|---|---|
| `dom.js` | `$`, `$$`, `h()` (tạo phần tử, **chỉ dùng textContent**, không innerHTML với dữ liệu), `icon()`, `toast()`, `reduceMotion()`, `isMobile()`, `gradeClass()`, `fmtDateTime()` |
| `api.js` | `checkDomain()`, `getStats()`, `checkBrowser()`: gọi `https://pq.cloudflareresearch.com/cdn-cgi/trace`, đọc dòng `kex=`; PQ nếu có `MLKEM` hoặc `Kyber` |
| `fx.js` | `startLattice`, `runConsole` (2 kịch bản mô phỏng), `daysTo2030`, `buildTicker`, `countUp` |
| `render.js` | `renderResult` (verdict, hybrid, checks, probes, cert, recs), `renderStats` (donut, board, bars) |
| `mobile.js` | `showTab` (nhớ vị trí cuộn từng tab), bottom sheet `openSheet`/`closeSheet`, kéo xuống > 110px để đóng, rung nhẹ (`navigator.vibrate`), đổi chế độ khi qua breakpoint |
| `app.js` | Khởi động: intro timeline, hiệu ứng cuộn, scanner (đọc `?domain=&port=` để chạy ngay), hành động (copy link/JSON, tải JSON, in, kiểm tra lại), stats, knowledge, kiểm tra trình duyệt |

## Chuyển động (GSAP)

- Intro: các dòng `.hero__title .line__in` trượt lên, dòng cuối ScrambleText.
- Phần tử xuất hiện khi cuộn: helper `appear()` dùng **`gsap.fromTo` + ScrollTrigger `once: true`**. Không dùng `gsap.from` (xem bẫy ở `09`).
- Parallax (scrub) chỉ bật trên desktop.
- Tôn trọng `prefers-reduced-motion`: bỏ qua hiệu ứng.

## Mobile (`public/css/mobile.css`, ≤ 767px)

- `.view[data-view]` gán mỗi khối vào một tab; chỉ `.view.is-current` được hiện.
- Liên kết nội trang (`#check`, `#threat`…) được chuyển thành đổi tab (`HASH_TO_TAB` trong `mobile.js`).
- Kết quả là bottom sheet cố định: `translateY(105%)` → `.is-open`; có nút `#resultReopen` để mở lại; có backdrop; phím Esc đóng.
- Hỗ trợ safe-area (`env(safe-area-inset-*)`), manifest PWA `public/manifest.webmanifest`.
- Ở ≥ 768px, các phần tử riêng của sheet bị ẩn.
- Mọi lưới trong `mobile.css` dùng `minmax(0, 1fr)` (không dùng `1fr` trần), xem bẫy 7 ở `09`.
- Tab Kiến thức: bảng hiện thành **thẻ xếp dọc** (mỗi hàng một thẻ, ô đầu là tiêu đề, các ô sau có nhãn cột lấy từ `data-label` do `initKnowledge()` trong `app.js` gắn từ `<thead>`). Khối cấu hình `pre` tự xuống dòng; nút Sao chép vẫn chép bản gốc.
- Đã kiểm tra không tràn ngang ở 320, 360, 375, 390px cho cả 4 tab và bottom sheet.

## Cache file tĩnh

`.html .js .css .webmanifest` → `Cache-Control: no-cache` (luôn hỏi lại server, dùng Last-Modified). File khác (ảnh, font, vendor) → `max-age=86400`.
