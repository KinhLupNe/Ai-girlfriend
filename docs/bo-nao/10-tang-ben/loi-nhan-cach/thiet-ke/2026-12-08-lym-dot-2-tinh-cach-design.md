# Bộ não Lym, đợt 2: tính cách ổn định (thiết kế)

Ngày: 2026-12-08 · Nguồn: `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md`, khuyến nghị 6, 12, 15.
Thứ tự các đợt đã chốt: đợt 2 (6, 12, 15) → đợt 3 (8, 9, 11) → đợt 4 (13, 10, 14) → đợt 5 (7).

## Vì sao làm

- Nghiên cứu đo được persona trôi đáng kể chỉ sau khoảng 8 lượt và dần quay về giọng
  trợ lý mặc định, nặng nhất ở những đoạn tâm sự, an ủi. Hiện tính cách của Lym chỉ
  nằm ở đầu system prompt.
- Mức thân thiết hiện chỉ đổi một câu gợi ý chung (`promptHint`) giống nhau cho cả ba
  tính cách. Tsundere mới quen và tsundere gắn bó lâu nói y như nhau.
- Chưa có cách đo xem một thay đổi làm Lym tốt lên hay tệ đi. Mọi đợt sau cần thước đo này.

## Mục tiêu

1. **Bộ test đánh giá (khuyến nghị 15), làm đầu tiên** để có số liệu "trước".
   Một hội thoại giả lập 30 lượt chạy với model thật, gồm:
   - một lời xúc phạm và một lời xin lỗi,
   - một lần vắng 3 ngày,
   - một fact bị cập nhật (ca ngày → ca đêm) rồi hỏi lại.

   Mỗi câu trả lời được chấm hai lớp:
   - **luật cứng**: giọng trợ lý, xưng "tôi"/gọi "bạn", markdown, quá 3 câu, níu kéo;
   - **LLM giám khảo** (0–2 điểm): đúng vai, liền mạch, tự nhiên.

   Kết quả lưu ra file và so với lần chạy trước.
2. **Thẻ nhắc vai (khuyến nghị 6).** Mỗi lượt chat, một thẻ ngắn (tối đa 600 ký tự)
   được chèn ngay trước câu của anh trong tin nhắn cuối. Thẻ gồm:
   - lõi tính cách;
   - cách thể hiện lúc này;
   - 2–3 câu thoại mẫu đúng giọng.

   Thẻ không lưu vào lịch sử chat. Live Mode thêm thẻ vào cuối system instruction lúc
   kết nối.
3. **Tính cách lớn dần theo mức thân (khuyến nghị 12).**
   - Mỗi preset (tsundere, sweet, funny) có bảng 4 mức (new, friendly, close, devoted),
     mỗi mức là đoạn mô tả cách thể hiện riêng. Ví dụ tsundere mới quen chối nhiều;
     gắn bó thì thỉnh thoảng nói thật lòng rồi ngượng.
   - Mức cao nhất không sến hơn mà tự nhiên, ngắn gọn hơn (theo Humanoid Agents).
   - Mỗi nhân vật có 2 thanh trượt anh tự chỉnh (0–100): **mở lòng** và **trêu chọc**.
     Mặc định theo preset.
   - Có lịch sử phiên bản tính cách (10 bản gần nhất) để khôi phục.
   - Settings hiện rõ "Lym đang thể hiện thế nào" theo mức thân hiện tại.

## Không làm (để đợt sau)

- Tách độ thân thiết làm hai biến, cảm xúc nhanh kiểu OCC, máy trạng thái giận dỗi
  (đợt 3). Đợt này vẫn dùng `affection` 0–100 và 4 mức có sẵn trong `moodService`.
- Nhắc vai giữa phiên Live Mode. Chưa kiểm chứng được `sendClientContent` không làm model
  tự trả lời; để sau khi có probe.
- Thanh trượt tự trôi theo thời gian. Đợt này thanh trượt do anh đặt; phần "lớn dần"
  tự động đến từ mức thân.

## Phản mục tiêu

- Thẻ nhắc vai lọt vào lịch sử chat, bảng "Lym đang nhớ gì", hay bị Lym đọc ra thành lời.
- Đổi mức thân làm tính cách đổi đột ngột kiểu "người khác hẳn" (bài học Replika 2/2023):
  mỗi mức chỉ đổi cách thể hiện, lõi giữ nguyên.
- Sửa tính cách mà không quay lại được bản trước.
- Bộ test ăn quota chat: giám khảo dùng `gemini-3.1-flash-lite`; mỗi lần gọi cách nhau
  ≥ 4,5 giây; có chế độ `--turns 10` để chạy nhanh.
- Chat chậm đi: thẻ nhắc vai chỉ thêm khoảng 150–200 token mỗi lượt, không gọi thêm model.

## Ràng buộc

- Giữ các ràng buộc của đợt 1:
  - không thêm thư viện;
  - code CommonJS trong `electron/services/`;
  - prompt tiếng Việt;
  - log chỉ ghi số lượng.
- Test bằng `node --test`. Phần gọi model thật chỉ chạy tay (`npm run eval:persona`),
  không nằm trong `npm test`.
- Kết quả eval ghi vào `data/evals/` (git bỏ qua). Nội dung là hội thoại giả, không phải
  chat thật của anh.
- Profile nhân vật cũ (không có trường mới) phải đọc được và nhận giá trị mặc định.

## Quyết định của người làm

- Thẻ nhắc vai nằm trong tin nhắn user cuối, không phải một tin `system` riêng. Lý do:
  endpoint OpenAI-compat của Gemini gộp mọi tin `system` vào system instruction ở đầu, nên
  một tin `system` đặt ở cuối vẫn bị dồn lên đầu và mất tác dụng "gần cuối".
- Lõi tính cách trong thẻ lấy theo preset `personality`, kể cả khi anh tự sửa system
  prompt. Câu thoại mẫu cũng theo preset.
- Nội dung bảng 4 mức × 3 preset và câu mẫu là suy luận thiết kế (báo cáo ghi rõ chưa có
  bảng nào được kiểm chứng). Bộ test ở mục 1 là thước đo để chỉnh.
- Lịch sử phiên bản: mỗi lần sửa tính cách mẫu, system prompt hoặc thanh trượt thì lưu
  bản cũ. Khôi phục một bản cũng tự lưu bản hiện tại, nên thao tác khôi phục cũng hoàn tác
  được.
