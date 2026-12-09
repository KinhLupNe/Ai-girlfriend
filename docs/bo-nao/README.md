# Bộ não Lym: bản đồ và lộ trình duy nhất

> **Muốn biết đang làm gì, bước kế là gì: đọc [kế hoạch tổng](KE-HOACH-TONG.md).** File này là bản đồ để tra cứu: khối nào đã có gì, tài liệu nằm đâu, ba kế hoạch cũ đã đi đâu.

> **Đây là lộ trình duy nhất của bộ não.** Nó gộp ba kế hoạch từng chồng nhau:
> 1. 15 khuyến nghị cũ (đợt 1–5)
> 2. "Một Lym, nhiều người nghe" (giai đoạn A–E)
> 3. Kiến trúc tổng quát (V1–V11)
>
> Mọi thứ được xếp theo **9 khối** của [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md).
> Kế hoạch toàn app (giọng nói, giao diện, phát hành…) vẫn nằm ở [`docs/ROADMAP.md`](../ROADMAP.md).
>
> Cập nhật: 09/12/2026. Gộp theo yêu cầu của anh qua phiên side quest: "đồng ý, nhắn phiên chính làm theo thứ tự đó".
> 09/12/2026: giai đoạn 3 phần 1 (Lym nói chuyện với người nhà) code xong, chờ anh thử và merge; phần 2 chưa.

**Ký hiệu trạng thái:**
- ✅ đã làm và đã merge
- 🔄 đang làm
- 📝 đã có thiết kế, chưa có kế hoạch hoặc chờ anh duyệt
- 🔍 mới nghiên cứu
- ⬜ chưa bắt đầu
- ✂️ gộp vào việc khác
- ❌ bỏ

---

## Thứ tự làm (đã chốt)

| # | Việc | Khối | Trạng thái | Ghi chú |
|---|---|---|---|---|
| 1 | Tổ chức lại tài liệu bộ não thành cây này, gộp ba kế hoạch | — | ✅ | Chỉ tài liệu, không đụng code |
| 2 | **Lõi nhân cách dày** (V2), làm cùng **tình huống thống nhất** (V3) — giai đoạn 1 | K1, K6 | ✅ xong cho sweet, đã merge 08/12/2026 | [thiết kế](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md) · [kế hoạch](10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-loi-nhan-cach.md) · [báo cáo](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2K-loi-nhan-cach.md) · [tóm tắt](tom-tat/GD1-lym-la-ai.md) |
| 3 | **Giai đoạn 2:** Lym chủ động nhắn + tự ngẫm có bước anh duyệt, sửa trí nhớ bỏ sót | K9 | ✅ đã merge, push 09/12 | [thiết kế](40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md) · [kế hoạch](40-vong-cham/ke-hoach/2026-12-08-chu-dong-nhin-lai.md) · [báo cáo](40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md) · [tóm tắt](tom-tat/GD2-chu-dong-nhin-lai.md) |
| — | **Gói an toàn nhỏ:** nhắc ngủ, thống kê giờ dùng, thẻ hỗ trợ khi có dấu hiệu tự hại, quy tắc quan hệ lành mạnh | K2 | ✅ giai đoạn 1b, đã merge 08/12/2026 | [thiết kế](10-tang-ben/chuan-muc-ranh-gioi/thiet-ke/2026-12-08-goi-an-toan-design.md) · [kế hoạch](10-tang-ben/chuan-muc-ranh-gioi/ke-hoach/2026-12-08-goi-an-toan.md) · [báo cáo](10-tang-ben/chuan-muc-ranh-gioi/bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md) · [tóm tắt](tom-tat/GD1b-goi-an-toan.md) |
| 4 | **Một Lym, nhiều người nghe** (V4–V6, giai đoạn A–D) — giai đoạn 3 | K2–K8 | 🔄 phần 1 (A–C) code xong trên `feat/nhieu-nguoi-nghe`, chờ anh thử và merge; phần 2 (D, nhớ riêng từng người) chưa | [thiết kế](20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) · [kế hoạch phần 1](20-tang-trung/nguoi-va-quan-he/ke-hoach/2026-12-09-nhieu-nguoi-nghe-phan-1.md) · [báo cáo phần 1](20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) |
| 5 | Sau đó: cam kết (V7), bản kể cho người ngoài (V8), tiến hoá có duyệt (V9), nhớ theo nghĩa (khuyến nghị 7) | K4, K9, K1 | ⬜ | |
| 6 | Để xa: hiểu người kia đang thế nào (V10), Live Mode cho mọi khối (V11) | K6, K7, K8 | ⬜ | Bằng chứng còn yếu |
| 7 | **Sau cùng:** tsundere và lầy lội có lõi dày, màn sửa lõi trong Cài đặt | K1 | ⬜ | Anh chốt 08/12/2026: bộ não phải hoàn chỉnh trước. Bản nháp ở mục 7.2, 7.4 của thiết kế lõi |

**Anh đã chốt cho phần "nhiều người nghe":**
- Lym là "bạn gái ảo".
- Lym không giữ bí mật với anh: cổng lọc chỉ hạn chế những gì Lym nói với người khác.
- **Bỏ** nhận giọng.
- Phần gọi điện (điện thoại bật loa) để sau.

---

## Chín khối

**Tầng bền** (đổi theo tháng, chỉ khi anh đồng ý) → `10-tang-ben/`

| Khối | Đã có | Kế hoạch | Tài liệu |
|---|---|---|---|
| **K1. Lõi nhân cách** | ✅ Đợt 2: thẻ nhắc vai, bảng thể hiện theo mức thân, thanh trượt mở lòng/trêu chọc, lịch sử 10 phiên bản, `eval:persona` | ✅ V2: lõi 6 lớp (ranh giới, nét tính cách, giá trị/mong muốn, câu chuyện, luật nếu–thì, câu mẫu), xong cho sweet ở giai đoạn 1. ⬜ Tsundere, lầy lội (giai đoạn 6) | [thiết kế đợt 2](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-lym-dot-2-tinh-cach-design.md) · [kế hoạch đợt 2](10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md) · [báo cáo 2.2G](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2G-bo-nao-dot-2-tinh-cach.md) · [thiết kế lõi dày](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md) |
| **K2. Chuẩn mực và ranh giới** | ✅ Quy tắc tạm biệt không níu kéo (đợt 1); dỗi có giới hạn, không dỗi khi anh buồn (đợt 3); ✅ gói an toàn nhỏ (giai đoạn 1b): nhắc ngủ, nghỉ mắt, thống kê, thẻ hỗ trợ | 📝 Khung quan hệ, xưng hô, lễ phép (V5, giai đoạn C) | `10-tang-ben/chuan-muc-ranh-gioi/` (thiết kế, kế hoạch, báo cáo gói an toàn) |

**Tầng trung** (đổi theo ngày, theo buổi) → `20-tang-trung/`

| Khối | Đã có | Kế hoạch | Tài liệu |
|---|---|---|---|
| **K3. Người và quan hệ** | — | 📝 V4/V6: bảng người, khung quan hệ, đồ thị gia đình nhỏ (giai đoạn A, B, D, mục 19) | [thiết kế nhiều người nghe](20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) |
| **K4. Trí nhớ có địa chỉ** | ✅ Đợt 1: trích fact kiểu Mem0, fact ghim, ký ức của Lym, bảng "Lym đang nhớ gì"; đợt 3: sự kiện quan hệ vào nhật ký | 📝 V6: về ai / ai kể / ai được nghe (giai đoạn D). ⬜ V7 cam kết, V8 bản kể, khuyến nghị 7 nhớ theo nghĩa | [thiết kế đợt 1](20-tang-trung/tri-nho/thiet-ke/2026-12-08-lym-bo-nao-design.md) · [kế hoạch đợt 1](20-tang-trung/tri-nho/ke-hoach/2026-12-08-lym-bo-nao.md) · [báo cáo 2.2F](20-tang-trung/tri-nho/bao-cao/2026-12-08-2.2F-bo-nao-dot-1.md) |
| **K5. Trạng thái của Lym** | ✅ Đợt 3 (= V1): độ thân theo buổi, độ ấm, cảm xúc nhanh bằng lời, dỗi/làm lành, kỷ niệm | ⬜ Cập nhật giữa phiên Live (V11); độ thân riêng từng người (V6) | [thiết kế đợt 3](20-tang-trung/cam-xuc-trang-thai/thiet-ke/2026-12-08-lym-dot-3-cam-xuc-quan-he-design.md) · [kế hoạch đợt 3](20-tang-trung/cam-xuc-trang-thai/ke-hoach/2026-12-08-lym-dot-3-cam-xuc-quan-he.md) · [báo cáo 2.2H](20-tang-trung/cam-xuc-trang-thai/bao-cao/2026-12-08-2.2H-bo-nao-dot-3-cam-xuc-quan-he.md) |

**Tầng nhanh** (mỗi lượt) → `30-tang-nhanh/`

| Khối | Đã có | Kế hoạch | Tài liệu |
|---|---|---|---|
| **K6. Tình huống** | Rải rác: phát hiện tạm biệt, xin lỗi, đang buồn (`turnFlags`, đợt 3); ✅ V3: gom về một bộ nhận diện (`situation.cjs`, giai đoạn 1); ✅ AI chấm câu của anh bằng chuỗi model riêng (`appraisalService`, Bổ sung 2 của 2.2I) | 📝 Người nghe (V4) | Nằm trong [thiết kế lõi dày](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md), mục 8.4. Thư mục `30-tang-nhanh/tinh-huong/` dành cho tài liệu riêng sau này |
| **K7. Ghép ngữ cảnh** | ✅ System prompt + thẻ nhắc vai sát cuối + lịch sử (đợt 2) | 📝 Cổng lọc theo người nghe `audienceGate` (V4) | `30-tang-nhanh/ghep-ngu-canh-soat-cau/`: [thiết kế 2.2M](30-tang-nhanh/ghep-ngu-canh-soat-cau/thiet-ke/2026-12-09-quyet-viec-truoc-khi-noi-design.md) · [kế hoạch](30-tang-nhanh/ghep-ngu-canh-soat-cau/ke-hoach/2026-12-09-quyet-viec-truoc-khi-noi.md) · [báo cáo](30-tang-nhanh/ghep-ngu-canh-soat-cau/bao-cao/2026-12-09-2.2M-quyet-viec.md) |
| **K8. Nói và soát** | ✅ Lọc lệnh công cụ giả, ghi câu bị cắt (chặng 2.1b); ✅ quyết việc trước khi nói bằng Gemini Decision 1 (chặng 2.2M) | 📝 `replyGuard`: soát xưng hô, lễ phép, độ dài, dấu hiệu lộ (V5, giai đoạn C) | như trên |

**Vòng chậm** (chạy nền) → `40-vong-cham/`

| Khối | Đã có | Kế hoạch | Tài liệu |
|---|---|---|---|
| **K9. Ghi nhớ và nhìn lại** | ✅ Lượt nền trích fact, nén ký ức, viết lại "Lym hiện tại" (đợt 1) | ✅ Giai đoạn 2 (merge 09/12): chủ động nhắn, tự ngẫm có duyệt. ⬜ V9 tiến hoá có duyệt (đề xuất sửa lõi, anh duyệt) | [thiết kế](40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md) · [báo cáo](40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md) |

---

## Ba kế hoạch cũ đã đi đâu

### 15 khuyến nghị (`01-nghien-cuu/thiet-ke-bo-nao/`)

| Khuyến nghị | Nội dung | Kết quả |
|---|---|---|
| 1–5 | Trích fact Mem0, fact ghim, ký ức của Lym, bảng nhớ, quy tắc tạm biệt | ✅ Đợt 1 → K4, K2 |
| 6, 12, 15 | Chống trôi vai, tính cách theo mức thân, bộ test đánh giá | ✅ Đợt 2 → K1, K7, đo lường |
| 8, 9, 11 | Độ thân hai biến, cảm xúc nhanh, dỗi có trạng thái | ✅ Đợt 3 → K5, K2 |
| 13 | Lym chủ động nhắn | ✂️ Gộp vào "Đợt 4 thu gọn" (K9) |
| 10 | Tự ngẫm | ✂️ Gộp vào "Đợt 4 thu gọn" (K9), **thêm bước anh duyệt**. Về sau nối với V9 |
| 14 | An toàn và sức khỏe tinh thần | ✂️ Tách thành "Gói an toàn nhỏ" (K2), độc lập |
| 7 | Nhớ theo nghĩa (embedding) | ⬜ Giữ, làm sau (K4) |

### Bản đợt 4 cũ (`40-vong-cham/`, viết 08/12, chưa code)

Bị thay, vì lõi nhân cách phải làm trước.
- **Phần A (chủ động)** và **phần B (tự ngẫm):** giữ ý chính và các con số, viết lại trên lõi mới. Phần B thêm bước anh duyệt nhận định trước khi đưa vào prompt.
- **Phần C (an toàn):** chuyển thành gói an toàn nhỏ, có thể làm bất cứ lúc nào.

### "Một Lym, nhiều người nghe" (`20-tang-trung/nguoi-va-quan-he/`)

| Giai đoạn | Nội dung | Thành |
|---|---|---|
| A | Nền dữ liệu (bảng người, khung quan hệ) và cổng lọc | V4 (K3, K7) · ✅ phần 1, chờ merge |
| B | Đổi người nghe bằng tay | V4 (K6) · ✅ phần 1, chờ merge |
| C | Lời chuyển, bộ soát câu, chữ "AI" khi chào | V5 (K2, K8) · ✅ phần 1, chờ merge |
| D | Nhớ riêng, độ thân từng người, đồ thị gia đình | V6 (K3, K4, K5) · đồ thị đã làm ở phần 1; còn lại ⬜ phần 2 |
| E | Live | V11 |
| — | Nhận giọng | ❌ Bỏ (anh từ bỏ) |
| — | Gọi điện bật loa | ⏸ Để sau |

### Kiến trúc tổng quát V1–V11 (`00-kien-truc/`)

| Mã | Vấn đề | Trạng thái |
|---|---|---|
| V1 | Cảm xúc và quan hệ | ✅ Đợt 3 |
| V2 | Lõi nhân cách dày | ✅ Bước 2, xong cho sweet |
| V3 | Tình huống thống nhất | ✅ Làm cùng V2 |
| V4 | Người nghe và cổng lọc | 📝 Bước 4 |
| V5 | Xưng hô, chuẩn mực, soát câu | 📝 Bước 4 |
| V6 | Trí nhớ theo người, đồ thị gia đình | 📝 Bước 4 |
| V7 | Cam kết | ⬜ Bước 5 |
| V8 | Bản kể cho người ngoài | ⬜ Bước 5 |
| V9 | Tiến hoá có duyệt | ⬜ Bước 5 |
| V10 | Hiểu người kia | ⬜ Bước 6 |
| V11 | Live Mode cho mọi khối | ⬜ Bước 6 |

Thứ tự trong bản kiến trúc gốc (V4 → V5 → V2) đã được anh đổi: lõi trước, nhiều người nghe sau giai đoạn 2 (giờ là bước kế tiếp).

### Đã bỏ (theo kiến trúc tổng quát, mục 6)

Các việc sau đều ❌ bỏ, vì tốn lượt gọi hoặc lợi ích quá nhỏ với model Flash-Lite:
- suy trạng thái bằng model nhiều bước mỗi lượt (từ 09/12 có một lần gọi chấm câu nhỏ chạy song song, không nhiều bước, không làm chậm câu trả lời);
- soát câu bằng model;
- ~~tách bước "chọn hành động" bằng model~~: đưa lại vào kế hoạch 09/12/2026 và đã làm thành chặng 2.2M (quyết việc bằng Gemini Decision 1);
- điểm Big Five dạng số;
- thử đề xuất sửa lõi trên bản đóng băng;
- cây riêng tư nhiều tầng;
- huấn luyện model.

---

## Cây thư mục

```
docs/bo-nao/
  KE-HOACH-TONG.md                  ← kế hoạch tổng: các giai đoạn, đang ở đâu, bước kế
  tom-tat/                          ← bản tóm tắt dễ đọc cho anh, mỗi giai đoạn một file
  README.md                         ← file này: bản đồ tra cứu
  00-kien-truc/                     kiến trúc tổng quát (9 khối, V1–V11)
  01-nghien-cuu/
    thiet-ke-bo-nao/                báo cáo 15 khuyến nghị + ghi-chu/
    nhan-giong-xung-ho/             nhận giọng, xưng hô với người thân + ghi-chu/
    nhan-cach-nhieu-vai/            nhân cách nhiều vai xã hội + ghi-chu/
    ca-tinh-rieng/                  cá tính riêng của Lym (reports/, research_notes/)
  10-tang-ben/
    loi-nhan-cach/                  K1: thiet-ke/ ke-hoach/ bao-cao/
    chuan-muc-ranh-gioi/            K2 (gói an toàn nhỏ)
  20-tang-trung/
    nguoi-va-quan-he/               K3: thiet-ke/ ke-hoach/ bao-cao/ (2.2L nhiều người nghe)
    tri-nho/                        K4: thiet-ke/ ke-hoach/ bao-cao/
    cam-xuc-trang-thai/             K5: thiet-ke/ ke-hoach/ bao-cao/
  30-tang-nhanh/                    K6–K8
    ghep-ngu-canh-soat-cau/         K7, K8: thiet-ke/ ke-hoach/ bao-cao/ (2.2M quyết việc)
  40-vong-cham/                     K9: thiet-ke/ ke-hoach/ bao-cao/
```

**Quy ước:**
- Mỗi khối có ba thư mục `thiet-ke/`, `ke-hoach/`, `bao-cao/`. Tên file giữ ngày ở đầu.
- Tài liệu mới của bộ não đặt thẳng vào khối của nó.
- Thiết kế không thuộc bộ não (ví dụ Cài đặt) vẫn ở `docs/superpowers/specs/`.
- Báo cáo không thuộc bộ não vẫn ở `docs/bao-cao/`.
- Nghiên cứu mới về bộ não thì đặt vào `01-nghien-cuu/<chủ-đề>/`.
