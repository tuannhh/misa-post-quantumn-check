# 08 — Mô hình bảo mật

Không có đăng nhập hay phân quyền: mọi endpoint đều công khai và chỉ đọc. Rủi ro chính là **công cụ bị lợi dụng** để quét mạng nội bộ (SSRF), quét cổng hoặc làm quá tải server/mục tiêu.

## 1. Chống SSRF (`src/lib/netGuard.js`)

- Chỉ nhận **tên miền**, không nhận IP (`ip_not_allowed`).
- Phân giải DNS rồi lọc bằng hai `net.BlockList` riêng cho IPv4 và IPv6: loopback, private (10/8, 172.16/12, 192.168/16), CGNAT 100.64/10, link-local, multicast, dải tài liệu/benchmark, `fc00::/7`, `fe80::/10`, NAT64 `64:ff9b::/96`… Địa chỉ IPv4-mapped (`::ffff:a.b.c.d`) được tách ra và kiểm tra bằng danh sách IPv4; dạng mapped viết hex bị từ chối luôn.
- Danh sách IP gộp từ `dns.lookup` và truy vấn A/AAAA trực tiếp; **mọi** địa chỉ đều qua cùng bộ lọc trước khi được dùng hoặc trả về. Lần thử TCP tới IPv6 (`tcpReachable`) cũng chỉ nhắm vào IP đã lọc, đúng cổng 443/8443.
- **Chống DNS rebinding:** kết nối TLS dùng `host: <IP đã kiểm tra>` và `servername: <tên miền>` (SNI). Không phân giải lại lần hai.
- **Chỉ cổng 443 và 8443** (`config.allowedTargetPorts`, cố định trong code) để không biến thành công cụ quét cổng.

## 2. Chống lạm dụng tài nguyên (`src/lib/limits.js`)

- Rate limit cửa sổ cố định theo IP: 12 lần/phút (cấu hình được). Trả `429` kèm `Retry-After`.
- Semaphore: tối đa 4 lần kiểm tra đồng thời, hàng chờ 50; đầy → `503 busy`.
- Cache 10 phút + gộp request trùng: kiểm tra cùng tên miền liên tục không tạo thêm kết nối tới mục tiêu.
- Timeout DNS 4 giây, timeout mỗi phép bắt tay 7 giây; `server.requestTimeout = 60s`, `headersTimeout = 15s`.
- `TRUST_PROXY` mặc định tắt. Nếu bật khi không có proxy, người dùng có thể giả `X-Forwarded-For` để vượt rate limit.

## 3. Header bảo mật (`src/lib/http.js`)

CSP: `default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self' https://pq.cloudflareresearch.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`.

Kèm thêm `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (tắt camera/mic/vị trí), `Cross-Origin-Opener-Policy: same-origin`.

File tĩnh: chặn path traversal (`path.resolve` + kiểm tra tiền tố `publicDir`).

## 4. Chống XSS phía giao diện

Mọi dữ liệu từ API (tên miền, subject chứng chỉ, SAN…) được đưa vào DOM qua `h()` trong `public/js/dom.js`, **chỉ dùng `textContent`**. Không dùng `innerHTML` với dữ liệu động.

## 5. Quyền riêng tư

- Lịch sử chỉ lưu bản tóm tắt (không lưu IP, không lưu IP người dùng).
- `/api/stats` **không bao giờ lộ** tên miền người dùng tự kiểm tra. Bảng xếp hạng chỉ gồm watchlist công khai.
- `data/` không được commit lên git (repo đang **public**).
- Bản Netlify không lưu tên miền người dùng kiểm tra. File `netlify/data/stats-snapshot.json` (được commit, công khai) chỉ được tạo từ bản ghi watchlist (`scripts/build-stats-snapshot.js`).

## 6. Quyết định cố ý (trông như lỗ hổng nhưng là thiết kế)

| Điểm | Vì sao cố ý |
|---|---|
| `rejectUnauthorized: false` trong `tlsProbe.js` | Công cụ **chỉ ghi nhận thuật toán** (nhóm trao đổi khoá, bộ mã, chứng chỉ), không gửi dữ liệu nhạy cảm nào qua kết nối. Cần bắt tay được cả với máy chủ có chứng chỉ lỗi để vẫn báo kết quả PQ. Tính hợp lệ của chứng chỉ được báo riêng (`days_remaining`, `certificate_valid`). Không tái sử dụng kết nối này cho việc khác. |
| Cache trả kết quả không tính rate limit | Kết quả cache không tạo kết nối mới, nên không cần giới hạn. |
| `/api/stats` có `max-age=60` công khai | Dữ liệu tổng hợp, không nhạy cảm. |
| Trình duyệt gọi thẳng `pq.cloudflareresearch.com` | Chỉ có cách này mới đo được trình duyệt của chính người xem; đã khai báo trong CSP `connect-src`. |
