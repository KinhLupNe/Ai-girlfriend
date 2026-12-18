# Kế hoạch 2.3h: Live Duplex

Thiết kế: [`specs/2026-12-18-live-duplex-design.md`](../specs/2026-12-18-live-duplex-design.md). **Anh duyệt 18/12/2026.** **Code xong 18/12 (Task 1–7), [báo cáo](../../bao-cao/2026-12-18-2.3h-live-duplex.md).**

Nhánh: `feat/live-duplex`, tách từ `main`. Lưu ý: nhánh `feat/con-mat-tu-quyet` (2.3g) chưa merge. Hai nhánh cùng sửa `src/main.js` (đoạn Live) và `electron/main.cjs`. Nên merge 2.3g trước khi bắt đầu Task 6 để khỏi đụng nhau; nếu chưa merge thì Task 6 viết sao cho sau này ghép tay ít nhất.

## Dựa vào đâu

| Nguồn | Dùng gì |
|---|---|
| Nghiên cứu `specs/2026-12-18-nghien-cuu-gemini-live-duplex.md` và tài liệu Google (Duplex, Live Interactions) | Giao thức, hạn mức, hướng dẫn khử vọng, hàng đợi nông |
| Code SDK `node_modules/@google/genai` 3.7.0 (`index.cjs`) | `ai.interactions.connect(id, { transport })` qua WebSocket ở Node gửi `x-goog-api-key`. Tin đầu: `{ event_type: "interaction.connect", id }`. Có `interaction.requires_reconnection`: SDK đánh dấu, app tự nối lại. Server có thể gửi `{ events: [...] }` gộp |
| `electron/services/liveService.cjs` | Dùng lại: `buildLiveSystemInstruction`, `liveContextTurns`, `liveToolSchemas`, `buildLiveToolsHint`, `handleInputTranscript` (thẻ hỗ trợ), `appraiseLiveTurn`, `createLiveTraceTracker`, `_persistTurnTranscripts`, `_executeToolCallsAsync`, `liveModelId` |
| `src/voice/liveAudioClient.js` | Mic 16 kHz, khử vọng đã bật, tuỳ chọn `vadGateEnabled`, phát PCM 24 kHz, nhép miệng |
| `electron/services/screenService.cjs` | `desktopCapturer` + `toJPEG`, thêm hàm chụp cho luồng hình |
| `src/main.js` (Live), `electron/main.cjs` (IPC `live:*`, chặn Live khi có khách), `electron/preload.cjs` | Nối dịch vụ mới vào đường Live có sẵn |
| Báo cáo 2.3 Live, 2.3e con mắt, 2.3c cửa sổ luồng | Cách lưu lời thoại, gửi màn hình, ghi luồng |

## Các task

Mỗi task: viết test trước, chạy thấy hỏng, code, `npm test` qua, commit. Test không gọi mạng.

### Task 1: Đo giao thức thật (script riêng, không đụng app) ✅

Xong 18/12, 4 phiên. Kết quả: [`specs/2026-12-18-duplex-mau-su-kien.md`](../specs/2026-12-18-duplex-mau-su-kien.md). Đổi thiết kế: Q3 (lịch sử dạng bước), Q8 (giọng `vi-vn-assistant-8`, `speech_config` dạng mảng), Q11 (bản đầu không có công cụ). Anh chốt thêm: **nút DUPLEX riêng**.

- `scripts/probe-live-duplex.cjs`: tạo phiên Duplex bằng SDK, nối WebSocket, gửi:
  - `system_instruction` tiếng Việt: "chào anh trước, rồi tả màn hình";
  - tiếng câm liên tục;
  - 3 khung màn hình.
  Rồi đóng bằng `interaction.complete`.
- Ghi lại (bỏ key, bỏ dữ liệu âm thanh) vào `docs/superpowers/specs/2026-12-18-duplex-mau-su-kien.md`:
  - JSON mẫu từng loại sự kiện;
  - trường giọng và ngôn ngữ nào được nhận;
  - `input_mode: "silent"` có chạy không;
  - gói miễn phí có mở được không;
  - độ trễ tới tiếng đầu tiên.
- Đo cả phiên không gửi hình (chỉ tiếng) để chắc luồng hình là tuỳ chọn.
- Thử thêm một lần: phiên có một công cụ giả ("xem giờ") để thấy `function_call` / `function_result`.
- **Tốn 2–3 trong 5 phiên/ngày.** Gặp 429 thì dừng.
- Kết quả có thể làm đổi Q3, Q8. Nếu đổi thì cập nhật thiết kế và báo anh trước khi làm tiếp.

### Task 2: Giao thức thuần (`electron/services/duplexProtocol.cjs`)

- `buildDuplexCreateParams({ cfg, systemInstruction, history, tools })` → `{ model: "gemini-live-duplex-1", store: false, system_instruction, generation_config: { thinking_level, speech_config: [{ voice, language: "vi-VN" }] }, input: [bước user_input/model_output], input_mode: "silent" }`. `tools` chỉ thêm khi cờ `liveDuplexTools` bật (mặc định tắt).
- `historySteps(recentMessages)` → 8 tin gần nhất thành bước `user_input` / `model_output` (chỉ tin của anh, như 2.2L).
- `toDuplexTools(openAiSchemas)` → `{ type: "function", name, description, parameters }`.
- `readDuplexEvent(evt, transcriptSources)` → sự kiện nội bộ: `audio`, `transcript` (nguồn lấy từ `output.transcript.start` theo `transcript_id`, chữ, chốt), `transcript_end`, `speaking` (`status_update` in_progress/idle), `usage`, `reconnect`, `error`, `done`. Bỏ qua `step.*`. Mẫu thật lấy từ Task 1.
- `createTurnAssembler()` gom bản chốt thành lượt theo Q5: câu đệm dưới 3 từ không lưu riêng; câu của anh từ 4 từ mới đánh dấu cần chấm câu, tối đa 1 lần mỗi 20 giây.
- Test: tham số đúng hình (có `store: false`, không có `minimal`); công cụ đổi đúng; mỗi loại sự kiện đọc đúng theo mẫu Task 1; gom lượt (anh nói → Lym đáp → anh nói tiếp; câu đệm; Lym tự lên tiếng không có câu của anh trước; bản nháp bị bỏ).

### Task 3: Dịch vụ phiên (`electron/services/liveDuplexService.cjs`)

- Lớp `DuplexSessionManager`, cùng giao diện `liveService` (Q1).
- `connect`: tạo phiên bằng `ai.interactions.create`, rồi `ai.interactions.connect(id, { transport: "websocket" })`, chạy vòng `session.receive()`, phát sự kiện giống `liveService`:
  - `audio`;
  - `input_transcript` / `output_transcript` (cộng dồn trong một lượt);
  - `user_turn`;
  - `status`;
  - sự kiện công cụ.
- **Giữ tiếng liên tục (Q4):** đồng hồ 100 ms; quá 200 ms không có gói mic thì gửi gói câm 3.200 byte.
- **Nối lại:** gặp `requires_reconnection` rồi đóng mã 1000 → `connect` lại cùng `id`, tối đa 3 lần. Lỗi khác → báo trạng thái lỗi.
- **Công cụ (Q11):** bản đầu không khai báo. Nếu cờ `liveDuplexTools` bật và có `function_call` thì chạy như `liveService`, gửi `function_result`; kết quả của phiên cũ thì bỏ.
- **Lưu lời thoại:** theo bộ gom Task 2, dùng lại đường lưu, chấm câu, thẻ hỗ trợ, cửa sổ luồng của `liveService`. Phần chung tách thành hàm dùng chung nếu cần, không chép.
- `disconnect`: dừng đồng hồ, `session.complete()`.
- Test với SDK giả (không mạng):
  - tạo rồi nối đúng thứ tự, không có key thì báo lỗi;
  - im 1 giây thì có ít nhất 5 gói câm;
  - có gói mic thì không chèn câm;
  - nối lại đúng một lần với cùng `id`;
  - công cụ trả `function_result` đúng `call_id`;
  - 429 báo lời dễ hiểu, không tự thử lại;
  - ngắt kết nối dừng mọi đồng hồ.

### Task 4: Luồng màn hình (`screenService.cjs` + dịch vụ Duplex)

- `captureForStream(sourceId)`: cạnh dài ≤ 1280 px, JPEG chất lượng 80.
- Duplex có `setScreenStreaming(on)`:
  - bật thì gửi theo nhịp `liveDuplexFrameMs` (1000 mặc định, hoặc 2000), khung chưa xong thì bỏ nhịp đó, không dồn;
  - tắt mắt, tắt Live hay có khách thì dừng ngay.
- Test: chụp giả, đồng hồ giả. Đúng nhịp 1 giây, không vượt 1 khung/giây, dừng ngay khi tắt, lỗi chụp không làm đổ phiên.

### Task 5: Âm thanh phía giao diện (`liveAudioClient.js`)

- Chế độ Duplex:
  - `vadGateEnabled: false` (gửi mọi khung mic);
  - hàng đợi phát nông (Q6): tiếng chờ phát vượt khoảng 300 ms thì dồn lịch phát về gần hiện tại;
  - không gọi `interruptPlayback` theo VAD của app.
- Tách hàm thuần `planPlayback({ now, nextStart, durationSec, maxLeadSec })` để test.
- Test: lịch phát không vượt 300 ms; Live thường giữ nguyên cách cũ.

### Task 6: Nút DUPLEX, nối vào app (`index.html`, `src/main.js`, `main.cjs`, `preload.cjs`, Cài đặt)

- **Nút DUPLEX** trên thanh nổi, cạnh nút LIVE, cùng kiểu nút. Bấm là bật/tắt phiên Duplex. Đang bật LIVE mà bấm DUPLEX thì tắt LIVE trước (và ngược lại). Chú thích nút ghi "Live Duplex: vừa nghe vừa xem vừa nói (gói miễn phí 5 phiên/ngày)".
- `src/main.js`: trạng thái Duplex riêng (`isDuplexActive`).
  - Mic dùng `LiveAudioClient` chế độ Duplex (Task 5), nhép miệng, HUD phụ đề dùng chung đường Live.
  - Bỏ qua cổng Live của 2.3e/2.3g (không chụp từng câu); con mắt bật/tắt thì báo tiến trình chính bật/tắt luồng hình.
  - Ô chat báo "Live Duplex chỉ nghe giọng nói" và không gửi (Q10).
- `preload.cjs` + `main.cjs`: IPC riêng `duplex:connect`, `duplex:disconnect`, `duplex:status`, `duplex:send-audio`, `duplex:screen`, `duplex:voices` (danh sách giọng tiếng Việt), sự kiện `duplex:event`. Chặn khi có khách như Live (`audienceState.liveConnectBlock`).
- Cài đặt, mục Live Mode, **thẻ mới "Live Duplex"**:
  - "Giọng Duplex": danh sách giọng tiếng Việt từ API, có nút tải lại và ô gõ tay;
  - "Mức suy nghĩ" (low / medium / high);
  - "Nhịp gửi màn hình" (1 khung/giây · 1 khung/2 giây);
  - dòng ghi chú: gói miễn phí 5 phiên/ngày, chưa có công cụ.
- `configStore`: `liveDuplexVoice` (mặc định `vi-vn-assistant-8`), `liveDuplexThinking` (mặc định `low`), `liveDuplexFrameMs` (1000 hoặc 2000, mặc định 1000), `liveDuplexTools` (mặc định `false`, chưa đưa lên Cài đặt).
- Ô "Model Live" và `liveModelId` giữ nguyên, không có Duplex.
- Test:
  - nút DUPLEX và LIVE không bật cùng lúc;
  - câu gõ bị chặn với lời báo;
  - con mắt bật/tắt gọi đúng;
  - cấu hình mới lưu được;
  - Cài đặt có thẻ Live Duplex, ô Model Live không có Duplex;
  - Live 3.8 / Live 1 không đổi (test cũ vẫn qua).

### Task 7: Thử thật trong app, rà soát, tài liệu

- Anh thử (hoặc em chạy 1 phiên ngắn nếu anh cho) theo hướng dẫn test:
  - nói tiếng Việt, chen ngang, "ừ ờ";
  - bật mắt mở một trang, im xem Lym có tự nói;
  - gọi nhạc;
  - tắt mắt.
- Agent riêng rà soát cả nhánh; sửa lỗi nghiêm trọng và quan trọng, kèm test.
- Báo cáo `docs/bao-cao/YYYY-MM-DD-2.3h-live-duplex.md`, hướng dẫn test mục mới (gọn như mục 6), cập nhật ROADMAP. Merge và push chỉ khi anh đồng ý.

## File sẽ sửa

- **Mới:** `electron/services/duplexProtocol.cjs`, `electron/services/liveDuplexService.cjs`, `scripts/probe-live-duplex.cjs`, test tương ứng.
- **Sửa:** `electron/services/screenService.cjs`, `electron/services/configStore.cjs`, `electron/main.cjs`, `electron/preload.cjs`, `index.html` (nút DUPLEX), `src/main.js`, `src/voice/liveAudioClient.js`, `settings.html`, `src/settings/settings.js`.
- Có thể tách phần lưu lời thoại dùng chung từ `electron/services/liveService.cjs`.

## Rủi ro

- **Gói miễn phí 5 phiên/ngày,** tài liệu còn mâu thuẫn chuyện gói miễn phí có dùng được không. Task 1 sẽ biết.
- **Giao thức đánh dấu "thử nghiệm" trong SDK 3.7.0,** có thể đổi. Phần đọc sự kiện tách riêng (Task 2) để sửa một chỗ.
- **Khử vọng:** dùng loa ngoài mà khử vọng của Chromium chưa đủ thì Lym nghe chính mình. Hướng dẫn test sẽ ghi thử cả tai nghe lẫn loa.
- **Lưu lời thoại:** lời thoại song công không có lượt rõ, nên cách gom lượt có thể chưa tự nhiên. Cần anh xem lịch sử sau khi thử.
- **Thời gian:** phiên tính theo giây kể cả lúc im (khi dùng gói trả phí).
