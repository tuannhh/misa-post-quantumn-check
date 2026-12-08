# 04 — Tham chiếu API

Mã nguồn: `src/routes/api.js`. Không có xác thực: mọi endpoint đều công khai và chỉ đọc.

**Hình dạng phản hồi thống nhất**
- Thành công: `{ "data": ... }`
- Lỗi: `{ "error": { "code": "...", "message": "..." } }` (message bằng tiếng Việt, hiển thị thẳng cho người dùng)

Phương thức khác `GET`/`HEAD` trên `/api/*` → `405 method_not_allowed`. Đường dẫn không tồn tại → `404 not_found`. Lỗi không lường trước → `500 internal` (chi tiết chỉ ghi vào log server).

---

## `GET /api/check`

Kiểm tra một tên miền.

| Tham số | Bắt buộc | Ý nghĩa |
|---|---|---|
| `domain` | có | Tên miền hoặc URL (`https://misa.vn/abc` vẫn được nhận, xem `normalizeDomain` trong `src/lib/domain.js`). Không nhận địa chỉ IP. Tên miền tiếng Việt có dấu được chuyển sang punycode. |
| `port` | không | `443` (mặc định) hoặc `8443`. Danh sách cổng lấy từ `config.allowedTargetPorts`. |
| `refresh` | không | `1` = bỏ qua cache, kiểm tra lại. |

**Thứ tự xử lý**
1. Không có `refresh=1` và cache còn hạn (`RESULT_CACHE_SECONDS`, mặc định 600 giây): trả ngay kết quả cũ với `cached: true`. **Lượt này không tính vào giới hạn tần suất.**
2. Giới hạn tần suất theo IP (`RATE_LIMIT_PER_MINUTE`, mặc định 12). Vượt → `429 rate_limited`, kèm header `Retry-After`.
3. Gộp request trùng (cùng `domain|port` đang chạy) thành một lần kiểm tra.
4. Semaphore toàn server (`MAX_CONCURRENT_CHECKS`, mặc định 4; hàng chờ tối đa 50). Hàng chờ đầy → `503 busy`.
5. Lưu bản tóm tắt vào lịch sử với `source: "user"` rồi trả kết quả với `cached: false`.

**Phản hồi 200 (rút gọn)**

```jsonc
{
  "data": {
    "domain": "misa.vn", "port": 443, "suffix": "vn",
    "ip": "x.x.x.x",                               // IP thực sự dùng để đo
    "ip_family": 4,                                // 6 hoặc 4
    "ipv6_status": "no_route",                     // used | none | no_route | unreachable (xem 05)
    "ipv6_error": "EADDRNOTAVAIL",                 // mã lỗi khi thử IPv6, null nếu không có lỗi
    "ipv6": ["2606:..."], "ipv4": ["104.x.x.x"],   // chỉ IP công khai, tối đa 8 mỗi loại
    "all_ips": ["..."],                            // gộp, tối đa 16 (giữ cho tương thích)
    "checked_at": "ISO-8601",
    "status": "quantum_safe",                      // xem 05
    "score": 100, "grade": "A+",
    "pqc": { "supported": true, "preferred": true, "enforced": true, "classical_fallback": true },
    "tls13_supported": true, "tls12_supported": false,
    "factors": { "supported": true, "preferred": true, "enforced": true, "classical_fallback": true,
                 "aes256": true, "chacha20": true, "certificate_valid": true },
    "recommendations": [{ "level": "critical|warn|info", "text": "..." }],
    "probes": [{
      "name": "pq_only", "offered_groups": ["X25519MLKEM768"], "ok": true,
      "tls_version": "TLSv1.3", "kx_group": "X25519MLKEM768",
      "cipher_suite": "TLS_AES_256_GCM_SHA384", "alpn": "h2",
      "handshake_ms": 123, "error": null
    }],
    "certificate": {                                 // null nếu không lấy được
      "subject": "...", "issuer": "...", "not_before": "...", "not_after": "...",
      "days_remaining": 60, "san": ["..."], "public_key_algorithm": "EC", "public_key_bits": 256,
      "public_key_curve": "prime256v1", "signature_algorithm": "ecdsa-with-SHA256",
      "pq_signature": false, "chain_length": 3
    },
    "cached": false
  }
}
```

**Mã lỗi**

| HTTP | code | Khi nào |
|---|---|---|
| 400 | `invalid_domain` | Rỗng, quá dài, sai định dạng nhãn |
| 400 | `ip_not_allowed` | Nhập địa chỉ IP thay cho tên miền |
| 400 | `port_not_allowed` | Cổng khác 443/8443 |
| 422 | `dns_failed` / `dns_timeout` | Tên miền không tồn tại / phân giải quá thời gian |
| 503 | `dns_unavailable` | Lỗi DNS tạm thời khác |
| 422 | `not_public` | Tên miền chỉ trỏ về IP nội bộ/đặc biệt (chống SSRF) |
| 429 | `rate_limited` | Vượt giới hạn tần suất |
| 503 | `busy` | Hàng chờ kiểm tra đầy |

Khi không bắt tay được với bất kỳ phép thử nào, API **vẫn trả 200** với `status: "unreachable"` và `grade: "–"`.

---

## `GET /api/stats`

Thống kê công khai cho mục Radar. Header `Cache-Control: public, max-age=60`. Mã nguồn: `src/services/statsService.js`.

```jsonc
{
  "data": {
    "total": 48, "concluded": 48,                 // concluded = không tính unreachable
    "pq_supported": 11, "pq_rate": 22.9,          // % trên số đã kết luận; PQ = quantum_safe + partial
    "by_status": { "quantum_safe": 11, "partial": 0, "classical": 24, "legacy": 13, "unreachable": 0 },
    "suffixes": [{ "name": "com.vn", "total": 10, "pq": 2, "pq_rate": 20 }],   // tối đa 12
    "watchlist": [{ "domain": "misa.vn", "status": "...", "score": 100, "grade": "A+",
                    "kx_group": "...", "checked_at": "..." }],
    "updated_at": "ISO-8601"
  }
}
```

`watchlist` **chỉ gồm** bản ghi có `source === "watchlist"`. Tên miền người dùng tự kiểm tra chỉ được đếm vào số tổng, không bao giờ lộ tên.

---

## `GET /api/health`

`{ "data": { "status": "ok", "openssl": "3.5.9" } }`

Bản Netlify trả thêm `node` và `status: "degraded"` nếu runtime có OpenSSL < 3.5.

---

## Khác biệt của bản Netlify (`netlify/functions/api.mjs`)

| Điểm | Server Node | Netlify |
|---|---|---|
| `/api/stats` | Tính từ `data/history.json`, `max-age=60` | Trả `netlify/data/stats-snapshot.json` (chỉ watchlist), `max-age=300` |
| Lưu lịch sử | Có (`source: "user"`) | **Không** lưu gì |
| Rate limit / cache | Trong bộ nhớ tiến trình | Trong bộ nhớ **từng instance** (yếu hơn) |
| Semaphore / gộp request trùng | Có | Không (mỗi instance xử lý 1 request) |
| Timeout | DNS 4 s, mỗi phép thử 7 s | DNS 3 s, mỗi phép thử 5 s (vừa giới hạn thời gian function) |
| OpenSSL < 3.5 | Server không khởi động | `/api/check` trả `503 runtime_unsupported` |
| IPv6 | Đo qua IPv6 nếu máy có IPv6 | Lambda không có IPv6 ra ngoài → luôn `ipv6_status: "no_route"`, đo qua IPv4 |
