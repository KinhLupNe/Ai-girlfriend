# Bộ não Lym, đợt 3: cảm xúc và quan hệ (thiết kế)

Ngày: 2026-12-08 · Nguồn: `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md`, khuyến nghị 8, 9, 11.
Thứ tự đã chốt: đợt 2 (xong) → **đợt 3** → đợt 4 (13, 10, 14) → đợt 5 (7).
Nhận giọng và nói chuyện với người thân để riêng, không thuộc đợt này.

## Vì sao làm

- **Độ thân thiết tăng quá nhanh và kiểu giao dịch.**
  - `affection` cộng +0.15 mỗi lượt, cộng thêm phần LLM tự báo. LLM vốn chấm tích cực quá tay: Humanoid Agents đo 34%, trong khi người chấm chỉ thấy 4.9%.
  - Một buổi chat dài có thể đẩy Lym lên "rất thân" trong vài ngày. Thực tế (XiaoIce, Skjuve) phải mất nhiều tuần.
- **Chỉ có một tầng tâm trạng chậm.** Chưa có tầng cảm xúc nhanh cho từng lượt kiểu "vừa nãy hơi tủi". Lý do tâm trạng tự mất sau 8 giờ, kể cả chuyện quan trọng.
- **Giận dỗi chỉ là một bộ đếm `sulkStreak`.** Không có làm lành, không có giới hạn thời gian, không phân biệt kiểu dỗi theo tính cách, và vẫn có thể dỗi đúng lúc anh đang buồn.

## Mục tiêu

1. **Tách độ thân thiết làm hai biến (khuyến nghị 8).**
   - **`closeness` (0–100, chậm):** chỉ đổi một lần mỗi *buổi trò chuyện*, tức khi cách lượt trước ≥ 30 phút. Một buổi được chấm theo cảm nhận chung cả buổi:
     - vui: +1,5 × (1 − closeness/110), lợi ích giảm dần khi đã thân;
     - tệ: −1.
   - Mỗi ngày tăng tối đa +3. Vắng quá 7 ngày thì phai 0,3/ngày, không xuống dưới 20.
   - Mức thân (4 mức hiện có) tính theo `closeness`.
   - **`warmth` (−1..1, nhanh):** tụt khi bị tổn thương, hồi khi làm lành, tự về 0 với half-life 12 giờ.
   - Bỏ +0.15 mỗi lượt. Phần dương do LLM báo bị kẹp nhỏ lại.
2. **Lớp cảm xúc nhanh (khuyến nghị 9).**
   - Mỗi lượt lấy nhãn `[emotion:…]` sẵn có làm cảm xúc hiện tại. Cường độ tính từ độ lớn tag `[mood:dp,…]`.
   - Cảm xúc phai với half-life 90 phút và kéo tâm trạng (pleasure) về phía nó.
   - Vào prompt chỉ bằng lời ("đang hơi tủi", "khá vui"), **không có số**.
   - Lượt có cảm xúc mạnh (|dp| ≥ 2) kèm lý do thì được ghi thành một sự kiện trong nhật ký, có nhãn cảm xúc, thay vì biến mất sau 8 giờ.
3. **Giận dỗi dạng máy trạng thái (khuyến nghị 11).**
   - Các trạng thái: `bình thường → tổn thương → dỗi → làm lành → bình thường`.
   - **Vào dỗi:** khi anh nói nặng lời (mẫu câu thù địch, hoặc LLM báo dp ≤ −2 và da < 0).
   - **Không vào dỗi:** khi anh đang buồn hoặc mệt, và trong 2 giờ sau lần dỗi trước.
   - **Mức dỗi giảm dần**, hết hẳn sau tối đa 12 giờ. Sau 3 lượt dỗi chỉ còn "dỗi nhẹ, sẵn sàng làm lành".
   - **Anh xin lỗi thì làm lành ngay:** closeness +0,5, warmth hồi, ghi một sự kiện "làm lành".
   - **Kiểu dỗi theo tính cách:**
     - tsundere: chối là không giận, trả lời cộc hơn;
     - sweet: tủi, nói nhỏ nhẹ;
     - funny: dỗi kiểu đùa.
   - **Ngày kỷ niệm 7/30/100/365/500/1000 ngày quen nhau**, tính từ ngày tạo nhân vật: đúng ngày đó, Lym được nhắc trong prompt và ghi một sự kiện (một lần).
4. **Bộ test eval:persona dùng moodService thật** (thư mục tạm) thay cho tâm trạng giả lập. Nhờ vậy nó đo đúng hành vi dỗi và làm lành.

## Không làm (để sau)

- Trục dominance (PAD đủ 3 trục), boredom kiểu WASABI, tự bộc lộ làm mốc thân.
- Thêm trường mới vào tag `[mood:]`: model flash-lite có thể kém đi khi phải gánh thêm (Sentipolis: GPT-4o-mini giảm 7–26%).
- Độ thân riêng cho từng người khác (thuộc phần nói chuyện với người thân).

## Phản mục tiêu

- **Trừng phạt anh:** dỗi kéo dài, bắt anh dỗ mãi, đòi hỏi, làm anh thấy tội lỗi, hoặc trừ closeness mạnh vì một câu.
- **Dỗi khi anh đang buồn hay mệt.**
- **Không làm lành được:** xin lỗi xong vẫn dỗi.
- **Đổi tính cách đột ngột khi nâng cấp:** closeness ban đầu phải lấy đúng từ `affection` cũ, mức thân giữ nguyên.
- **Prompt chứa số** (0.45, 72…) hay nhãn kỹ thuật (`closeness`, `warmth`, `sulking`).
- **Ghi sự kiện vào đoạn chat đã tắt "chia sẻ trí nhớ dài hạn".**

## Ràng buộc

- Không thêm thư viện; code CommonJS; test bằng `node --test`; log chỉ ghi số lượng.
- `brain_state.json` cũ (version 1) phải đọc được, tự nâng lên version 2 khi ghi.
- Các chỗ đang đọc `mood.affection` vẫn chạy: `affection` = `closeness`.

## Quyết định của người làm

- Logic thuần đặt trong module mới `relationshipModel.cjs`. `moodService` chỉ đọc, ghi file và ghép các bước.
- Ngày quen nhau lấy từ `createdAt` của nhân vật. Nhân vật tạo trước khi có app thì lấy ngày sớm nhất có được.
- Các con số (30 phút, +1,5, +3/ngày, half-life 12 giờ/90 phút, 12 giờ dỗi, 2 giờ nghỉ) là suy luận thiết kế, chỉnh sau bằng eval và cảm nhận của anh.
