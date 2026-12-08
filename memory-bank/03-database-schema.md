# 03 — Lưu trữ dữ liệu

Dự án **không dùng cơ sở dữ liệu**. Chỉ có một file JSON, và chỉ `src/repositories/checkHistoryRepo.js` được đọc/ghi file này.

## `data/history.json`

```jsonc
{
  "version": 1,
  "records": [
    {
      "domain": "misa.vn",          // tên miền đã chuẩn hoá (chữ thường, punycode)
      "port": 443,
      "suffix": "vn",               // từ domainSuffix(): "com.vn", "gov.vn", "vn", "com"...
      "status": "quantum_safe",     // quantum_safe | partial | classical | legacy | unreachable
      "score": 100,
      "grade": "A+",
      "kx_group": "X25519MLKEM768", // nhóm trao đổi khoá của phép thử browser_like; null nếu lỗi
      "checked_at": "2026-12-08T03:58:14.000Z",
      "source": "watchlist"         // "watchlist" | "user"
    }
  ]
}
```

## Quy tắc

- **Khoá** = `domain:port`. Mỗi khoá chỉ giữ **kết quả gần nhất**.
- **Không lưu** IP, chứng chỉ hay chi tiết phép thử, chỉ lưu bản tóm tắt.
- `source`: tên miền đã là `watchlist` thì giữ nguyên `watchlist`, kể cả khi người dùng kiểm tra lại.
- Tối đa `MAX_RECORDS = 50000`. Vượt mức thì xoá bản ghi cũ nhất (theo thứ tự chèn vào Map).
- Ghi **atomic**: ghi `history.json.<pid>.tmp` rồi `rename`. Gom các lần ghi (debounce) trong 1,5 giây. Khi tắt server (SIGINT/SIGTERM) thì ghi ngay (`flushNow`).
- File hỏng (JSON lỗi): in cảnh báo và bỏ qua; server vẫn chạy với lịch sử rỗng.

## Dữ liệu ban đầu

Thư mục `data/` không được commit (có tên miền người dùng tự kiểm tra). Chạy `npm run scan` để quét watchlist và tạo dữ liệu cho mục Radar.
