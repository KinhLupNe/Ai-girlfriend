# Kế hoạch 2.3g: Con mắt tự quyết

Thiết kế: [`specs/2026-12-18-con-mat-tu-quyet-design.md`](../specs/2026-12-18-con-mat-tu-quyet-design.md). **Chờ anh duyệt, chưa code.**

Nhánh: `feat/con-mat-tu-quyet`, tách từ `main`.

> **Lưu ý trước khi tách nhánh:** `main` đang có thay đổi chưa commit ở `electron/main.cjs`, `electron/services/llmService.cjs`, `electron/services/sttService.cjs`, `docs/ROADMAP.md` (không phải của kế hoạch này). Hai file đầu là chỗ kế hoạch này sửa. Phải hỏi anh xử lý số thay đổi đó trước (commit, cất đi, hay mang theo), không tự ý đụng vào.

## Dựa vào đâu

| Nguồn | Dùng gì |
|---|---|
| `electron/services/decisionService.cjs` (2.2M) | Gọi Decision 1, ghép 4 câu gần nhất (`buildDecisionInput`), chỉ câu của anh, xoay key khi 401/403/429, không bao giờ ném lỗi. Thêm câu hỏi `about_screen` vào đây |
| `electron/main.cjs` (lượt chat, khoảng dòng 1985) | Chỗ bắt đầu `actionDecisionPromise`, đã có sẵn điều kiện không khách, không câu chào |
| `electron/services/llmService.cjs` (`waitActionDecision`, nhánh `payload.attachScreen` khoảng dòng 966) | Cách chờ Decision có giới hạn thời gian; chỗ chụp và kèm ảnh |
| `src/vision/screenAttachPolicy.js` (2.3e) | `wantsScreen` (luật bảo rõ), `createLiveScreenGate` (mỗi câu Live một ảnh) |
| `src/voice/turnManager.js`, `src/main.js`, `src/chat/chat.js` | Chỗ quyết kèm ảnh hiện nay, bong bóng "Đang nhìn màn hình...", dấu `[màn hình]` |
| Kiến trúc bộ não, khối 8 (`docs/bo-nao/00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md`) | Hướng "vài việc do code/Decision quyết trước khi nói, chạy song song, hạn mức riêng" |
| Ghi chú `companion_products.md` (Open-LLM-VTuber) | Lợi thế app desktop: phản ứng theo thứ trên màn hình, nhưng phải đúng ngữ cảnh |

## Các task

Mỗi task: viết test trước, chạy thấy hỏng, code, `npm test` qua, commit.

### Task 1: Luật dự phòng rộng (`screenAttachPolicy.js`)

- Thêm `looksAboutScreen(text)`: cụm từ 2.3e **hoặc** mẫu đại từ trỏ ("này", "kia", "đó", "đấy") đi với câu hỏi nhận xét ("xinh không", "đẹp không", "thế nào", "như nào", "sao", "được không", "ổn không", "hay không"…).
- Giữ `wantsScreen` như cũ (dùng khi mắt tắt).
- Test (`tests/screenAttachPolicy.test.cjs`): có — "em thấy em bé này xinh không", "em nghĩ bài viết này như nào", "cái áo kia được không"; không — "anh nhớ em", "hôm nay anh mệt quá", "em ăn cơm chưa", "dạo này em sao rồi" ("dạo này" không tính là trỏ).

### Task 2: Câu hỏi `about_screen` trong Decision (`decisionService.cjs`)

- `decideAction({ ..., askScreen = false })`: `askScreen` bật thì gửi thêm câu hỏi đóng:
  > "Câu cuối của anh có đang nói về, hỏi về, hay nhờ nhận xét một thứ anh đang xem trên màn hình máy tính (ảnh, video, bài viết, trang web, game, tin nhắn, lỗi…) không? Tâm sự, kể chuyện, hỏi han Lym, trò chuyện vui thì là không. Câu có 'này/kia/đó' trỏ vào một thứ không được nói tới trước đó thường là có."
- `parseActionDecision` trả thêm `screen: { p, look }` với `look = p >= SCREEN_THRESHOLD` (mặc định 0,35). Không hỏi thì `screen: null`.
- Phần quyết việc 2.2M giữ nguyên kết quả.
- Test (`tests/decisionService.test.cjs`, `fetch` giả): có/không có câu hỏi trong body tuỳ `askScreen`; đọc đúng xác suất; thiếu trả lời `about_screen` thì `screen: null`, phần việc vẫn đúng; ngưỡng ở biên 0,35.

### Task 3: Chế độ thường, quyết ở tiến trình chính (`main.cjs`, `llmService.cjs`)

- Payload từ giao diện có thêm `eyeOn` (mắt bật) ngoài `attachScreen` (bảo rõ / nút màn hình).
- `main.cjs`: mắt bật, không khách, không chào, `screenDecisionEnabled !== false` thì gọi `decideAction({ askScreen: true })`. Mắt bật mà `actionDecisionEnabled === false` thì vẫn gọi, chỉ hỏi `about_screen`.
- Hàm thuần mới `resolveScreenAttach({ attachScreen, eyeOn, text, decision, screenDecisionEnabled })` → `{ attach, reason }`, `reason` ∈ `bao_ro | decision_co | decision_khong | du_phong | mat_tat`:
  - `attachScreen` → kèm, không chờ.
  - mắt tắt → `wantsScreen(text)` như cũ.
  - mắt bật, `screenDecisionEnabled === false` → kèm mọi câu (hành vi 2.3e).
  - mắt bật, có Decision → theo `screen.look`.
  - mắt bật, Decision null/hết giờ → `looksAboutScreen(text)`.
- `llmService`: trước nhánh chụp ảnh, nếu cần quyết thì chờ Decision qua `waitActionDecision`, tối đa còn lại của 1,2 giây tính từ đầu lượt.
- Ghi vào cửa sổ luồng: một khối "xem màn hình" với `reason` và xác suất.
- Kèm ảnh thì gửi `ai:screen-attached { turnId }` cho giao diện.
- Test: `resolveScreenAttach` đủ 5 nhánh; dây nối (kiểu `tests/decisionWiring.test.cjs`): có khách thì không hỏi, câu chào không hỏi, mắt tắt thì body Decision không có `about_screen`.

### Task 4: Giao diện chế độ thường (`turnManager.js`, `main.js`, `chat.js`)

- `turnManager`: không tự đổi `attachScreen = eyeOn` nữa; gửi `eyeOn` riêng. Bong bóng chờ là "..." trừ khi bảo rõ.
- Nhận `ai:screen-attached` → đổi bong bóng thành "Đang nhìn màn hình..." và gắn `[màn hình]` cho câu đó trong cửa sổ chat.
- Test: `turnManager` gửi đúng `eyeOn`/`attachScreen`; câu bảo rõ vẫn hiện "Đang nhìn màn hình..." ngay.

### Task 5: Live (`screenAttachPolicy.js`, `main.js`, `main.cjs`, `preload`)

- IPC mới `vision:decide-screen { text }` → `decideAction({ askScreen: true, onlyScreen: true })` (không hỏi phần việc), trả `{ look, p }` hoặc `null`.
- `createLiveScreenGate` thêm chế độ tự quyết:
  - mắt bật, bắt đầu nói → báo "chụp sẵn" (chưa gửi);
  - chữ ghi lại khớp `wantsScreen` → gửi ngay;
  - chữ ghi lại đủ 4 từ → hỏi Decision; nói không thì hỏi lại một lần khi câu dài thêm 4 từ (tối đa 2 lần mỗi câu); có → gửi ảnh đã chụp; null → `looksAboutScreen`.
- Giữ: tối đa một ảnh mỗi câu, cách nhau 1,5 giây.
- Test gate: mắt bật mà câu "anh nhớ em" thì không gửi; "em thấy cái này sao" thì gửi một lần; Decision chậm hay null thì dùng luật dự phòng; mỗi câu chỉ hỏi Decision một lần.

> Nếu anh chọn phương án khác ở câu hỏi mở số 3 (Live giữ như 2.3e), bỏ task này.

### Task 6: Bài đo nhỏ bằng Decision thật (chỉ chạy khi anh đồng ý)

- Script `scripts/eval-screen-decision.cjs`, 24 câu tự viết (không lấy chat thật của anh), mỗi câu kèm 0–2 câu trước:
  - 12 câu **có** về màn hình, không có chữ "màn hình": "em thấy em bé này xinh không", "em nghĩ bài viết này như nào", "đoạn code này sai chỗ nào"…
  - 12 câu **không**: tâm sự, trò chuyện vui, hỏi han Lym, kể chuyện, gồm cả câu có "này" mà không trỏ ("dạo này anh bận").
- Tốn **24 lượt Decision 1** (hạn mức riêng 10.000/ngày), **0 lượt model chat**. Gặp 429 thì dừng.
- Đạt khi: bắt được ≥ 11/12 câu có, xem thừa ≤ 3/12 câu không. In xác suất từng câu để chốt ngưỡng.

### Task 7: Rà soát, tài liệu

- Agent riêng rà soát toàn nhánh; sửa lỗi nghiêm trọng và quan trọng, kèm test.
- Báo cáo `docs/bao-cao/2026-12-18-2.3g-con-mat-tu-quyet.md` theo mẫu `_MAU.md`.
- `docs/HUONG_DAN_TEST.md` mục mới 2.15, kiểu gọn như mục 6: bật mắt, gõ "anh nhớ em" → Lym không nhắc màn hình, luồng ghi "không xem"; mở ảnh em bé, gõ "em thấy em bé này xinh không" → Lym nói về em bé; tắt mắt, gõ câu đó → Lym không xem.
- Cập nhật `docs/ROADMAP.md`. Merge và push chỉ khi anh đồng ý.

## File sẽ sửa

`src/vision/screenAttachPolicy.js`, `electron/services/decisionService.cjs`, `electron/main.cjs`, `electron/services/llmService.cjs`, preload (thêm `decideScreen`, `onScreenAttached`), `src/voice/turnManager.js`, `src/main.js`, `src/chat/chat.js`, test tương ứng, `scripts/eval-screen-decision.cjs` (mới).

## Rủi ro

- Thêm câu hỏi có thể làm Decision chậm hơn 0,5 giây một chút. Hết 1,2 giây thì dùng luật dự phòng, câu trả lời không bị treo.
- Decision chỉ đọc chữ, nên câu rất mơ hồ ("ê, sao thế") có thể đoán sai. Ngưỡng thấp + luật dự phòng nghiêng về xem.
- Live: câu ngắn có thể trả lời trước khi ảnh tới (đã nêu ở câu hỏi mở 3).
