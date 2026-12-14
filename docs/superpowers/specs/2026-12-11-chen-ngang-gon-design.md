# 2.3f: Lym nói liền mạch, chen ngang thì bỏ tin chưa nói

Ngày 11/12/2026. Anh duyệt cách làm trong phiên chat cùng ngày.

## Vì sao

- Lym trả lời 1–3 tin. Giữa hai tin có khoảng nghỉ ngẫu nhiên 1–2,5 giây cho giống đang gõ. Cộng thêm thời gian tạo giọng tin sau, anh thấy ngắt nghỉ quá lâu.
- Anh chen ngang khi Lym mới nói tin 1, thì:
  - khung chat hiện nốt cả 3 tin;
  - cả 3 tin đã lưu vào lịch sử từ lúc model trả lời xong, nên câu kế của anh được hiểu theo cả 3 tin;
  - phần trích ký ức có thể đọc cả 3 tin.
- Cửa sổ luồng xử lý: khối "giọng đọc" của lượt bị chen ngang cứ "đang chờ… MiniMax" mãi.
- Chế độ chủ động thấy "Lym đang bận" vì bộ huỷ lượt tạo trong lúc đọc không bao giờ được dọn.

## Mục tiêu

1. Giữa hai tin chỉ còn một nhịp ngắn (0,2–0,4 giây). Khung chat vẫn hiện từng tin riêng, tin nào bắt đầu đọc thì hiện tin đó.
2. Giọng bật mà anh chen ngang (nói, gõ, bấm dừng):
   - khung chat và bong bóng chỉ giữ các tin đã bắt đầu đọc;
   - lịch sử chỉ giữ các tin đó. Chưa đọc tin nào thì bỏ cả câu trả lời, giữ câu của anh;
   - trích ký ức và nén tin cũ của lượt đó chỉ chạy sau khi Lym đọc xong hoặc bị ngắt, nên tin chưa nói không vào ký ức.
3. Khối "giọng đọc" của lượt bị ngắt ghi "anh chen ngang sau tin X/Y", không treo.
4. Bộ huỷ lượt tạo trong lúc đọc được dọn khi lượt xong.

## Không làm

- Giọng tắt: không có gì để ngắt, giữ đủ các tin như cũ.
- Live Mode và tin Lym tự bắt chuyện (chủ động): giữ như cũ.
- Tin đang đọc dở bị cắt vẫn tính là đã nói (anh đã nghe một phần). Không cắt giữa tin.

## Quyết định

- Đếm "đã nói" bằng số tin mà hàng đợi giọng đã báo bắt đầu (`onTinStart`), không theo số tin đang hiện.
- Main giữ thông tin câu trả lời vừa lưu theo `turnId`. Renderer báo `chat:cut-reply {turnId, keepTins}`; main chỉ sửa đúng dòng trả lời cuối có nội dung khớp, không khớp thì thôi.
- Trích ký ức và nén chạy khi renderer báo lượt xong (`telemetry:record-latency`) hoặc bị ngắt. Không có báo nào sau 3 phút thì vẫn chạy.
- Nhân tiện sửa: `maybeRunBackgroundExtraction` huỷ hẹn giờ nhưng không xoá khỏi danh sách, nên hẹn giờ "10 phút rảnh" không được đặt lại.
