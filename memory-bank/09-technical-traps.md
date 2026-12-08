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

**Bài học:** Mọi lưới chứa phần tử cuộn ngang hoặc bảng: dùng `minmax(0, 1fr)`. Sau khi sửa mobile, kiểm tra `document.documentElement.scrollWidth === clientWidth` ở **mọi tab**.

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
