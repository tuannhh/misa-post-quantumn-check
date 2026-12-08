# 10 — Lịch sử phát triển

Ghi theo thời gian: **làm gì** và **vì sao**.

## 2026-12-08 — Phiên bản 1.0.0

- **Phân tích trang tham khảo** `pgcheck.vnetwork.vn/vi/`: công cụ kiểm tra PQ bằng bắt tay TLS. Quyết định làm lại hoàn toàn, theo hướng giao diện đậm chất bảo mật, desktop trước rồi mobile kiểu app native.
- **Backend Node thuần, không dependency:** dùng OpenSSL 3.5 có sẵn trong Node để bắt tay thật với `X25519MLKEM768`. Lý do: kết quả là hành vi thật của máy chủ, không dựa vào dịch vụ bên thứ ba.
- **8 phép thử + điểm 100 + hạng A+…F:** nhiều hơn một phép "có/không" để người quản trị biết cụ thể cần chỉnh gì (ưu tiên, HRR, dự phòng cổ điển, bộ mã, chứng chỉ).
- **Chống SSRF, rate limit, semaphore, cache:** công cụ công khai mở kết nối ra ngoài theo yêu cầu người dùng, nên đây là điều kiện bắt buộc.
- **Radar .vn chỉ lộ watchlist:** cho thấy bức tranh chung mà không lộ tên miền người dùng tự kiểm tra. Watchlist 49 tên miền công khai (MISA, ngân hàng, báo, TMĐT, viễn thông, hàng không, chính phủ, giáo dục).
- **Ảnh bằng Codex imagegen** (hero, harvest-now-decrypt-later, ảnh dọc cho mobile), nén sang WebP.
- **GSAP:** intro, ScrambleText, xuất hiện khi cuộn, parallax desktop. Tự phục vụ để giữ CSP chặt.
- **Mobile native-app:** appbar, tabbar có nút Quét nổi, chuyển tab có nhớ vị trí cuộn, bottom sheet kéo để đóng, rung nhẹ, safe-area.
- **Logo MISA dùng y nguyên file `D:\Logo\Logo MISA.png`:** theo yêu cầu của chủ dự án, không tách nền, không đổi màu. Các bản logo đã chỉnh trước đó bị xoá.
- **Sửa lỗi** (chi tiết ở `09`): BlockList IPv4-mapped, mã lỗi TLS có `/`, `gsap.from` làm phần tử ẩn, cache file tĩnh, tràn ngang ở bottom sheet và tab Kiến thức trên mobile, legend fieldset.
- **Memory-bank** theo MISA Backend Standard; đưa mã nguồn lên GitHub `tuannhh/misa-post-quantumn-check` (ban đầu private).

## 2026-12-08 — Phiên bản 1.1.0 (theo yêu cầu chủ dự án)

- **Sửa tràn ngang mobile triệt để:** bảng tab Kiến thức thành thẻ xếp dọc, khối cấu hình tự xuống dòng; đổi mọi lưới trong `mobile.css` sang `minmax(0, 1fr)` vì lỗi lặp lại ở form quét và bottom sheet khi màn hình 320px. Lý do: chủ dự án vẫn thấy tràn ở tab Kiến thức.
- **Font Inter** thay Be Vietnam Pro: yêu cầu của chủ dự án.
- **Hiện cả IPv4 và IPv6, ưu tiên đo qua IPv6:** yêu cầu của chủ dự án. Thêm `pickProbeIp`/`tcpReachable`, truy vấn AAAA trực tiếp, khối "Địa chỉ máy chủ" trong kết quả, trường `ip_family`, `ipv6_status`, `ipv6_error`, `ipv4`, `ipv6` trong API.
- **Triển khai Netlify** tại `misa-pqc.netlify.app`: function v2 dùng lại `src/`, Radar dùng snapshot watchlist vì function không có ổ đĩa bền. Runtime Node 24 / OpenSSL 3.5.9 đã đủ cho X25519MLKEM768.
- **Sửa phân loại lỗi DNS** trên Lambda (bẫy 12).
- **Repo GitHub chuyển sang public:** yêu cầu của chủ dự án.

## 2026-12-08 — Phiên bản 1.1.1 (theo yêu cầu chủ dự án)

- **Tiêu đề "Cuộc tấn công đã bắt đầu, chỉ là chưa mở khoá" cố định 2 dòng**, cụm chữ màu nằm trọn một dòng (`.h2--lines`, cỡ chữ co theo bề rộng; đã đo không tràn từ 320px đến 1920px).
- **Sửa mẫu nginx trong tab Kiến thức và khuyến nghị `enforced`:** dùng dấu `/` tách bậc để máy chủ chủ động đòi PQ. Lý do: mẫu cũ dùng `:` chỉ đạt "hỗ trợ", tự trượt phép thử "ép PQ" của chính công cụ (bẫy 15).
