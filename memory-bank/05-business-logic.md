# 05 — Luồng nghiệp vụ cốt lõi

Mã nguồn: `src/services/pqcCheckService.js` (tổng hợp), `src/lib/tlsProbe.js` (bắt tay), `src/lib/netGuard.js` (DNS).

## Luồng kiểm tra một tên miền

1. `normalizeDomain(input)`: bỏ scheme, đường dẫn, thông tin đăng nhập, cổng; chuyển chữ thường; chuyển tên miền có dấu sang punycode; từ chối IP.
2. `validatePort`: chỉ cho 443/8443, mặc định 443.
3. `resolvePublicIp`: phân giải DNS (có timeout) bằng `dns.lookup` **và** hỏi thêm A/AAAA trực tiếp (`resolve4`/`resolve6`), gộp lại, **lọc bỏ** mọi IP nội bộ/đặc biệt, trả về `ipv4[]` và `ipv6[]`. Không còn IP công khai nào → lỗi `not_public`.
4. `pickProbeIp` (**ưu tiên IPv6**, yêu cầu của chủ dự án 08/12/2026):
   - Không có IPv6 → đo IPv4, `ipv6_status: "none"`.
   - Chỉ có IPv6 → đo IPv6.
   - Có cả hai → thử mở TCP tới IPv6 đầu tiên (tối đa 1,5 giây). Được → đo IPv6 (`"used"`). Không được → đo IPv4; lỗi kiểu `ENETUNREACH`/`EADDRNOTAVAIL`/`EAFNOSUPPORT` → `"no_route"` (máy đo không có IPv6), lỗi khác (timeout, từ chối…) → `"unreachable"` (IPv6 của máy chủ có vấn đề).
   - Logic thuần, có test đủ 5 nhánh trong `test/unit.test.js`.
5. Chạy **song song 8 phép thử**. Mỗi phép kết nối tới **chính IP đã kiểm tra**, gửi SNI = tên miền.
6. `analyze()` (hàm thuần, không I/O) → `status`, `score`, `grade`, `pqc`, `factors`, `recommendations`.

## 8 phép thử (thứ tự cũng là thứ tự hiển thị)

| name | Nhóm client gửi | Phiên bản | Ý nghĩa |
|---|---|---|---|
| `pq_only` | `X25519MLKEM768` | TLS 1.3 | Máy chủ **có hỗ trợ** nhóm PQ không. Lấy chứng chỉ. |
| `browser_like` | `X25519MLKEM768`, `X25519` | TLS 1.3 | Giống Chrome/Firefox: máy chủ **có ưu tiên chọn** PQ không. |
| `classical_first` | `X25519`, `X25519MLKEM768` | TLS 1.3 | OpenSSL chỉ gửi key share cho nhóm đầu tiên (X25519). Nếu kết quả vẫn là PQ thì máy chủ đã gửi **HelloRetryRequest** để chủ động xin PQ → **"ép" PQ**. |
| `classical_only` | `X25519`, `P-256`, `P-384` | TLS 1.3 | Client chưa hỗ trợ PQ có vào được không (**dự phòng cổ điển**). Lấy chứng chỉ. |
| `tls12` | `X25519`, `P-256`, `P-384` | TLS 1.2 | TLS 1.2 còn mở không. Lấy chứng chỉ. |
| `aes256_gcm` | PQ + X25519 | TLS 1.3, chỉ `TLS_AES_256_GCM_SHA384` | Có bộ mã AES-256 không. |
| `aes128_gcm` | PQ + X25519 | TLS 1.3, chỉ `TLS_AES_128_GCM_SHA256` | Thông tin, không tính điểm. |
| `chacha20` | PQ + X25519 | TLS 1.3, chỉ `TLS_CHACHA20_POLY1305_SHA256` | Có ChaCha20 không. |

Chứng chỉ hiển thị lấy từ phép thử **đầu tiên thành công có chứng chỉ** (`pickCertificate`).

## Kết luận (`status`)

Xét theo thứ tự, gặp điều kiện nào trước thì dừng:

| status | Điều kiện | Ý nghĩa cho người dùng |
|---|---|---|
| `unreachable` | Không phép thử nào thành công | Không kết nối được |
| `quantum_safe` | `pq_only` **và** `browser_like` đều dùng PQ | Đã an toàn hậu lượng tử |
| `partial` | Chỉ `pq_only` dùng PQ | Hỗ trợ nhưng chưa ưu tiên |
| `classical` | Có TLS 1.3 nhưng không PQ | Chỉ cổ điển |
| `legacy` | Không có TLS 1.3 | Chưa có TLS 1.3 (không thể có PQ) |

## Điểm sẵn sàng (tổng 100)

| Yếu tố | Điểm | Đạt khi |
|---|---|---|
| `supported` | 45 | `pq_only` dùng PQ |
| `preferred` | 20 | `browser_like` dùng PQ |
| `enforced` | 10 | `classical_first` dùng PQ (có HRR). Máy chủ OpenSSL cần PQ ở bậc riêng (`X25519MLKEM768/…`), xem bẫy 15 |
| `classical_fallback` | 10 | `classical_only` thành công |
| `aes256` | 5 | `aes256_gcm` thành công |
| `chacha20` | 5 | `chacha20` thành công |
| `certificate_valid` | 5 | Có chứng chỉ và `days_remaining >= 0` |

`unreachable` → 0 điểm.

**Lý do chọn trọng số:** hỗ trợ PQ là điều kiện tiên quyết (45). Ưu tiên PQ quyết định trình duyệt thật có dùng PQ không (20). "Ép" PQ và dự phòng cổ điển là cấu hình tốt nhưng phụ (10 mỗi mục). Bộ mã và chứng chỉ chỉ là điểm cộng nhỏ (5 mỗi mục).

## Hạng

`A+` ≥ 90 · `A` ≥ 80 · `B` ≥ 65 · `C` ≥ 45 · `D` ≥ 25 · `F` < 25 · `–` khi `unreachable`.

## Khuyến nghị (`recommend()`)

Sinh theo điều kiện, mỗi mục có `level` là `critical`, `warn` hoặc `info`. Ví dụ: chưa có TLS 1.3 → bật TLS 1.3; chưa hỗ trợ PQ → nâng OpenSSL ≥ 3.5 / Go ≥ 1.24 / bật PQ trên CDN và rà dòng cấu hình ghi cứng kiểu `ssl_ecdh_curve X25519:prime256v1;`; chứng chỉ còn dưới 30 ngày → gia hạn. Luôn có thêm một mục nhắc kiểm tra riêng chặng từ CDN/WAF về máy chủ gốc.

## Kết quả thực tế đã quan sát (quét watchlist ngày 08/12/2026)

- `misa.vn`, `amis.vn`, `vpbank.com.vn`, `dantri.com.vn`… đạt A+ (quantum_safe).
- Nhiều ngân hàng Việt Nam chỉ có TLS 1.2 → `legacy`. Đây **không phải lỗi công cụ**: đã kiểm tra chéo với techcombank và bidv.

## Thống kê (`statsService.buildStats`)

- `pq_rate` = (quantum_safe + partial) / số đã kết luận (không tính unreachable) × 100, làm tròn 1 chữ số.
- Nhóm theo `suffix`, lấy tối đa 12 nhóm có nhiều bản ghi nhất. `pq_rate` của từng nhóm tính trên **tổng** bản ghi của nhóm (có tính unreachable), khác với `pq_rate` tổng.
- `updated_at` = `checked_at` mới nhất trong lịch sử.
- Bảng xếp hạng chỉ gồm `source === "watchlist"`, sắp xếp điểm giảm dần rồi theo tên miền.
