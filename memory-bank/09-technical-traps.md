# 09 — Bẫy kỹ thuật đã gặp

Mỗi mục gồm: **Triệu chứng** → **Nguyên nhân gốc rễ** → **Cách xử lý** → **Bài học**.

---

## 1. `net.BlockList` coi mọi IPv4 là IP nội bộ

**Triệu chứng:** Mọi tên miền (kể cả `google.com`) đều bị từ chối `not_public`.

**Nguyên nhân gốc rễ:** Ban đầu dùng **một** BlockList chung cho IPv4 và IPv6, có dải `::ffff:0:0/96` (IPv4-mapped). Node so khớp một địa chỉ IPv4 với cả dải IPv6-mapped này, nên mọi IPv4 đều "khớp".

**Cách xử lý:** Tách hai danh sách `blockV4`/`blockV6` (`src/lib/netGuard.js`). Địa chỉ dạng `::ffff:a.b.c.d` được tách ra IPv4 rồi kiểm tra bằng `blockV4`. Có test `isPublicIp` trong `test/unit.test.js`.

**Bài học:** Với BlockList, không trộn dải IPv4-mapped vào cùng danh sách với IPv4. Luôn có test cho cả IP công khai lẫn IP nội bộ.

---

## 2. OpenSSL chỉ gửi key share cho nhóm đầu tiên

**Triệu chứng:** Phép thử `classical_first` (gửi `X25519` trước PQ) vẫn trả về `X25519MLKEM768` với một số máy chủ.

**Nguyên nhân gốc rễ:** OpenSSL client chỉ gửi key share cho **nhóm đầu tiên** trong `ecdhCurve`. Nếu kết quả là PQ thì máy chủ đã gửi **HelloRetryRequest** để xin client gửi lại key share PQ.

**Cách xử lý:** Dùng chính hành vi này làm phép thử "ép PQ" (`enforced`, 10 điểm). Ghi chú ngay trong `PROBES` của `pqcCheckService.js`.

**Bài học:** Đổi thứ tự nhóm trong `ecdhCurve` thay đổi cả key share được gửi, không chỉ thứ tự ưu tiên. Đừng diễn giải kết quả mà không biết điều này.

---

## 3. Mã lỗi TLS có dấu `/`

**Triệu chứng:** Lỗi bắt tay hiện mã thô khó hiểu thay vì câu tiếng Việt.

**Nguyên nhân gốc rễ:** Node trả mã `ERR_SSL_SSL/TLS_ALERT_HANDSHAKE_FAILURE` (có dấu `/`), không có trong bảng dịch.

**Cách xử lý:** Thêm mã này vào `describeError` trong `src/lib/tlsProbe.js`.

**Bài học:** Ghi lại mã lỗi thật từ log, đừng đoán tên mã.

---

## 4. Nhiều ngân hàng Việt Nam ra `legacy`: không phải lỗi

**Triệu chứng:** Quét watchlist cho thấy nhiều ngân hàng chỉ có TLS 1.2 (không có TLS 1.3).

**Nguyên nhân gốc rễ:** Đúng là cấu hình thực tế của máy chủ. Đã kiểm tra chéo (techcombank, bidv).

**Bài học:** Trước khi "sửa" kết quả bất ngờ, kiểm tra chéo bằng công cụ độc lập.

---

## 5. `gsap.from()` + ScrollTrigger khiến phần tử ẩn vĩnh viễn

**Triệu chứng:** Một số khối (donut thống kê, thẻ…) không bao giờ hiện, kẹt ở `opacity: 0`.

**Nguyên nhân gốc rễ:** `from()` lấy **trạng thái hiện tại** của phần tử làm điểm đích. Khi phần tử đang ẩn (do tween trước, do render lại, hoặc do trigger chạy lại), điểm đích cũng là ẩn.

**Cách xử lý:** Dùng `gsap.fromTo()` với giá trị đích ghi rõ (`opacity: 1, y: 0`) và `scrollTrigger: { once: true }` (helper `appear()` trong `public/js/app.js`).

**Bài học:** Với hiệu ứng xuất hiện khi cuộn, luôn dùng `fromTo` có điểm đích tường minh.

---

## 6. Trình duyệt dùng JS/CSS cũ sau khi sửa

**Triệu chứng:** Sửa JS/CSS nhưng trình duyệt vẫn chạy bản cũ.

**Nguyên nhân gốc rễ:** Ban đầu mọi file tĩnh đều có `max-age=3600`.

**Cách xử lý:** `.html .js .css .webmanifest` → `no-cache` + `Last-Modified`; chỉ ảnh/font/vendor mới cache 1 ngày (`src/lib/http.js`).

**Bài học:** Không cache dài file mã nguồn khi không có tên file kèm hash.

---

## 7. Lưới CSS `1fr` bị nội dung kéo rộng, tràn ngang trên mobile

**Triệu chứng:** Bottom sheet kết quả, và sau đó tab Kiến thức, bị tràn ngang ở màn hình 375px; cả trang cuộn ngang.

**Nguyên nhân gốc rễ:** `1fr` có độ rộng tối thiểu `auto`, tức bằng nội dung dài nhất. Dải chip tab cuộn ngang (`.know__tabs`) và bảng/thẻ trong kết quả làm cột rộng ra.

**Cách xử lý:** Dùng `grid-template-columns: minmax(0, 1fr)` và `min-width: 0` cho phần tử con (`.result`, `.know`, `.panel`, `.probe > div`…).

**Lần 2 (08/12/2026):** Ở 320px lỗi lặp lại ở form quét (`.scanner__form`) và trong bottom sheet (`.verdict`, `.checks`, `.grid-2`). Đã sửa **toàn bộ** `grid-template-columns` trong `mobile.css` sang `minmax(0, …)` thay vì vá từng chỗ. Ngoài ra bảng trong tab Kiến thức tuy không làm trang tràn nhưng phải vuốt ngang trong khung → chuyển thành thẻ xếp dọc.

**Bài học:** Mọi lưới chứa phần tử cuộn ngang hoặc bảng: dùng `minmax(0, 1fr)`. Sau khi sửa mobile, kiểm tra `document.documentElement.scrollWidth === clientWidth` ở **mọi tab** và **trong bottom sheet**, ở cả 320px. Phần `scrollWidth` dư do quầng sáng trang trí (`::after` định vị tuyệt đối trong khối `overflow: hidden`) không phải lỗi.

---

## 8. `legend` của fieldset đè lên viền trên mobile

**Triệu chứng:** Chữ "Cổng" chồng lên ô chọn cổng.

**Cách xử lý:** Đặt `legend` tuyệt đối phía trên và thêm `margin-top` cho fieldset (`.scanner fieldset.seg` trong `mobile.css`).

---

## 9. Rate limit, cache, hàng chờ chỉ đúng khi chạy MỘT tiến trình

**Nguyên nhân:** Cả ba nằm trong bộ nhớ của tiến trình (`src/lib/limits.js`).

**Bài học:** Chạy cluster/nhiều instance thì giới hạn bị nhân lên và cache không chia sẻ. Phải chuyển sang kho dùng chung (Redis) trước khi mở rộng ngang.

---

## 10. Kiểm tra giao diện khi tab trình duyệt bị ẩn

**Triệu chứng:** Ảnh chụp màn hình cho thấy phần tử chưa hiện, dù code đúng.

**Nguyên nhân gốc rễ:** Tab nền bị trình duyệt giảm `requestAnimationFrame`, nên GSAP không chạy tiếp.

**Cách xử lý:** Khi kiểm tra tự động, hiện tab lên trước, hoặc tua nhanh các timeline GSAP bằng script trong console trước khi chụp. Không sửa code sản phẩm vì lý do này.

---

## 11. `dns.lookup` giấu bản ghi AAAA khi máy đo không có IPv6

**Triệu chứng:** Trên máy local, `misa.vn`/`google.com` hiện 0 địa chỉ IPv6 dù tên miền có AAAA (trên Netlify lại thấy).

**Nguyên nhân gốc rễ:** `dns.lookup` dùng `getaddrinfo` của hệ điều hành; khi máy không có địa chỉ IPv6, hệ điều hành bỏ bản ghi AAAA khỏi kết quả.

**Cách xử lý:** Hỏi thêm `dns.resolve4`/`dns.resolve6` (truy vấn thẳng máy chủ DNS) rồi gộp (`resolvePublicIp` trong `src/lib/netGuard.js`). Mọi địa chỉ vẫn qua `isPublicIp`.

**Bài học:** Muốn *liệt kê* bản ghi DNS thì dùng `dns.resolve*`; `dns.lookup` chỉ cho biết máy này *kết nối được* tới đâu.

---

## 12. Netlify Function (AWS Lambda) báo sai lỗi cho tên miền không tồn tại

**Triệu chứng:** Trên Netlify, tên miền không tồn tại trả `503 dns_unavailable` ("thử lại sau") thay vì `422 dns_failed`. Local thì đúng.

**Nguyên nhân gốc rễ:** Resolver hệ thống trong Lambda không trả `ENOTFOUND`/`ENODATA` cho tên miền không tồn tại như máy thường.

**Cách xử lý:** Khi `dns.lookup` lỗi với mã khác, gọi `confirmNotFound()`: hỏi thẳng A và AAAA; cả hai đều `ENOTFOUND`/`ENODATA` thì mới kết luận "không tồn tại". Các lỗi còn lại vẫn là `dns_unavailable` và được ghi log kèm mã lỗi.

**Bài học:** Đừng dựa vào mã lỗi của `getaddrinfo` để phân loại; mỗi môi trường trả khác nhau. Luôn thử ca lỗi trên môi trường thật sau khi deploy.

---

## 13. Netlify Function không có IPv6 ra ngoài

**Triệu chứng:** Trên Netlify, mọi tên miền có IPv6 đều ra `ipv6_status: "no_route"`, `ipv6_error: "EADDRNOTAVAIL"`.

**Nguyên nhân gốc rễ:** Function chạy trên AWS Lambda, không có đường IPv6 ra Internet. Đã đo thực tế ngày 08/12/2026.

**Cách xử lý:** Không sửa được trong code. Trang vẫn liệt kê đủ IPv6/IPv4, tự đo qua IPv4 và ghi rõ lý do. Muốn đo thật qua IPv6 phải chạy server Node (`npm start`) trên máy chủ có IPv6.

**Bài học:** Kiểm tra khả năng mạng của nền tảng serverless (IPv6, cổng ra) trước khi hứa tính năng phụ thuộc vào nó.

---

## 14. Tên `config` bị trùng trong Netlify Function v2

**Triệu chứng:** Lỗi khai báo trùng khi bundle `netlify/functions/api.mjs`.

**Nguyên nhân gốc rễ:** Netlify Functions v2 yêu cầu `export const config = { path }`, trùng với tên biến khi `import config from '../../src/config'`.

**Cách xử lý:** Import cấu hình ứng dụng với tên `appConfig`.

---

## 15. Viết nhóm bằng dấu `:` chỉ là "hỗ trợ" PQ, không "ép" PQ

**Triệu chứng:** Mẫu nginx trong tab Kiến thức (`ssl_ecdh_curve X25519MLKEM768:X25519:…`) cho kết quả PQ khi client đưa PQ trước, nhưng trượt phép thử `enforced` (client gửi khoá X25519 trước).

**Nguyên nhân gốc rễ:** Từ OpenSSL 3.5, danh sách nhóm chia **bậc** bằng dấu `/`. Trong cùng một bậc (nối bằng `:`), máy chủ nhận ngay key share client đã gửi. Chỉ khi PQ đứng ở **bậc riêng** phía trước, máy chủ mới gửi HelloRetryRequest để đòi khoá PQ. Mặc định của OpenSSL 3.5 đã đặt PQ ở bậc đầu.

**Đã đo (08/12/2026, Node/OpenSSL 3.5.9, máy chủ thử tại chỗ), client gửi `X25519:X25519MLKEM768`:**

| Danh sách nhóm của máy chủ | Kết quả |
|---|---|
| `X25519MLKEM768:X25519:prime256v1` | X25519 (không ép) |
| `X25519MLKEM768/X25519:prime256v1` | X25519MLKEM768 (ép) |
| Mặc định OpenSSL 3.5 | X25519MLKEM768 (ép) |

Client chỉ hỗ trợ X25519 vẫn kết nối được bằng X25519 ở cả ba cấu hình.

**Cách xử lý:** Đổi mẫu nginx và khuyến nghị `enforced` sang dạng `X25519MLKEM768/X25519:prime256v1:secp384r1`.

**Bài học:** Thứ tự trong danh sách nhóm không đủ để ép PQ; phải tách bậc. Tài liệu F5 BIG-IP (17.5.1) không nói gì về việc ép nhóm hay HRR.
