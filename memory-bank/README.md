# 🧠 Memory Bank — MISA PQC Shield (misa-post-quantumn-check)

Thư mục này chứa **toàn bộ tri thức về dự án**, chia theo chủ đề. Mục tiêu: ai (người hoặc AI) đọc hết các tệp này đều hiểu dự án và làm tiếp được mà không cần hỏi lại.

Viết theo quy chuẩn MISA Backend Standard (mục 20 — Memory-Bank Mandate). Nội dung lấy từ mã nguồn thật trong repo, có tham chiếu file khi cần.

## Cách sử dụng

- **Trước khi sửa code:** đọc `11-coding-rules.md` — đây là quy tắc bắt buộc.
- **Lần đầu tiếp cận:** đọc theo thứ tự `01` → `11`.
- **Tra cứu nhanh:** mở thẳng tệp đúng chủ đề.
- **Sau khi đổi code/kiến trúc:** cập nhật tệp tương ứng **và** thêm 1 dòng vào `10-development-history.md` (kèm lý do).

## Danh sách tệp

| Tệp | Chủ đề | Khi nào đọc |
|---|---|---|
| [01-project-overview.md](01-project-overview.md) | Dự án là gì, cho ai, môi trường | Luôn đọc đầu tiên |
| [02-technology-stack.md](02-technology-stack.md) | Công nghệ, lý do chọn, sơ đồ kiến trúc | Hiểu kiến trúc |
| [03-database-schema.md](03-database-schema.md) | Lưu trữ (file JSON, không có CSDL) | Đụng tới dữ liệu lịch sử |
| [04-api-reference.md](04-api-reference.md) | Endpoint, tham số, phản hồi, mã lỗi | Đụng tới backend/API |
| [05-business-logic.md](05-business-logic.md) | 8 phép thử TLS, kết luận, điểm, hạng | Đụng tới logic kiểm tra |
| [06-frontend-architecture.md](06-frontend-architecture.md) | Giao diện desktop + mobile kiểu native app, chuyển động | Đụng tới giao diện |
| [07-deployment-infrastructure.md](07-deployment-infrastructure.md) | Chạy local, biến môi trường, triển khai | Vận hành |
| [08-security-model.md](08-security-model.md) | Chống SSRF, giới hạn tần suất, CSP, quyết định cố ý | Mọi thay đổi chạm mạng/đầu vào |
| [09-technical-traps.md](09-technical-traps.md) | Bẫy kỹ thuật đã gặp | **Trước khi debug** |
| [10-development-history.md](10-development-history.md) | Lịch sử thay đổi + lý do | Hiểu bối cảnh |
| [11-coding-rules.md](11-coding-rules.md) | Quy tắc riêng của dự án | **Trước khi code** |
