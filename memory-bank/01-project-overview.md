# 01 — Tổng quan dự án

## Dự án là gì

**MISA PQC Shield** là website kiểm tra một tên miền đã dùng **trao đổi khoá hậu lượng tử** (post-quantum key exchange) hay chưa — cụ thể là nhóm lai `X25519MLKEM768` (mã nhóm `0x11EC`: X25519 cổ điển + ML-KEM-768 theo NIST FIPS 203) trong TLS 1.3.

Server thực hiện **bắt tay TLS thật** tới tên miền (8 phép thử, xem `05-business-logic.md`), rồi trả về kết luận, điểm sẵn sàng 0–100, hạng A+…F, chi tiết từng phép thử, thông tin chứng chỉ và khuyến nghị tiếng Việt.

Ý tưởng tham khảo từ `pgcheck.vnetwork.vn/vi/` (cùng loại công cụ). Giao diện, nội dung kiến thức và mã nguồn đều làm mới, không sao chép.

## Vì sao cần

Mối đe doạ "**thu thập bây giờ, giải mã sau**" (harvest now, decrypt later): kẻ tấn công ghi lại lưu lượng TLS hôm nay, chờ máy tính lượng tử đủ mạnh để phá RSA/ECC. Chỉ có trao đổi khoá hậu lượng tử từ bây giờ mới bảo vệ được dữ liệu cần giữ bí mật lâu dài.

## Đối tượng sử dụng

- Quản trị hệ thống, đội bảo mật, kỹ sư hạ tầng muốn kiểm tra máy chủ/CDN của mình.
- Người quan tâm tới mức sẵn sàng hậu lượng tử của các website Việt Nam (mục **Radar .vn**).

Không có đăng nhập, không có vai trò người dùng.

## Chức năng chính

1. **Banner giới thiệu** (hero) đặt trước, sau đó mới tới ô kiểm tra tên miền (yêu cầu của chủ dự án).
2. **Kiểm tra tên miền** ở cổng 443 hoặc 8443; có link chia sẻ dạng `/?domain=misa.vn&port=443`.
3. **Kiểm tra trình duyệt của người xem**: gọi endpoint công khai của Cloudflare Research, xem `06`.
4. **Radar .vn**: thống kê tổng hợp và bảng xếp hạng **chỉ gồm danh sách watchlist công khai** (`scripts/watchlist.txt`, 49 tên miền).
5. **Kiến thức** (8 chủ đề) và **Thuật ngữ**.
6. Xuất kết quả: sao chép link, sao chép/tải JSON, in.

## Môi trường

| Môi trường | Trạng thái |
|---|---|
| Phát triển (local) | `http://127.0.0.1:5180`, chạy bằng `npm start` (server Node đầy đủ, có lưu lịch sử) |
| Sản xuất | **https://misa-pqc.netlify.app**: Netlify, site `misa-pqc` (team `tuanbui88vn`). Trang tĩnh + Netlify Function. Khác biệt với bản local: xem `07-deployment-infrastructure.md` |

## Thông tin repo

- Thư mục: `D:\MISA-project\misa-post-quantumn-check` (được Google Drive đồng bộ).
- GitHub: `tuannhh/misa-post-quantumn-check` (**public**).
