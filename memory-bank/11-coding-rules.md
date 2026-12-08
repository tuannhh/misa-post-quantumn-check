# 11 — Quy tắc bắt buộc khi code

Áp dụng **cùng với** bộ quy chuẩn chung MISA Backend Standard (6 nguyên tắc nền tảng: Bảo mật > Chịu lỗi > Hiệu năng > Tiện lợi; sửa đúng gốc rễ, phạm vi nhỏ nhất; không tự bịa; luôn backtest; bảo mật mặc định; module hoá). Dưới đây là quy tắc **riêng** của dự án.

## Thương hiệu

1. **Logo MISA phải dùng y nguyên file `D:\Logo\Logo MISA.png`** (bản sao: `public/assets/brand/logo-misa.png`, `design/source-images/Logo-MISA-original.png`). **Không tách nền, không đổi màu, không cắt, không vẽ lại.** Chỉ được đổi kích thước hiển thị bằng CSS (giữ tỉ lệ `width: auto`). Khi thay logo, kiểm tra bằng `cmp` rằng file trùng byte với file gốc.

2a. Font chữ chính là **Inter** (yêu cầu chủ dự án). JetBrains Mono chỉ cho số liệu/mã.

## Backend

2. Không thêm dependency npm nếu chưa hỏi chủ dự án. Ưu tiên module có sẵn của Node.
3. Mọi cấu hình đọc qua `src/config/index.js`. Không đọc `process.env` ở nơi khác.
4. Phân tầng: `routes` (HTTP) → `services` (nghiệp vụ) → `repositories` (lưu trữ) / `lib` (tiện ích). Route không chứa logic nghiệp vụ; chỉ repository biết định dạng file.
5. Phản hồi API luôn là `{ data }` hoặc `{ error: { code, message } }`; message tiếng Việt, không lộ stack trace.
6. **Mọi kết nối ra ngoài** phải đi qua `resolvePublicIp()` rồi kết nối bằng IP đã kiểm tra. Không thêm cổng đích mới nếu chưa đánh giá rủi ro quét cổng.
7. Giữ `analyze()`, `buildStats()` là hàm thuần để test được. Đổi luật điểm/kết luận thì cập nhật test **và** `05-business-logic.md`.
8. Không lưu thêm dữ liệu cá nhân vào lịch sử. Không bao giờ hiện tên miền `source: "user"` trong API công khai. Repo đang public: không commit `data/`; snapshot Netlify chỉ tạo bằng `npm run snapshot` (đã lọc watchlist).
8a. Logic nghiệp vụ chỉ viết trong `src/`. `netlify/functions/api.mjs` và `src/routes/api.js` chỉ là tầng HTTP; đổi hành vi API thì sửa **cả hai** cho khớp và cập nhật bảng khác biệt trong `04-api-reference.md`.
8b. Giữ quy tắc ưu tiên IPv6 khi chọn IP đo (`pickProbeIp`); muốn đổi thì hỏi chủ dự án.

## Frontend

9. Dữ liệu động chỉ đưa vào DOM bằng `h()` / `textContent`. Không dùng `innerHTML` với dữ liệu từ API hay URL.
10. Không thêm script/style từ CDN ngoài; nếu cần, tự phục vụ trong `public/vendor/` và giữ CSP.
11. Hiệu ứng xuất hiện dùng `gsap.fromTo` + `once: true` (xem bẫy 5 ở `09`). Tôn trọng `prefers-reduced-motion`.
12. Lưới CSS chứa nội dung có thể rộng (bảng, chip cuộn ngang): dùng `minmax(0, 1fr)` + `min-width: 0`.
12a. Tiêu đề cần ngắt dòng cố định: bọc mỗi dòng trong `.h2__line` (lớp `.h2--lines`), đặt cỡ chữ theo bề rộng và đo dòng dài nhất ở 320px.
13. Làm desktop trước, sau đó mobile. Mobile phải giữ trải nghiệm app native (tabbar, bottom sheet). Mỗi lần sửa giao diện phải kiểm tra ở 1440px và 375px, và kiểm tra không tràn ngang ở **cả 4 tab** mobile.

## Quy trình

14. Chạy `npm test` trước khi commit.
15. Sau mỗi thay đổi: rà `memory-bank/`, cập nhật tệp liên quan và thêm dòng vào `10-development-history.md`.
16. Thư mục dự án nằm trên ổ D và được Google Drive đồng bộ: không xoá hàng loạt nếu chưa được yêu cầu rõ.
