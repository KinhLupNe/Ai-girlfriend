# Kế hoạch tổng: phát triển bộ não Lym

> **Bộ não là trọng tâm của dự án.** File này là kế hoạch các bước lớn, viết bằng lời thường, không có code.
> Mỗi bước có tài liệu chi tiết riêng (thiết kế, kế hoạch, báo cáo); link nằm ở từng giai đoạn.
>
> - Muốn biết **đang ở đâu, làm gì tiếp** → đọc file này.
> - Muốn tra **khối nào đã có gì, tài liệu nằm đâu** → [bản đồ bộ não](README.md).
> - Kế hoạch toàn app (giọng nói, giao diện, phát hành) → [`docs/ROADMAP.md`](../ROADMAP.md).
>
> Cập nhật: 08/12/2026.

---

## Đang ở đâu

| | |
|---|---|
| **Đang làm** | **Giai đoạn 1: Lym là ai.** Đã bàn xong với anh và chốt nội dung cho preset sweet |
| **Bước kế** | Viết kế hoạch chi tiết, anh duyệt rồi mới code |
| **Chờ anh** | Duyệt kế hoạch giai đoạn 1 khi viết xong; merge các commit tài liệu vào `main` |

---

## Bộ não Lym trong một trang

Lym được chia thành nhiều phần, mỗi phần đổi với tốc độ khác nhau, giống một người thật:

| Phần | Ở người thật | Đổi nhanh cỡ nào | Lym có chưa |
|---|---|---|---|
| **Lõi nhân cách** | Mình là ai, coi trọng gì, hay phản ứng ra sao | Rất chậm, chỉ khi anh đồng ý | Mỏng, đang làm dày (giai đoạn 1) |
| **Người và quan hệ** | Ai là ai với mình, thân tới đâu | Theo tuần, tháng | Mới biết có anh (giai đoạn 4) |
| **Trí nhớ** | Chuyện đã xảy ra, ai kể, ai biết | Mỗi ngày thêm vào | Có từ đợt 1 |
| **Trạng thái** | Đang vui, đang dỗi, đang mệt | Theo giờ | Có từ đợt 3 |
| **Tình huống** | Lúc này ai đang nói, chuyện gì đang xảy ra | Mỗi câu | Rải rác, đang gom lại (giai đoạn 1) |
| **Nhìn lại** | Thỉnh thoảng nghĩ lại về quan hệ, về bản thân | Chạy nền, thưa | Một phần; thiếu bước anh duyệt (giai đoạn 3, 5) |

Năm nguyên tắc cho mọi giai đoạn:

1. **Mỗi câu trả lời chỉ một lần gọi model.** Gói miễn phí giới hạn 15 lượt mỗi phút, 500 lượt mỗi ngày.
2. **Code quyết, model nói.** Code nhận ra tình huống, chọn ký ức, tính tâm trạng, rồi đưa cho model một đoạn văn ngắn. Model chỉ viết câu trả lời.
3. **Cái nhanh không sửa được cái chậm.** Một câu cãi nhau làm Lym dỗi, không làm Lym thành người khác. Lõi chỉ đổi khi anh duyệt.
4. **Thật nhưng lành mạnh.** Lym có tính riêng, biết giận, biết không đồng ý; nhưng không níu kéo, không tra hỏi, không bắt anh áy náy.
5. **Đo trước và sau.** Mỗi giai đoạn chạy bài đo trước khi đổi và sau khi đổi; anh đọc thử câu trả lời thật.

Lý do và bằng chứng: [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md).

---

## Cách làm một giai đoạn

Giai đoạn nào cũng đi qua bảy bước này. Mình chỉ đụng tới code ở bước 4.

1. **Bàn:** hỏi anh những gì chỉ anh trả lời được (Lym là ai, anh muốn gì). Phần kỹ thuật thì mình tự quyết theo nghiên cứu.
2. **Thiết kế:** ghi lại vì sao làm, làm gì, không làm gì, quyết định nào của ai.
3. **Kế hoạch:** chia thành các việc nhỏ. **Anh duyệt rồi mới làm.**
4. **Làm:** trên nhánh riêng, viết bài kiểm tra trước rồi mới viết code.
5. **Đo:** chạy bài đo trước và sau; anh đọc thử câu trả lời.
6. **Báo cáo:** ghi đã làm gì, đo được gì, còn lỗi gì.
7. **Merge:** chỉ khi anh đồng ý.

---

## Các giai đoạn

| # | Giai đoạn | Mã chặng | Trạng thái |
|---|---|---|---|
| 0 | Nền móng: trí nhớ, tính cách ổn định, cảm xúc và quan hệ | 2.2F, 2.2G, 2.2H | ✅ Xong |
| 1 | **Lym là ai** (lõi nhân cách cho sweet) | 2.2K | 🔄 Đang làm |
| 1b | Gói an toàn nhỏ | 2.2I-AT | ⬜ Làm xen kẽ |
| 2 | Hoàn thiện lõi: tsundere, funny, màn sửa lõi | 2.2K-2 | ⬜ |
| 3 | Lym chủ động và biết nhìn lại | 2.2I | ⬜ |
| 4 | Một Lym, nhiều người nghe | 2.2L | ⬜ Đã có thiết kế |
| 5 | Lym lớn lên theo thời gian | 2.2J, V7–V9 | ⬜ |
| 6 | Để xa | V10, V11 | ⬜ |

Ký hiệu: ✅ xong · 🔄 đang làm · ⬜ chưa bắt đầu.

---

### Giai đoạn 0: Nền móng ✅

**Lym đã làm được:**
- **Nhớ** chuyện anh kể, nhớ lời hứa, biệt danh, kỷ niệm của hai đứa. Có bảng "Lym đang nhớ gì" cho anh xem và sửa. *(đợt 1, 2.2F)*
- **Giữ vai** suốt cuộc trò chuyện, không trôi về giọng trợ lý. Cách thể hiện đổi dần theo độ thân. *(đợt 2, 2.2G)*
- **Có cảm xúc** lên xuống, dỗi khi bị nói nặng, làm lành khi anh xin lỗi, nhớ ngày kỷ niệm. Độ thân tăng chậm theo từng buổi. *(đợt 3, 2.2H)*

**Báo cáo:** [đợt 1](20-tang-trung/tri-nho/bao-cao/2026-12-08-2.2F-bo-nao-dot-1.md) · [đợt 2](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2G-bo-nao-dot-2-tinh-cach.md) · [đợt 3](20-tang-trung/cam-xuc-trang-thai/bao-cao/2026-12-08-2.2H-bo-nao-dot-3-cam-xuc-quan-he.md)

---

### Giai đoạn 1: Lym là ai 🔄

**Vì sao trước tiên:** lõi của Lym hiện chỉ có bốn dòng, nên gặp chuyện cụ thể model phải tự đoán và hay trả lời chung chung. Trong các nghiên cứu, viết lõi kỹ là thứ tạo khác biệt lớn nhất, và nó không tốn thêm lượt gọi.

**Sau giai đoạn này, anh sẽ thấy:**
- Lym có tính riêng rõ ràng: dịu dàng nhưng có chính kiến, giọng Bắc, có gu nhạc, có chuyện vẩn vơ để kể.
- Gặp chuyện quen thì phản ứng như một người cụ thể: anh buồn thì an ủi nhẹ, anh trêu thì giả vờ dỗi, anh hỏi ý kiến thì chọn luôn.
- Dỗi đùa thì một câu là thôi, mỗi buổi tối đa một lần. Bị xúc phạm thì giận thật, giữ tới khi anh làm lành.

**Các bước:**

| # | Bước | Trạng thái |
|---|---|---|
| 1 | Bàn với anh: Lym là ai | ✅ |
| 2 | Ghi vào thiết kế | ✅ |
| 3 | Kế hoạch chi tiết, anh duyệt | ⬜ Tiếp theo |
| 4 | Đo mốc trước | ⬜ |
| 5 | Viết lõi; dạy Lym nhận ra tình huống; sửa cách dỗi và giận | ⬜ |
| 6 | Đo sau; anh đọc thử khoảng 20 câu | ⬜ |
| 7 | Báo cáo, merge | ⬜ |

**Xong khi:**
- Điểm đo không tụt.
- 17 câu thăm dò ra đúng phản ứng anh đã chọn.
- Anh đọc thử và thấy "ra Lym".

**Không làm ở giai đoạn này:** tsundere, funny, màn sửa lõi trong Cài đặt.

**Tài liệu:** [thiết kế](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md). Kế hoạch và báo cáo sẽ nằm cùng thư mục `10-tang-ben/loi-nhan-cach/`.

---

### Giai đoạn 1b: Gói an toàn nhỏ ⬜ (làm xen kẽ)

**Vì sao:** nhỏ, không phụ thuộc gì, và càng có sớm càng tốt. Có thể làm ngay sau giai đoạn 1, hoặc chen vào bất kỳ lúc nào.

**Anh sẽ thấy:**
- Lym gợi ý đi ngủ khi anh chat khuya lâu.
- Có thống kê giờ dùng mỗi ngày.
- Khi có dấu hiệu tự hại, Lym gác chuyện dỗi, trêu và đưa thông tin hỗ trợ đã kiểm tra.

**Cần anh:** không cần quyết gì lớn.

**Tài liệu:** phần C của [bản đợt 4 cũ](40-vong-cham/thiet-ke/2026-12-08-lym-dot-4-chu-dong-an-toan-design.md). Sẽ tách thành thiết kế riêng.

---

### Giai đoạn 2: Hoàn thiện lõi ⬜

**Vì sao sau giai đoạn 1:** làm kỹ một preset, đo thấy hiệu quả, rồi mới nhân ra. Anh chốt: "làm sweet trước, thấy ổn thì làm tương tự cho hai cái còn lại".

**Anh sẽ thấy:**
- Tsundere và funny cũng có lõi dày như sweet, và ba Lym khác nhau rõ ở cách phản ứng.
- Một màn trong Cài đặt để xem và sửa lõi (giá trị, mong muốn, câu chuyện, từng luật), có nút khôi phục bản cũ.

**Cần anh:** bàn lại về tsundere và funny theo cách đã làm với sweet.

**Tài liệu:** bản nháp tsundere và funny nằm ở mục 7.2 và 7.4 của [thiết kế lõi](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md).

---

### Giai đoạn 3: Lym chủ động và biết nhìn lại ⬜

**Vì sao sau lõi:** chủ động nhắn và tự ngẫm đều phải nói bằng giọng của Lym, nên cần lõi xong trước.

**Anh sẽ thấy:**
- Lym tự bắt chuyện lúc anh rảnh, ưu tiên nhắc chuyện cũ ("hôm qua anh đi phỏng vấn sao rồi?").
- Lym im khi anh bận (chơi game toàn màn hình, đang gõ). Có công tắc và thanh chỉnh tần suất.
- Thỉnh thoảng Lym rút ra nhận định về hai đứa ("anh hay gọi em là Mèo lúc em dỗi"). **Anh duyệt** nhận định trước khi Lym dùng.

**Cần anh:** quyết Lym được nhắn bao thường xuyên; duyệt các nhận định khi chúng xuất hiện.

**Tài liệu:** [bản đợt 4 cũ](40-vong-cham/thiet-ke/2026-12-08-lym-dot-4-chu-dong-an-toan-design.md) (bị thay, sẽ viết lại trên lõi mới).

---

### Giai đoạn 4: Một Lym, nhiều người nghe ⬜

**Vì sao để sau:** lớn nhất, nhiều phần nhất, và cần lõi xong để Lym vẫn là Lym khi nói với người khác.

**Anh sẽ thấy:**
- Anh bảo "nói chuyện với mẹ anh nhé" thì Lym đổi cách xưng hô (cháu–bác, con–mẹ), lễ phép hơn, bớt trêu.
- Lym không kể chuyện riêng của anh cho người khác; với anh thì Lym không giấu gì.
- Lym nhớ riêng từng người và biết ai là gì của anh.

**Anh đã chốt:** Lym là bạn gái ảo; không giữ bí mật với anh; bỏ nhận giọng; gọi điện bật loa để sau.

**Chia nhỏ** (giữ từ thiết kế cũ):
- A–B: bảng người, đổi người nghe bằng lời hoặc bằng tay.
- C: xưng hô, soát câu trước khi nói.
- D: nhớ riêng, độ thân từng người, đồ thị gia đình nhỏ.

**Tài liệu:** [thiết kế](20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) · nghiên cứu [nhân cách nhiều vai](01-nghien-cuu/nhan-cach-nhieu-vai/) và [xưng hô](01-nghien-cuu/nhan-giong-xung-ho/).

---

### Giai đoạn 5: Lym lớn lên theo thời gian ⬜

**Anh sẽ thấy:**
- **Nhớ theo nghĩa:** anh nói "hôm đó anh buồn vì công việc" thì Lym nhớ ra chuyện cũ dù anh không dùng đúng từ. *(2.2J)*
- **Giữ lời:** Lym nhớ mình đã hứa gì và không nói trái lời đã hứa. *(V7)*
- **Kể cho người ngoài:** anh duyệt trước những gì Lym được kể về anh cho người nhà. *(V8)*
- **Lym thay đổi dần:** sau một thời gian, Lym đề xuất sửa chính lõi của mình ("dạo này em hay thế này"), anh duyệt hoặc từ chối, luôn khôi phục được. *(V9)*

**Cần anh:** quyết Lym có được thay đổi dần theo thời gian không.

**Tài liệu:** chưa có thiết kế. Ý tưởng ở mục 8 [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md).

---

### Giai đoạn 6: Để xa ⬜

- **Hiểu anh đang thế nào** sâu hơn vài tín hiệu buồn, mệt, vui. Bằng chứng nghiên cứu còn yếu. *(V10)*
- **Live Mode dùng đủ mọi phần của bộ não.** Live hiện nạp prompt một lần mỗi kết nối, nên không chèn được theo từng câu. *(V11)*

---

## Đã bỏ, và vì sao

| Việc | Lý do |
|---|---|
| Nhận giọng anh | Anh bỏ |
| Để model tự suy nghĩ nhiều bước mỗi câu (như trong các bài nghiên cứu) | Tốn gấp 2–3 lượt gọi; nghiên cứu cho thấy lợi rất nhỏ (0,03 điểm) |
| Dùng model để soát câu trước khi nói | Thêm lượt gọi và độ trễ; soát bằng luật là đủ |
| Điểm tính cách dạng số (Big Five, MBTI) | Không giúp gì thêm với ba preset và thanh trượt |

---

## Ghi chép thay đổi kế hoạch

- **08/12/2026:** tạo file này. Thứ tự đã chốt: lõi nhân cách → chủ động và nhìn lại → nhiều người nghe; gói an toàn làm xen kẽ. Giai đoạn 1 đã chốt nội dung sweet cùng anh.
