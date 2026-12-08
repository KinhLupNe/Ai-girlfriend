# Nâng cấp bộ não Lym: 5 bước đầu (thiết kế)

Ngày: 2026-12-08 · Nguồn: `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md`, khuyến nghị 1–5.

## Vì sao làm

Model rẻ (`gemini-3.5-flash-lite`) phải làm mọi thứ trong một lượt: nhập vai, gắn tag cảm xúc, tự ghi nhớ. Kết quả là trí nhớ rất nghèo: 131 lượt chat chỉ được 4 fact. Còn mấy vấn đề nữa:

- Fact đã ghim vẫn có thể bị xóa khi vượt 80 fact.
- Lym không nhớ gì về chính mình (lời hứa, biệt danh, kỷ niệm).
- Anh không nhìn thấy Lym đang nhớ gì.
- Prompt hiện tại có thể khiến Lym níu kéo khi anh chào tạm biệt.

## Mục tiêu

1. **Trích fact bằng một lượt nền riêng, kiểu Mem0.** Lượt này trả về thao tác ADD/UPDATE/DELETE/NOOP theo id. Tag `[memory:]` chỉ còn là gợi ý.
2. **Fact đã ghim không bao giờ bị xóa tự động.** Khi đầy chỉ loại bớt fact thường, ưu tiên bỏ mục ít quan trọng và cũ.
3. **Kho ký ức của chính Lym.** Gồm lời hứa, quan điểm, biệt danh, chuyện riêng, thói quen chung và ngày kỷ niệm (luôn lưu ngày tuyệt đối). Kèm hai khối:
   - "Bản thân em": chỉ đọc, chính là prompt tính cách.
   - "Lym hiện tại": sửa được, tối đa 600 ký tự.
4. **Bảng "Lym đang nhớ gì"** trong Settings → Trí nhớ:
   - Xem và sửa fact cùng ký ức của Lym.
   - Biết mục nào đã được dùng trong câu trả lời gần nhất.
   - Xem lần quét nền gần nhất: lúc nào, bao nhiêu thao tác, thay đổi gì.
5. **Quy tắc tạm biệt và nhớ nhung**:
   - Anh chào thì Lym đáp ngay, ấm áp, không níu kéo, không gây tội lỗi.
   - Chỉ nói "nhớ anh" khi anh quay lại.
   - Dỗi có giới hạn.
   - Có test hồi quy.

## Không làm (để đợt sau)

- Embedding hoặc vector search. Vẫn dùng khớp từ khóa hiện có.
- Đồ thị thời gian kiểu Zep.
- Reflection.
- Mô hình cảm xúc OCC.
- Tin nhắn chủ động.

## Phản mục tiêu (xảy ra là coi như hỏng)

- Lượt nền tự xóa hoặc sửa fact đã ghim, hay mục anh tự thêm tay.
- Đoạn chat đã tắt "chia sẻ trí nhớ dài hạn" vẫn bị ghi fact.
- Chat chậm đi. Lượt nền phải chạy sau khi đã trả lời xong, không chặn luồng chat.
- Lym nói kiểu "đừng đi", "anh bỏ em à", hoặc hỏi dồn để giữ anh lại khi anh chào tạm biệt.
- Mất dữ liệu cũ: `memory.json` có sẵn phải đọc được và giữ nguyên.

## Ràng buộc

- Không thêm thư viện. Test bằng `node --test` có sẵn trong Node.
- Code là CommonJS `.cjs` trong `electron/services/`. Prompt viết bằng tiếng Việt.
- Log và telemetry chỉ ghi số lượng, không ghi nội dung ký ức.
- Anh đang dùng gói free của Gemini API:
  - `gemini-3.5-flash-lite`: 15 RPM, 500 RPD. Ngày 07/12 có 217 lần gọi LLM, trong đó 103 lần phải thử lại hoặc fallback.
  - `gemini-3.1-flash-lite`: 15 RPM, 500 RPD, quota riêng.
  - `gemma-4-31b-it` và `gemma-4-26b-a4b-it`: 30 RPM, 14.4K RPD, nhưng chỉ 16K TPM.
  - Live: không giới hạn RPD.

## Định tuyến model (bổ sung 2026-12-08, Task 0)

Mục tiêu: lượt nền không bao giờ ăn quota của chat, và chat không phí request vào một model đang bị chặn.

- **Chat:**
  - Model chính là `gemini-3.5-flash-lite`.
  - Bật fallback sang `gemini-3.1-flash-lite` (cấu hình có sẵn `llmFallback*`).
- **Lượt nền** (trích fact, nén, "Lym hiện tại") đi theo chuỗi `memoryModelChain`, mặc định `['gemma-4-31b-it', 'gemma-4-26b-a4b-it', 'gemini-3.1-flash-lite']`.
  - Model chat chính không bao giờ nằm trong chuỗi này.
  - Hết chuỗi mà vẫn không gọi được thì hoãn: giữ con trỏ, thử lại sau 5 phút.
- **Gemma:** gộp system prompt vào đầu tin user đầu tiên. Ngày 08/12 đã thử nhưng Gemma trả 503 (quá tải) nên chưa biết nó có nhận system role hay không; gộp sẵn thì chạy được trong cả hai trường hợp.
  - Input gửi đi tối đa khoảng 6000 token. Nếu dài hơn thì cắt bớt các tin cũ nhất trong đoạn chat.
- **Gặp lỗi 429 hoặc 503:**
  - Đánh dấu model đó đang "nghỉ" (cooldown): 60 giây cho lỗi theo phút hoặc 503; đến 0h giờ Pacific cho lỗi hết quota ngày.
  - Nếu có model dự phòng thì chuyển sang ngay, không thử lại đúng model đó.
  - Model đang nghỉ thì bị bỏ qua luôn, không tốn request.
- **Bộ đếm theo model:** đếm số request trong 60 giây gần nhất.
  - Lượt nền chỉ được gọi một model khi còn chừa ít nhất 3 suất RPM.
  - Chat không bao giờ phải chờ lượt nền.
- **Vision** chủ động 90 giây: nên chuyển sang `gemma-4-26b-a4b-it` bằng ô "model riêng cho vision" đã có sẵn. Đây là bước anh tự thử, không đổi code.

## Các cách đã cân nhắc

| Cách | Đánh đổi | Chọn? |
|---|---|---|
| A. Lượt trích fact riêng, nhẹ, chạy sau mỗi vài lượt và khi kết thúc phiên. Lượt nén cũ (16 tin) chỉ còn làm tóm tắt + nhật ký + "Lym hiện tại" | Thêm khoảng 1 lần gọi LLM rẻ cho mỗi 3 lượt. Nhớ nhanh, mỗi loại dữ liệu chỉ có một nơi ghi | **Chọn** |
| B. Nhét thêm việc trích fact vào lượt nén 16 tin hiện có | Không tốn thêm lần gọi, nhưng phải 8 lượt mới nhớ, và một prompt quá nhiều việc khiến model rẻ làm kém | Không |
| C. Giữ tag `[memory]`, thêm bước kiểm tra trùng | Rẻ nhất, nhưng không sửa được gốc vấn đề (model đang nhập vai thì quên ghi nhớ) | Không |

## Các quyết định chính (đều là quyết định của tôi, anh sửa được)

- **Kích hoạt lượt trích.** Chạy khi có một trong các điều kiện:
  - có gợi ý `[memory]` đang chờ;
  - đã có ít nhất 3 tin của anh chưa trích;
  - anh chào tạm biệt;
  - phiên im lặng 10 phút và còn ít nhất 1 tin chưa trích.

  Áp dụng cho cả chế độ Live.
- **Con trỏ trích** là `extractedUntilTs`, lưu trong file conversation. Không dùng chỉ số tin, vì danh sách tin bị cắt ở 200.
- **Fact đưa vào lượt trích:** mọi fact đã ghim, cộng 10 fact liên quan nhất. Mỗi fact được gán id ngắn `f1..fN` để model không phải chép id dài. Code ánh xạ id ngắn về id thật.
- **Lượt nén 16 tin bỏ `fact_ops`.** Fact chỉ có một nơi ghi duy nhất là lượt trích. Lượt nén thêm việc viết lại "Lym hiện tại".
- **DELETE vẫn xóa thật**, nhưng nội dung cũ được ghi vào `memory_log.json` (giữ 30 lần chạy gần nhất). Nhờ vậy bảng trí nhớ cho anh thấy đã đổi gì.
- **Fact thêm tay** (`source: 'user'`) và fact đã ghim được bảo vệ: lượt nền không được UPDATE hay DELETE.
- **Giới hạn số lượng:**
  - Tối đa 30 fact ghim. Vượt thì nút Ghim báo lỗi.
  - Fact thường bị cắt để tổng không quá 80, bỏ theo thứ tự (quan trọng thấp trước, rồi cũ trước).
- **Kho ký ức của Lym:**
  - Lưu ở `data/characters/<id>/self_memory.json`, tối đa 60 mục.
  - Ngày kỷ niệm và mục đã ghim không bị cắt.
  - Ngày luôn theo dạng `YYYY-MM-DD`, sai định dạng thì để trống.
- **Thao tác fact theo id** thay cho chỉ số, cả ở IPC lẫn giao diện.
- **"Dùng trong câu trả lời gần nhất":** khi lắp prompt thì ghi lại các id đã dùng vào bộ nhớ RAM của tiến trình main, không ghi đĩa, rồi gửi kèm `memory:get`.
- **Phát hiện lời tạm biệt** bằng regex tiếng Việt trong `moodService`. Khi gặp lời tạm biệt:
  - prompt thêm dòng nhắc;
  - affection không bị trừ;
  - lượt trích chạy ngay.
- **Giới hạn dỗi:** `sulkStreak` tăng mỗi khi Lym trả lời với cảm xúc angry hoặc sad. Từ 2 trở lên thì prompt nhắc Lym dịu lại.
- **Test:**
  - Test đơn vị chạy bằng `npm test`.
  - Script đánh giá với LLM thật (`scripts/eval-goodbye.cjs`) chạy tay vì cần API key.

## Để người làm tự quyết

- Câu chữ cụ thể trong giao diện, CSS.
- Thứ tự các nút trong bảng.
- Cách viết regex nội bộ, miễn là qua được các ca test trong kế hoạch.
