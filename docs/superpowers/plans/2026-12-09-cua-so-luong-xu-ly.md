# Cửa sổ luồng xử lý (2.3c): kế hoạch

> ✅ Đã làm, đã merge và push 09/12/2026 ([báo cáo](../../bao-cao/2026-12-09-2.3c-cua-so-luong-xu-ly.md)).

**Mục tiêu:** một cửa sổ kiểu terminal cho anh tự thấy mỗi lượt chạy qua bước nào, model nào trả lời, bước nào lỗi và vì sao.

**Cách làm:** main ghi từng bước vào kho nhật ký lượt (`turnTrace.cjs`) và đẩy sang cửa sổ `trace.html` qua IPC. Không gọi thêm model, không thêm thư viện.

**Thiết kế:** [2026-12-09-cua-so-luong-xu-ly-design.md](../specs/2026-12-09-cua-so-luong-xu-ly-design.md)

**Nhánh:** `feat/cua-so-luong`, cắt từ `feat/chu-dong-nhin-lai`.

## Ràng buộc chung

- Không thêm thư viện. Không gọi thêm model.
- Ghi nhật ký không bao giờ làm hỏng hay làm chậm lượt chat: mọi điểm ghi bọc `try/catch`, ghi file gộp chậm nhất 1 lần/giây.
- `npm test` không gọi mạng, không ghi vào `data/`. Kho nhật ký nhận `filePath` để test dùng thư mục tạm.
- File Windows dùng CRLF. Sửa regex thì dùng công cụ Edit.

## Những chỗ dễ hỏng cần rà kỹ

1. Hai lượt chồng nhau (anh gõ khi Lym đang tự nhắn): mỗi bước phải ghi đúng lượt của nó, theo `turnId`.
2. Kết quả chấm câu về sau khi lượt đã xong: bước `appraisal` và `mood_proactive` vẫn cập nhật đúng lượt cũ, không tạo lượt mới.
3. Chế độ "Ẩn nội dung": không có chữ anh gõ, prompt hay câu trả lời nào lọt vào DOM hay bản sao chép.
4. Lượt bị huỷ giữa chừng (anh bấm dừng): các bước đang chờ chuyển sang "đã huỷ", không quay mãi.
5. Mở app khi `turn-traces.json` hỏng: bỏ qua file, kho bắt đầu trống.

---

### Task 1: Kho nhật ký lượt

**File:**
- Tạo `electron/services/turnTrace.cjs`.
- Tạo `tests/turnTrace.test.cjs`.

**Cung cấp cho các task sau:**
- `createTurnTraceStore({ filePath, max = 30, maxField = 20000, onChange, now })`, trả về:
  - `start({ kind, turnId, title }) → traceId`
  - `stage(traceIdOrTurnId, stageId, patch)` với `patch = { state, model, summary, error, detail }`. Tự đặt `startedAt` khi chuyển sang `running`, và `endedAt` khi sang `done` hoặc `error`.
  - `finish(traceIdOrTurnId, { aborted })`: các bước còn `running` chuyển thành `error` với lý do "đã huỷ".
  - `list() → [{ id, kind, startedAt, endedAt, title, worst }]`
  - `get(id)`
  - `setProactiveStatus({ at, ok, reason, mode, followUpIndex })` và `proactiveStatus()`
  - `flush()`
- `redactTrace(trace)`: bỏ hết `detail`, giữ `state`, `model`, `summary`, `error`, thời gian.
- `STAGES`: danh sách 9 bước, kèm tên tiếng Việt và luồng (chính hay song song).

- [ ] **Bước 1: viết test trước.** Các test cần có:
  - `start` rồi `stage` chuyển `running → done` thì có thời gian.
  - Ghi theo `turnId` trúng đúng lượt, khi có hai lượt mở cùng lúc.
  - Quá 30 lượt thì bỏ lượt cũ nhất.
  - Trường dài bị cắt ở 20.000 ký tự.
  - `redactTrace` không còn chuỗi nội dung nào: kiểm bằng cách tìm một câu đánh dấu đã đưa vào `detail`.
  - `finish({ aborted: true })` biến các bước `running` thành lỗi "đã huỷ".
  - Ghi file rồi đọc lại ra cùng danh sách. File hỏng thì kho bắt đầu trống.
  - `stage` với lượt không tồn tại thì không ném lỗi.
- [ ] **Bước 2:** chạy `node --test tests/turnTrace.test.cjs`, phải thấy hỏng vì chưa có module.
- [ ] **Bước 3:** viết `turnTrace.cjs`.
- [ ] **Bước 4:** chạy lại test, phải qua.
- [ ] **Bước 5:** commit `feat(2.3c): kho nhật ký lượt`.

### Task 2: Ghi các bước của lượt chat

**File:**
- Sửa `electron/main.cjs`:
  - `ai:chat-stream`: tạo lượt, ghi `user_text`, truyền `trace` vào lời gọi, gọi `finish`.
  - `applyProactiveSignals`: ghi `mood_proactive`.
  - `tts:synthesize`, `telemetry:record-latency`: ghi `voice`, `screen`.
  - Thêm IPC `trace:list`, `trace:get`, `trace:proactive-status`, và đẩy `trace:updated`.
- Sửa `electron/services/llmService.cjs`: `streamChatTurn` nhận thêm `trace = null`, một đối tượng có hàm `stage(stageId, patch)`. Ghi `context`, `chat_model`, `split`.
- Sửa `electron/services/appraisalService.cjs`: `appraiseTurn` nhận thêm `onTrace(info)`, gọi với `{ model, errors, ms, appraisal }`.
- Test: `tests/turnTraceHooks.test.cjs`.

**Dùng lại:** `contextAssembler.buildTurnMessages`, `usageTracker.estimateTokens`, `onEvent` (retry/fallback) của `resilience.runWithRetryAndFallback`, `errors` của `callMemoryLlm`.

**Cung cấp:**
- `contextSections({ systemInstruction, historyMessages, situationBlock, personaCard, safetyBlock, userContent }) → [{ name, tokens, text }]`, hàm thuần, đặt trong `turnTrace.cjs`.
- `describeModelOutcome(outcome, events) → { model, summary, error }`, đặt trong `turnTrace.cjs`. Ví dụ summary: "3.5 Flash Lite", hoặc "3.5 hết giờ → 3.1".

- [ ] **Bước 1: viết test trước.** Các test cần có:
  - `contextSections` chia đúng sáu phần và tổng token bằng tổng từng phần.
  - `describeModelOutcome` cho ra đúng "3.5 hết giờ → 3.1" từ một outcome có fallback.
  - `appraiseTurn` với `llmCaller` giả trả `{ ok: false, errors: ['gemini-3.1-flash-lite: 503'] }` thì gọi `onTrace` kèm lỗi đó. Với `llmCaller` giả trả nhãn thì `onTrace` có model và nhãn.
  - `appraiseTurn` khi `onTrace` ném lỗi vẫn trả kết quả bình thường.
- [ ] **Bước 2:** chạy test, phải thấy hỏng.
- [ ] **Bước 3:** viết hai hàm thuần, thêm `onTrace`, cắm các điểm ghi vào `llmService` và `main.cjs`. Mỗi điểm ghi bọc `try/catch`.
- [ ] **Bước 4:** chạy `npm test`, phải qua hết.
- [ ] **Bước 5:** commit `feat(2.3c): ghi từng bước của lượt chat`.

### Task 3: Ghi lượt Lym tự nhắn và lần kiểm chủ động

**File:**
- Sửa `electron/main.cjs`, `proactive:try`:
  - mỗi lần kiểm gọi `setProactiveStatus`;
  - khi được nhắn thì tạo lượt `kind: 'proactive'`, có bước `proactive` (kiểu, lần mấy trên 3, chuyện ứng viên) và truyền `trace` vào `streamChatTurn`.
- Test: thêm vào `tests/turnTrace.test.cjs`.

- [ ] **Bước 1: viết test trước.** Các test cần có:
  - `setProactiveStatus` giữ đúng lần kiểm gần nhất và không tạo lượt mới.
  - Lượt chủ động có bước `proactive` với summary "followup lần 2/3".
  - Lượt chủ động mà model chọn im thì bước `split` ghi "im".
- [ ] **Bước 2:** chạy test, phải thấy hỏng.
- [ ] **Bước 3:** viết code.
- [ ] **Bước 4:** chạy `npm test`, phải qua hết.
- [ ] **Bước 5:** commit `feat(2.3c): ghi lượt chủ động`.

### Task 4: Cửa sổ luồng xử lý

**File:**
- Tạo `trace.html`, `src/trace/trace.js`, `src/trace/trace.css`, `src/trace/traceView.js`.
- Sửa `vite.config.js`: thêm đầu vào `trace`.
- Sửa `electron/main.cjs`: `openTraceWindow()`, chỉ có một cửa sổ, mở lại thì đưa lên trước.
- Sửa `electron/preload.cjs`: thêm `getTraces`, `getTrace`, `getProactiveStatus`, `onTraceUpdated`, `openTraceWindow`.
- Sửa `settings.html` và `src/settings/settings.js`: nút "Xem luồng xử lý" trong mục "Thống kê và nhật ký".
- Sửa `chat.html` và `src/chat/chat.js`: nút `⧉` trên đầu khung chat.
- Test: `tests/traceView.test.cjs`.

**Cung cấp:** trong `src/trace/traceView.js`, các hàm thuần (không đụng DOM) để test được:
- `stageLine(stage, nowTs) → { icon, color, text }`. Đang chờ thì hiện số giây đã chờ, xong thì hiện thời gian, lỗi thì hiện lý do.
- `traceToText(trace, { hideContent }) → string`. Đây là bản để sao chép, chép đúng những gì đang hiện.
- `historyRow(summary) → string`. Một dòng trong nhật ký.

- [ ] **Bước 1: viết test trước.** Các test cần có:
  - `stageLine` cho đúng màu và chữ ở bốn trạng thái. Đang chờ 3 giây thì hiện "3s…".
  - `traceToText` khi `hideContent: true` không chứa câu đánh dấu đặt trong `detail`, nhưng vẫn có tên model và lỗi.
  - `historyRow` ghi "followup lần 1/3" cho lượt chủ động.
- [ ] **Bước 2:** chạy test, phải thấy hỏng.
- [ ] **Bước 3:** viết giao diện:
  - sơ đồ khối có nhánh song song;
  - chấm sáng nhấp nháy và bộ đếm giây chạy ở giao diện;
  - ô chi tiết của khối đang chọn;
  - nút Sao chép và Ẩn nội dung (nhớ lựa chọn bằng `localStorage`, mặc định bật);
  - nhật ký 30 lượt, bấm để xem lại.
- [ ] **Bước 4:** chạy `npm test` và `npm run build`, phải qua hết.
- [ ] **Bước 5:** xem bằng bản giả lập `dist/` (giả `window.lymAPI`) với ba lượt mẫu: lượt xong, lượt lỗi 503, lượt đang chờ. Chụp màn hình ở cả hai chế độ ẩn và hiện nội dung.
- [ ] **Bước 6:** commit `feat(2.3c): cửa sổ luồng xử lý`.

### Task 5: Rà soát, tài liệu, thử thật

- [ ] Một agent riêng rà soát cả nhánh, chú ý năm chỗ dễ hỏng ở đầu kế hoạch. Sửa lỗi nghiêm trọng và quan trọng, kèm test.
- [ ] Thử thật tối đa 2 câu trong app: mở cửa sổ, gõ một câu, xem các khối sáng dần. Không chạy bài đo lớn.
- [ ] Viết báo cáo `docs/bao-cao/2026-12-09-2.3c-cua-so-luong-xu-ly.md` theo `_MAU.md`.
- [ ] Thêm mục test 4 phần (Để làm gì / Làm / Đúng khi / Sai khi) vào `docs/HUONG_DAN_TEST.md`.
- [ ] Cập nhật `docs/ROADMAP.md`.
- [ ] Commit.

Merge và push chỉ khi anh đồng ý rõ ràng.
