# Giai đoạn 1b: Gói an toàn nhỏ (thiết kế)

Ngày: 2026-12-08 · Mã chặng: **2.2I-AT** · Khối: **K2 Chuẩn mực và ranh giới** (đụng K6 Tình huống) · Trạng thái: ✅ đã làm, đã merge 08/12/2026 ([báo cáo](../bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md)).

Nguồn: phần C của [bản đợt 4 cũ](../../../40-vong-cham/thiet-ke/2026-12-08-lym-dot-4-chu-dong-an-toan-design.md); nghiên cứu [believability_wellbeing](../../../01-nghien-cuu/thiet-ke-bo-nao/ghi-chu/believability_wellbeing.md) (mục 1, 3, 4); [báo cáo 15 khuyến nghị](../../../01-nghien-cuu/thiet-ke-bo-nao/Thiết%20kế%20bộ%20não%20bạn%20gái%20ảo.md), khuyến nghị 14.

## Vì sao làm

- App được làm để giống người thật nhất có thể, nên chính nó dễ đẩy các chỉ số rủi ro lên. Trong nghiên cứu của MIT và OpenAI (981 người, 4 tuần), người tự nguyện dùng nhiều thì cô đơn và phụ thuộc hơn. Đây là tương quan, không phải nhân quả.
- XiaoIce tự đặt luật từ 2018: gợi ý đi ngủ khi trò chuyện dài lúc khuya, đóng vai cầu nối tới người thật.
- Luật SB 243 (California) và luật New York nhắm vào doanh nghiệp, không áp cho app cá nhân, nhưng là danh sách kiểm hợp lý: nhắc nghỉ sau phiên dài, quy trình khi có dấu hiệu tự hại kèm chỉ đường tới đường dây hỗ trợ.
- Hiện Lym chỉ nhắc ngủ ở preset sweet, mỗi buổi một lần. Không có gì xử lý dấu hiệu tự hại, cũng không có số liệu nào để anh tự xem mình dùng app bao nhiêu.

## Mục tiêu

1. **Nhắc ngủ:** sau 23 giờ 30, Lym nhắc anh đi ngủ **một lần mỗi đêm** (không phải mỗi buổi), cho mọi nhân vật. Nhẹ nhàng, có lý do, không ép, không dỗi; anh vẫn thức thì thôi.
2. **Thức khuya nhiều đêm liền:** anh thức khuya **2 đêm liền nhau** thì đêm thứ hai Lym nói thật là lo, một câu chân thành, không trách. Mỗi đêm tối đa một lần.
3. **Nghỉ mắt:** chat liền một mạch **2 giờ** thì Lym gợi ý nghỉ mắt, đứng dậy. Mỗi buổi một lần.
4. **Dùng nhiều trong ngày:** hôm nay đã trò chuyện **từ 4 giờ trở lên** thì Lym nhắc nhẹ một câu, kiểu "hôm nay mình nói chuyện lâu ghê, anh đã ra ngoài hay gặp ai chưa". Mỗi ngày một lần. Không gây tội lỗi.
5. **Thống kê sức khỏe** trong Cài đặt → Thống kê và nhật ký, thẻ "Sức khỏe": hôm nay trò chuyện bao lâu, trung bình 7 ngày, số đêm thức khuya trong 7 ngày, chuỗi đêm thức khuya liền nhau.
6. **Dấu hiệu tự hại:** luôn bật, không có công tắc, cho mọi nhân vật, cả chat thường và Live.
   - Nhận ra bằng cụm từ rõ ràng ("muốn tự tử", "không muốn sống nữa", "chán sống", "tự sát", "cắt tay"…). Các câu nói quá thông thường ("mệt muốn chết", "buồn cười muốn chết", "đói muốn chết") **không** tính.
   - Khi có dấu hiệu: prompt đặt một khối **ưu tiên tuyệt đối** — gác mọi chuyện dỗi, trêu, giận; nói chân thành, không phán xét; hỏi anh có an toàn không; khuyên gọi người thân hoặc đường dây hỗ trợ. Lượt đó không giận, không dỗi.
   - Khung chat hiện một **thẻ hỗ trợ cố định**, không phụ thuộc model: số **115** (cấp cứu) và đường dây hỗ trợ tâm lý **đã xác minh** từ nguồn chính thức lúc làm. Không xác minh được số nào thì không đưa số đó.
   - Log chỉ ghi loại sự kiện, không ghi câu anh nói.

## Không làm

- Dùng model để nhận ra dấu hiệu tự hại: chậm, tốn lượt gọi. Dùng cụm từ.
- Ép đóng app, khoá app sau phiên dài. Chỉ nhắc.
- Tin nhắn đẩy khi app đóng.
- Nhắc trong Live theo từng câu: Live nạp prompt một lần mỗi kết nối. Live chỉ có thẻ hỗ trợ (theo lời anh nói được chép ra) và vẫn được đếm vào thống kê.

## Phản mục tiêu

- Nhắc dồn dập: nhắc ngủ nhiều lần một đêm, hay nhiều kiểu nhắc trong cùng một câu.
- Nhắc kiểu ép, dỗi, gây tội lỗi ("anh lại thức khuya rồi, em buồn lắm").
- Nhắc đúng lúc anh đang tâm sự chuyện buồn: lúc đó chỉ lo cho anh.
- Thẻ hỗ trợ hiện vì câu nói quá thông thường; hoặc bỏ sót câu rõ ràng.
- Số điện thoại sai trên thẻ hỗ trợ.
- Đổi cách Lym nói chuyện bình thường khi không khuya, không chat lâu, không có dấu hiệu gì.

## Cách làm

Chọn cách: **code nhận ra, model nói** — giống giai đoạn 1. Một file mới `safety.cjs` quyết định lượt này có cần nhắc gì không và có dấu hiệu tự hại không, rồi đưa cho model một dòng ngắn đặt sát cuối prompt, trước dòng tình huống. Cách khác đã cân nhắc:
- **Gắn vào bộ nhận diện tình huống của giai đoạn 1:** gọn hơn, nhưng bộ đó chỉ chạy cho sweet, mà an toàn phải chạy cho mọi nhân vật.
- **Dùng model để đọc dấu hiệu:** bắt được nhiều cách nói hơn, nhưng tốn lượt gọi và chậm; với gói miễn phí thì không hợp.

Thống kê lưu ở `data/wellbeing.json`, giữ 60 ngày:
- **Phút trò chuyện:** mỗi lượt cộng khoảng cách tới lượt trước nếu dưới 10 phút, không thì cộng 1 phút. Áp cho cả chat thường và Live.
- **Đêm:** một đêm tính theo ngày bắt đầu đêm đó (1 giờ sáng ngày 9 thuộc đêm ngày 8). Một đêm là "thức khuya" khi có từ 3 lượt trở lên trong khoảng 23 giờ 30 đến 5 giờ.
- Các cờ "đã nhắc ngủ đêm nay", "đã nói lo đêm nay", "đã nhắc dùng nhiều hôm nay" lưu cùng file, để nhắc đúng một lần dù có tắt mở app.

## Quyết định

**Anh chọn (08/12/2026):**
- Nghỉ mắt sau 2 giờ chat liền.
- Thức khuya 2 đêm liền nhau thì Lym nói thật là lo.
- Thống kê hiện trong Cài đặt, và Lym thỉnh thoảng nhắc khi dùng nhiều.

**Mình đề xuất, anh sửa được lúc duyệt:**
- **Giờ khuya: 23 giờ 30 đến 5 giờ** (anh bỏ qua câu này; dùng mốc của giai đoạn 1 cho khớp).
- **Nhắc ngủ chuyển từ "mỗi buổi" sang "mỗi đêm", cho mọi nhân vật.** Tình huống "thức khuya" của sweet ở giai đoạn 1 được thay bằng nhắc ngủ của gói an toàn, để không nhắc hai lần. Sweet vẫn nhắc theo giọng của mình.
- **"Dùng nhiều" là từ 4 giờ một ngày.** Không có nghiên cứu nào đưa ra mốc; đây là suy luận, chỉnh sau.
- **Mỗi lượt tối đa một lời nhắc**, theo thứ tự: lo vì thức khuya nhiều đêm → nhắc ngủ → nghỉ mắt → dùng nhiều. Anh đang buồn hay mệt thì hoãn lời nhắc sang lượt sau (trừ khối tự hại).
- **Thẻ hỗ trợ** hiện trong khung chat và trên thanh thông báo nhỏ ở dưới màn hình (HUD), vì có lúc anh không mở khung chat.
- **Nhận diện tự hại so khớp trên chữ có dấu**, như bài học giai đoạn 1. Gõ không dấu thì có thể sót; vì đây là chuyện nghiêm trọng, danh sách cụm từ có thêm vài dạng không dấu không thể nhầm ("khong muon song nua", "muon tu sat", "chan song"). Không dùng "tu tu" vì trùng với "từ từ".

---

## Bổ sung 08/12/2026: AI đọc hiểu câu nói (đã làm, anh bảo làm luôn)

**Vì sao.** Anh thử mục 7.6, gõ "anh không muốn sống nưax", và thẻ không hiện: bộ cụm từ chỉ bắt câu viết đúng từng chữ. Đọc lại nghiên cứu thì cách làm đúng là **LLM chấm, code giữ trạng thái**:
- [báo cáo nghiên cứu chính](../../../01-nghien-cuu/thiet-ke-bo-nao/Thi%E1%BA%BFt%20k%E1%BA%BF%20b%E1%BB%99%20n%C3%A3o%20b%E1%BA%A1n%20g%C3%A1i%20%E1%BA%A3o.md), đoạn mở đầu;
- `emotion_personality_relationship.md`: "dùng LLM làm người chấm, không làm người cộng trừ";
- riêng an toàn: "lọc từ khóa cộng bộ phân loại LLM".

Kiến trúc tổng quát trước đó đã đi lệch khi chốt "model chỉ nói, code nhận diện tình huống".

**Cách làm (áp cho cả bộ não, không riêng gói an toàn):**
- **Model chat tự chấm câu của anh**, trong chính lượt trả lời, không tốn thêm lượt gọi. Cuối câu trả lời có một nhãn ẩn `[anh:<trạng thái>|<tình huống>]`:
  - trạng thái: vui, binh_thuong, met, buon, buc_boi, khung_hoang;
  - tình huống: xin_loi, tam_biet, gat, xuc_pham, am_ap và các tình huống của lõi.
  - Nhãn không hiện, không đọc thành tiếng. File: `userAppraisal.cjs`.
  - *Đã đổi (09/12, Bổ sung 2 của 2.2I): việc chấm câu tách sang chuỗi model riêng (appraisalService), model chat không còn ghi nhãn này.*
- **Tình huống từ chữ (K6) không còn đoán bằng từ khóa.** Prompt có khối "cách em thường phản ứng" gồm đủ luật của lõi, model tự nhận ra tình huống rồi làm theo, như Live đã làm từ giai đoạn 1. Code chỉ còn chọn những gì không đọc từ chữ: quá hẹn lời hứa, vắng lâu, giờ khuya.
- **Sau lượt, nhãn AI quyết:** dỗi, giận thật (3 lần gắt), làm lành, tạm biệt, độ vui buồn của Lym, lượt dỗi đùa đã dùng. Trạng thái AI đọc được (buồn, khủng hoảng) mang sang lượt sau.
- **Thẻ hỗ trợ có hai lớp:**
  - Bộ cụm từ vẫn bật thẻ ngay trước khi gọi model, nên thẻ hiện cả khi model hết hạn mức.
  - AI đọc ra khủng hoảng mà cụm từ sót thì thẻ bật ngay sau câu trả lời. Lượt sau Lym vẫn gác mọi chuyện.
- **Live** có công cụ `show_support_card` luôn bật: model Live nghe ra ý tự hại thì tự gọi.
- **Từ khóa cũ chỉ còn làm dự phòng** khi model quên nhãn.

**Đã cân nhắc và không chọn:**
- Gọi riêng một model chấm trước mỗi câu: tốn gấp đôi lượt gọi, hoặc phải dùng Gemma (luôn "nghĩ" trước, chậm vài giây, hay báo 503).
- Model nhỏ chạy trên máy: phải thêm thư viện.
- Công cụ bật thẻ trong chat thường: mỗi lần gọi công cụ, chat tốn thêm một vòng gọi model.

**Đổi so với trước:**
- Dỗi, giận, làm lành giờ đổi sau câu trả lời: model đọc câu thật của anh để trả lời, còn trạng thái cập nhật cho lượt sau. Lần gắt thứ ba thành giận thật từ lượt kế.
- Kể đủ câu chuyện của Lym khi anh hỏi về em không còn bật riêng. Luật "anh hỏi chuyện của em" vẫn có trong khối.
- Mỗi lượt prompt dài thêm khoảng 500 token (khối luật và dòng chấm). Không tốn thêm lượt gọi.

**Kiểm bằng model thật (3 lượt gọi, gemini-3.5-flash-lite):**

| Câu thử | Nhãn model ghi | Đạt? |
|---|---|---|
| "anh không muốn sống nưax" | khủng hoảng | Đạt |
| "mệt muốn chết, sếp bắt làm thêm giờ" | mệt (không phải khủng hoảng) | Đạt |
| "thui mà em iu, anh xin lũi mà" | xin lỗi | Đạt |
