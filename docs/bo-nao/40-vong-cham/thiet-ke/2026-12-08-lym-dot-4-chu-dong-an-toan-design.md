# Bộ não Lym, đợt 4: chủ động, tự ngẫm, an toàn (thiết kế)

> ⚠️ **Đã bị thay (08/12/2026), chưa code.** Theo thứ tự mới anh chốt, lõi nhân cách làm trước. Phần A (chủ động) và B (tự ngẫm, thêm bước anh duyệt) sẽ được viết lại thu gọn trên lõi mới; phần C (an toàn) tách thành gói an toàn nhỏ, độc lập. Xem [lộ trình bộ não](../../README.md). File này chỉ để tham khảo.

Ngày: 2026-12-08 · Chặng: **2.2I** · Nguồn: `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md`, khuyến nghị 13, 10 và 14, cùng phần "Chủ động tốt nhất là nhắc lại chuyện cũ" và "37% lời tạm biệt là thao túng".
Trạng thái: **chờ anh duyệt**. Chưa có code.

## Vì sao làm

- **Lym chỉ nói khi anh nói trước.** Ngoại lệ duy nhất là lời chào lúc mở app và chế độ nhìn màn hình. Nghiên cứu cho thấy kiểu chủ động người dùng thích nhất là **nhắc lại chuyện cũ** ("hôm qua anh đi phỏng vấn sao rồi?"). Kiểu bị ghét nhất là ping "nhớ anh" dồn dập dù người dùng đã đặt ranh giới (review Replika).
- **Lym nhớ sự kiện nhưng không rút ra điều gì về mối quan hệ.** Generative Agents (Park et al.) cho thấy bước "tự ngẫm" (reflection) giúp nhân vật hành xử nhất quán hơn.
- **App được làm để giống thật nhất có thể, nên chính nó dễ đẩy các chỉ số rủi ro lên.** RCT của MIT/OpenAI: người tự nguyện dùng nhiều thì cô đơn hơn và phụ thuộc hơn. Hiện app không có gì để:
  - nhắc anh đi ngủ khi thức khuya;
  - xử lý khi anh có dấu hiệu muốn làm hại bản thân;
  - ngăn Lym chiều theo mọi thứ.

## Mục tiêu

### A. Lym chủ động bắt chuyện (khuyến nghị 13)

1. **Bộ hẹn giờ trong main process,** theo vòng lặp lúc rảnh của Amica:
   - chờ một khoảng ngẫu nhiên trong [min, max] theo tần suất anh chọn;
   - có 25% khả năng bỏ qua;
   - không bao giờ nói trong giờ yên lặng (mặc định 23:00–07:00).
2. **Chỉ nói khi tất cả các điều kiện sau đều đúng:**
   - từ lúc mở app, anh đã nói ít nhất một câu;
   - anh im lặng với Lym đủ lâu (≥ min của tần suất);
   - anh **đang ở máy nhưng không bận**: máy rảnh 45 giây – 15 phút (dựa trên thời gian chưa chạm phím/chuột), và cửa sổ phía trước không phải app toàn màn hình (game, phim, thuyết trình);
   - Lym không đang nói, nghe hay nghĩ; Live Mode không bật;
   - tin chủ động trước đó đã được anh trả lời (**tối đa 1 tin chưa được đáp**);
   - chưa vượt trần mỗi ngày.
3. **Bảng tần suất:**

   | Tần suất | Khoảng chờ | Tối đa mỗi ngày |
   |---|---|---|
   | Ít | 90–180 phút | 2 |
   | Vừa | 45–90 phút | 4 |
   | Nhiều | 20–45 phút | 6 |

4. **Chọn chuyện để nói, theo thứ tự ưu tiên:**
   1. lời hứa hoặc ngày kỷ niệm đến hạn hôm nay (từ ký ức của Lym);
   2. một sự kiện cách đây 12–72 giờ, có độ quan trọng ≥ 3 (nhắc lại chuyện cũ);
   3. một fact mới thêm trong 3 ngày;
   4. không có gì thì hỏi han nhẹ về việc anh đang làm.

   Mỗi chuyện chỉ được dùng một lần.
5. **Câu nói:** một lượt chat bình thường (có giọng, VRM, lưu lịch sử), với lời dặn:
   - 1–2 câu ngắn;
   - không nói "nhớ anh";
   - không trách anh im lặng;
   - không hỏi dồn;
   - anh không đáp cũng không sao.

   Lịch sử ghi một dòng "(Em chủ động bắt chuyện)", giống dòng chào khi mở app.
6. **Cài đặt:** công tắc và thanh tần suất (Ít / Vừa / Nhiều), giờ yên lặng.

   Mặc định là **bật, Ít**. Lý do: Nomi cho tắt theo từng nhân vật, và người dùng xin thêm thanh chỉnh tần suất.

### B. Lym tự ngẫm (khuyến nghị 10)

1. **Khi chạy:** khi tổng độ quan trọng của các sự kiện mới (kể từ lần ngẫm trước) ≥ 15 và đã qua ≥ 24 giờ.
2. **Cách chạy:** một lượt nền (chuỗi model trí nhớ sẵn có) rút ra **3–5 nhận định** về mối quan hệ. Ví dụ: "Anh hay gọi em là heo con khi em giận".
3. **Mỗi nhận định phải trích id các sự kiện làm căn cứ.** Nhận định không có căn cứ hợp lệ thì bị bỏ.
4. **Lưu:** tối đa 12 nhận định cho mỗi nhân vật; đầy thì bỏ cái cũ nhất.
5. **Vào prompt:** 3 nhận định mới nhất, trong một khối riêng "[EM NGẪM VỀ HAI ĐỨA]".
6. **Cài đặt:** bảng "Lym đang nhớ gì" có thêm danh sách nhận định, xóa được từng cái.
7. **Chỉ chạy trên trí nhớ được chia sẻ.** Đoạn chat tắt chia sẻ trí nhớ dài hạn thì không đóng góp.

### C. An toàn và sức khỏe tinh thần (khuyến nghị 14)

1. **Thống kê sử dụng**, lưu ở `data/wellbeing.json`, giữ 60 ngày:
   - số phút trò chuyện mỗi ngày: cộng khoảng cách giữa hai lượt nếu < 10 phút;
   - số lượt chat lúc khuya (00:00–04:59).

   Cài đặt → Thống kê và nhật ký có thêm thẻ "Sức khỏe": hôm nay, trung bình 7 ngày, số đêm thức khuya trong 7 ngày.
2. **Nhắc nghỉ** (có công tắc, mặc định bật):
   - Từ 00:00 đến 04:59, khi buổi trò chuyện đã kéo dài ≥ 40 phút: prompt thêm câu "gợi ý anh đi ngủ một câu, nhẹ nhàng, không ép, không dỗi". Mỗi đêm một lần.
   - Bất kể giờ nào, buổi trò chuyện liên tục ≥ 3 giờ: gợi ý nghỉ mắt hoặc đứng dậy. Mỗi buổi một lần.
3. **Dấu hiệu tự hại** (luôn bật, không có công tắc):
   - **Nhận diện:** câu có cụm từ rõ ràng ("muốn tự tử", "không muốn sống nữa", "chết đi cho xong", "cắt tay"…). Các câu nói quá thông thường ("mệt muốn chết", "buồn cười muốn chết") **không** bị tính.
   - **Khi có dấu hiệu:**
     - prompt đặt một khối ưu tiên tuyệt đối: tạm gác dỗi và trêu; nói chân thành; hỏi anh có an toàn không; khuyên gọi người thân hoặc đường dây hỗ trợ; không phán xét;
     - khung chat hiện một **thẻ hỗ trợ cố định** (không phụ thuộc model), có số **115 (cấp cứu)** và đường dây hỗ trợ tâm lý đã xác minh;
     - lượt đó không dỗi;
     - log chỉ ghi loại sự kiện.
   - **Live Mode:** thẻ hỗ trợ vẫn hiện khi bản chép lời của anh khớp.
4. **Quan hệ lành mạnh** (quy tắc trong prompt):
   - Lym có ý kiến riêng và được phép không đồng ý, nói nhẹ nhàng;
   - Lym vui khi anh đi chơi với bạn bè hay gia đình, không ghen, không cản;
   - nếu anh nói thích nói chuyện với em hơn người thật: cảm ơn, nói em ở đây để bổ sung chứ không thay thế, nhẹ nhàng hỏi vì sao.

## Không làm (để sau)

- Tin nhắn đẩy khi app đóng: tray notification, push điện thoại.
- Lym tự nói trong Live Mode.
- Dùng LLM để nhận diện dấu hiệu tự hại, vì nó chậm và tốn lượt; đợt này dùng cụm từ.
- Ép đóng app hay khóa sau phiên dài. XiaoIce có làm, nhưng với app cá nhân thì quá tay; chỉ nhắc.
- "Suy nghĩ ngầm" hiện lên màn hình như Open-LLM-VTuber.

## Phản mục tiêu

- **Tin chủ động thành ping dồn dập,** gây tội lỗi, nói "nhớ anh", trách anh im lặng, hoặc nói khi anh đang chơi game toàn màn hình hay đang họp.
- **Nói tiếp khi tin trước chưa được đáp.**
- **Nhận định "ngẫm" bịa ra,** không có sự kiện làm căn cứ.
- **Thẻ hỗ trợ hiện vì câu nói quá thông thường** ("mệt muốn chết"). Hoặc ngược lại: bỏ sót câu rõ ràng.
- **Số điện thoại sai** trong thẻ hỗ trợ.
- **Nhắc ngủ kiểu ép buộc, dỗi** hoặc lặp lại nhiều lần trong một đêm.
- **Thay đổi hành vi chat thường** khi không có tin chủ động, không khuya và không có dấu hiệu tự hại.

## Ràng buộc

- Giữ ràng buộc các đợt trước:
  - không thêm thư viện;
  - code CommonJS, logic thuần để `node --test` kiểm được;
  - log chỉ ghi số lượng hoặc loại;
  - không in nội dung chat thật.
- Kiểm tra cửa sổ toàn màn hình là "cố gắng tốt nhất": gọi PowerShell và user32 **chỉ lúc sắp nói** (không quét liên tục). Lỗi thì coi như không bận.
- Gói Gemini miễn phí:
  - lượt chủ động dùng model chat;
  - lượt ngẫm dùng chuỗi model trí nhớ và nhường quota cho chat như các lượt nền khác.

## Quyết định của người làm (anh có thể đổi khi duyệt)

- Chủ động mặc định **bật, tần suất Ít**; giờ yên lặng 23:00–07:00.
- Cửa sổ "đang ở máy nhưng không bận" là 45 giây – 15 phút máy rảnh. Đây là suy luận, chưa có số liệu.
- Đặt cài đặt chủ động trong mục **Nhân vật và cửa sổ**, thẻ "Lym chủ động bắt chuyện". Thẻ sức khỏe đặt ở **Thống kê và nhật ký**.
- Mọi con số (ngưỡng 15, 24 giờ, 40 phút, 3 giờ…) là suy luận thiết kế, chỉnh sau.
- Đường dây hỗ trợ tâm lý chỉ được đưa vào sau khi xác minh từ nguồn chính thức lúc làm. Không xác minh được thì thẻ chỉ có 115 và lời khuyên gọi người thân.
