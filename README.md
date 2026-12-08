# MISA PQC Shield

Kiểm tra một website đã dùng **trao đổi khoá hậu lượng tử** `X25519MLKEM768` (ML-KEM, NIST FIPS 203) trong TLS 1.3 chưa, bằng **8 phép bắt tay TLS thật**. Kết quả gồm kết luận, điểm sẵn sàng 0–100, hạng A+…F, chi tiết từng phép thử, chứng chỉ và khuyến nghị tiếng Việt.

Giao diện tối mang chủ đề bảo mật, hiệu ứng GSAP. Trên mobile, trang hiển thị như một app native: thanh tab, bottom sheet kết quả. Kết quả liệt kê cả IPv6 và IPv4 của máy chủ, ưu tiên đo qua IPv6.

**Bản chạy thật:** https://misa-pqc.netlify.app (Netlify; function không có IPv6 ra ngoài nên đo qua IPv4 và ghi rõ lý do).

## Yêu cầu

- Node.js ≥ 24 có **OpenSSL ≥ 3.5** (`node -p process.versions.openssl`)
- Không có dependency npm

## Chạy

```powershell
npm start        # http://127.0.0.1:5180
npm test         # test đơn vị
npm run scan     # quét danh sách watchlist cho mục Radar .vn
npm run snapshot # tạo snapshot Radar (chỉ watchlist) cho bản Netlify
npm run deploy   # deploy production lên Netlify (site misa-pqc)
```

Biến môi trường, kiến trúc, nghiệp vụ và bảo mật: xem [`memory-bank/`](memory-bank/README.md).

## API

- `GET /api/check?domain=misa.vn&port=443[&refresh=1]`
- `GET /api/stats`
- `GET /api/health`

## Ghi chú

- Logo MISA dùng y nguyên file gốc; không chỉnh sửa.
- Ý tưởng tham khảo từ công cụ kiểm tra PQC của VNETWORK; giao diện, nội dung và mã nguồn là làm mới.
