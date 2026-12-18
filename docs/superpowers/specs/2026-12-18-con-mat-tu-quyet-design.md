# 2.3g: Con mắt tự quyết, bật mắt thì Lym tự biết lúc nào cần xem màn hình

Ngày 18/12/2026. Anh nêu ý và xác nhận cách hiểu trong phiên chat cùng ngày. **Chưa duyệt kế hoạch, chưa code.**

## Vì sao

Từ 2.3e (`src/vision/screenAttachPolicy.js`), con mắt có hai chế độ:

- **Bật:** câu nào cũng kèm ảnh màn hình. Câu "anh nhớ em", "hôm nay anh mệt" cũng kèm, nên:
  - Lym hay bình luận màn hình không đúng lúc, lạc khỏi chuyện tâm sự;
  - mỗi câu tốn thêm token ảnh và chậm hơn (chụp + gửi ảnh).
- **Tắt:** chỉ kèm khi câu khớp cụm từ cố định ("nhìn màn hình", "em nhìn đây", "cái này là gì"…).

Anh muốn: **bật mắt** thì Lym tự phán đoán, giống người ngồi cạnh. Anh đang tâm sự hay trò chuyện vui với em thì không cần nhìn. Anh đang bàn thứ trên màn hình thì nhìn. Câu như "em thấy em bé này xinh không", "em nghĩ bài viết này như nào" không có chữ "màn hình", nhưng chữ "này" trỏ vào thứ anh đang xem, nên Lym phải tự hiểu. Bật mắt nghĩa là Lym **dễ xem hơn** lúc tắt, nhưng vẫn có phán đoán.

## Mục tiêu

1. **Mắt tắt:** giữ nguyên như 2.3e, chỉ xem khi anh bảo rõ.
2. **Mắt bật:** mỗi câu có một bước quyết định "câu này có nói về thứ trên màn hình không". Có thì kèm ảnh, không thì Lym trả lời như câu thường.
3. Nghiêng về **xem**: lưỡng lự thì xem. Bỏ lỡ một câu về màn hình ("em thấy cái này sao" mà Lym không nhìn) tệ hơn xem thừa một câu.
4. **Không tốn thêm lượt gọi model chat.** Câu thường ở chế độ thường đi chung lượt Decision có sẵn (2.2M). Decision 1 có hạn mức riêng 10.000 lượt/ngày, không đụng 500 lượt/ngày của 3.5 Flash Lite.
5. Cả **chế độ thường** lẫn **Live**.
6. Cửa sổ luồng xử lý ghi rõ mỗi câu: có xem màn hình không, vì sao (anh bảo rõ / Decision nói có, xác suất bao nhiêu / Decision lỗi nên dùng luật dự phòng).

## Không làm

- Không gửi ảnh cho model Decision. Nó chỉ đọc chữ (câu của anh + 4 câu gần nhất), không nhìn ảnh. Nhìn ảnh để quyết thì đắt và chậm, không đáng.
- Không đổi nút con mắt, không thêm nút mới. Mắt bật thì tự quyết, mắt tắt như cũ.
- Không đổi cách gửi ảnh vào Live (`sendClientContent` của 2.3e).
- Không đổi luật khi có khách (2.2L): câu khi có khách không kèm ảnh, không gọi Decision.
- Không làm chia sẻ màn hình liên tục trong Live, không nối nút tay cầm vào Live (việc để lại của 2.3e).

## Phản mục tiêu (dấu hiệu làm sai)

- Mắt bật mà câu "em thấy cái này sao" không được xem: quá khắt khe, ngược ý anh.
- Mắt bật mà câu "hôm nay anh buồn quá" vẫn kèm ảnh, Lym nói về màn hình: lớp quyết định vô dụng.
- Câu thường (mắt tắt, hoặc mắt bật mà câu không về màn hình) chậm hơn trước.
- Decision lỗi hoặc chậm làm lượt treo hay mất câu trả lời.

## Ràng buộc

- Gói Gemini miễn phí. Decision 1: 200 lượt/phút, 10.000 lượt/ngày, khoảng 0,5 giây/lần (đo 09/12).
- `decideAction` (2.2M) chỉ chạy khi không có khách, không phải câu chào, có chữ, và `cfg.actionDecisionEnabled !== false`.
- Ở chế độ thường, ảnh được chụp trong `llmService.streamChatTurn`, **sau** bước ghép ngữ cảnh. Decision bắt đầu từ đầu lượt (`electron/main.cjs`), nên phần lớn thời gian chờ đã trùng với lúc ghép ngữ cảnh.
- Ở Live, lời anh tới dần: lúc bắt đầu nói chưa có chữ; chữ ghi lại (`input_transcript`) tới từng mẩu. Live trả lời nhanh, ảnh tới trễ thì Lym có thể đã nói xong mà chưa thấy ảnh.

## Quyết định

| # | Quyết định | Lý do |
|---|---|---|
| Q1 | Thêm câu hỏi đóng `about_screen` vào **cùng lượt gọi** Decision của 2.2M, chỉ khi mắt bật | Không thêm lượt gọi ở chế độ thường. Mắt tắt thì lượt Decision giữ nguyên như cũ |
| Q2 | Ngưỡng xem thấp, đề xuất **0,35** (chốt sau bài đo nhỏ ở Task 6) | Mục tiêu 3: lưỡng lự thì xem |
| Q3 | Anh bảo rõ (cụm từ 2.3e hoặc nút màn hình trong cửa sổ chat) thì xem ngay, **không chờ** Decision | Câu bảo rõ không được chậm hơn bây giờ |
| Q4 | Decision lỗi, tắt, hoặc quá thời gian chờ thì dùng **luật dự phòng rộng**: cụm từ 2.3e + mẫu "… này/kia/đó" đi với câu hỏi nhận xét ("xinh không", "thế nào", "như nào", "sao", "được không", "đẹp không"…) | Không mất khả năng xem khi Decision hỏng; vẫn dễ dãi đúng ý mắt bật |
| Q5 | Chế độ thường: quyết định chuyển từ giao diện (`turnManager`) sang tiến trình chính, ngay trước lúc chụp ảnh trong `llmService`; chờ Decision tối đa **1,2 giây** tính từ đầu lượt | Decision đã chạy từ đầu lượt ở tiến trình chính; giao diện không cần biết trước |
| Q6 | Live: mắt bật thì **chụp sẵn** ảnh lúc anh bắt đầu nói (chưa gửi); khi chữ ghi lại đủ 4 từ thì gọi Decision riêng (Decision nói không thì hỏi lại một lần khi câu dài thêm 4 từ) qua IPC mới (`vision:decide-screen`), có thì gửi ảnh đã chụp | Live không đi qua `main.cjs` chat nên không có lượt Decision chung. Mỗi câu Live tốn 1 lượt Decision 1 (hạn mức riêng) |
| Q7 | Bong bóng "Đang nhìn màn hình..." và dấu `[màn hình]` trong cửa sổ chat chỉ hiện khi thật sự kèm ảnh: tiến trình chính báo lại bằng sự kiện `ai:screen-attached` | Không hiện "đang nhìn" khi Lym không nhìn |
| Q8 | Thêm khoá cấu hình `screenDecisionEnabled` (mặc định bật), chưa đưa lên Cài đặt. Tắt thì mắt bật quay về hành vi 2.3e (mọi câu đều kèm) | Có đường lui nếu anh thử thấy không hợp |

## Câu hỏi mở cho anh

1. Ngưỡng 0,35 (dễ xem) có hợp không, hay anh muốn để bài đo quyết?
2. Bài đo Task 6 chạy khoảng **24 câu qua Decision 1** (hạn mức riêng 10.000/ngày), **0 lượt model chat**. Anh đồng ý chạy không?
3. Live: chấp nhận Lym có thể thấy ảnh trễ ở câu ngắn (vì phải đợi chữ ghi lại + 0,5 giây quyết định) không? Nếu không, cách khác là mắt bật ở Live thì gửi ảnh ngay lúc bắt đầu nói như cũ, chỉ áp dụng tự quyết cho chế độ thường.
