# Quyết việc trước khi nói (2.2M): kế hoạch

> ✅ Đã làm, đã merge và push 09/12/2026 ([báo cáo](../bao-cao/2026-12-09-2.2M-quyet-viec.md)).

**Mục tiêu:** Lym làm đúng việc anh nhờ và không tự làm việc anh không nhờ. Câu thường không chậm hơn.

**Cách làm:** Gemini Decision 1 chạy song song với câu trả lời. App chỉ can thiệp khi Decision thấy anh nhờ việc mà Lym chưa làm, hoặc thấy anh không nhờ mà Lym định làm.

**Thiết kế:** [2026-12-09-quyet-viec-truoc-khi-noi-design.md](../thiet-ke/2026-12-09-quyet-viec-truoc-khi-noi-design.md)

**Nhánh:** `feat/quyet-viec`, cắt từ `feat/cua-so-luong`.

**Dựa vào:**
- Ý số 8 trong [kiến trúc tổng quát](../../../00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md) (Social World Model, PersonaOS).
- Các lần đo ngày 09/12 ghi trong thiết kế.
- Code sẵn có:
  - `llmService.streamChatTurn`: vòng gọi công cụ, `requestOnce`, `turnToolSchemas`;
  - `appraisalService`: mẫu chạy song song và đợi có giới hạn;
  - `modelRouter.DEFAULT_MODEL_LIMITS`;
  - `turnTrace`: ghi bước và diễn biến.

## Ràng buộc chung

- Không thêm thư viện. Decision gọi bằng REST: `POST https://generativelanguage.googleapis.com/v1beta/decisions`, header `x-goog-api-key`, body `{ model: 'gemini-decision-1', input, questions }`.
- Decision lỗi, chậm hay bị tắt thì lượt chat chạy y như hiện tại.
- `npm test` không gọi mạng: hàm gọi Decision nhận `fetchImpl` để test giả.
- Bài đo bằng model thật: tối đa khoảng 30 lượt 3.5, giãn cách để không chạm giới hạn 15 lượt/phút; gặp 429 thì dừng.

## Những chỗ dễ hỏng cần rà kỹ

1. Model đã hiện chữ ra màn hình rồi mới tới lúc Decision về: không được huỷ ngang câu đang hiện. Phải dùng cách thêm vòng sau.
2. Huỷ rồi gửi lại thì không được để lại chữ hay giọng đọc của yêu cầu cũ.
3. Chặn công cụ khi anh không nhờ: không được chặn `run_powershell` mà anh đã xác nhận trong hộp thoại.
4. Thử lại cả lượt (`withOneRetry`) không được gọi Decision lần hai.
5. Lượt Lym tự nhắn và lượt chào khi mở app không gọi Decision.

---

### Task 1: Dịch vụ quyết việc

**File:** tạo `electron/services/decisionService.cjs`, `tests/decisionService.test.cjs`.

**Cung cấp:**
- `ACTION_QUESTIONS`: hai câu hỏi `asks_action` (có/không) và `which_tool` (chọn: `none`, `youtube`, `web`, `message`), lời hỏi lấy từ bài đo.
- `TOOL_FAMILIES = { youtube: [...], web: [...], message: [...] }`.
- `ASK_THRESHOLD = 0.5`.
- `buildDecisionInput({ history, userText })`: 4 lượt gần nhất cộng "Anh (câu cuối): …".
- `parseActionDecision(answers) → { asks, family, confidence } | null`.
- `decideAction({ cfg, history, userText, fetchImpl, timeoutMs = 3000 }) → { asks, family, confidence, ms } | null`. Hàm này không bao giờ ném lỗi.

- [ ] **Test trước:**
  - parse đúng ba ca: có nhờ YouTube; không nhờ; nhờ nhưng `which_tool = none`, khi đó trả `asks = false`.
  - trả `null` khi gặp HTTP 503, khi quá giờ, khi JSON hỏng.
  - đầu vào chỉ lấy 4 lượt gần nhất.
  - `cfg.actionDecisionEnabled === false` thì trả `null`, không gọi mạng.
- [ ] Chạy test, phải thấy hỏng.
- [ ] Viết code. Thêm `gemini-decision-1: { rpm: 200, rpd: 10000 }` vào `DEFAULT_MODEL_LIMITS`.
- [ ] Chạy test, phải qua.
- [ ] Commit `feat(2.2M): dịch vụ quyết việc bằng Gemini Decision 1`.

### Task 2: Quyết định can thiệp trong vòng gọi công cụ

**File:** sửa `electron/services/llmService.cjs`; test `tests/actionGate.test.cjs`.

**Cung cấp:** hàm thuần `actionGate({ decision, emittedText, toolCalls, roundDone }) → 'none' | 'restart_forced' | 'extra_forced_round' | 'block_tools'`.
- `'restart_forced'`: anh nhờ việc, chưa có chữ, chưa có lệnh.
- `'extra_forced_round'`: anh nhờ việc, chữ đã hiện, vòng đã xong mà không có lệnh.
- `'block_tools'`: anh không nhờ mà model gọi công cụ, trừ `run_powershell`.
- `'none'`: các ca còn lại, kể cả khi `decision` là `null`.

- [ ] **Test trước:** mỗi ca trên một test, cộng ca `decision = null` trả `'none'`.
- [ ] Chạy test, phải thấy hỏng.
- [ ] Viết `actionGate`, rồi nối vào `streamChatTurn`:
  - thêm tham số `actionDecisionPromise`;
  - lúc Decision về mà chưa có chữ: huỷ yêu cầu đang chạy bằng `AbortController` riêng của vòng, gửi lại chỉ với công cụ của nhóm, kèm `tool_choice: 'required'`;
  - sau mỗi vòng thì xét `extra_forced_round` và `block_tools`. Với `block_tools`, gửi cho model kết quả công cụ `{ ok: false, blocked: 'anh không nhờ việc này, chỉ trả lời anh' }`.
  - `runSingleLlmStreamRequest` nhận thêm `toolChoice`.
- [ ] Chạy `npm test`, phải qua hết.
- [ ] Commit `feat(2.2M): bắt gọi đúng công cụ khi anh nhờ, chặn khi anh không nhờ`.

### Task 3: Nối vào lượt chat, cửa sổ luồng, Cài đặt

**File:** sửa `electron/main.cjs` (gọi `decideAction` lúc bắt đầu `ai:chat-stream`, ngoài vòng thử lại), `electron/services/turnTrace.cjs` (bước `action_decision` ở nhánh song song, dòng diễn biến), `src/trace/traceView.js`, `configStore.cjs` (thêm `actionDecisionEnabled: true`), `settings.html` và `settings.js` (công tắc trong thẻ công cụ).

- [ ] **Test trước:**
  - `attemptLine` cho các ca: `decision_restart`, `decision_extra`, `decision_block`.
  - `stagesFor('chat')` có `action_decision`.
  - `normalizeConfig` có `actionDecisionEnabled` mặc định là `true`.
- [ ] Chạy test, phải thấy hỏng.
- [ ] Viết code.
- [ ] Chạy `npm test` và `npm run build`, phải qua hết.
- [ ] Commit.

### Task 4: Đo lại bằng model thật, rà soát, tài liệu

- [ ] Chạy lại bài đo trên các lượt chat thật trong nhật ký lượt, cộng 6 câu tự đặt ("bật nhạc đi", "ừ bật đi" sau lời rủ, "mấy giờ rồi", "tìm giúp anh giá vàng", "nhắn cho mẹ là anh về muộn" không gửi thật, "kể chuyện đi"). **Đạt khi:**
  - làm đúng từ 9/10 trở lên;
  - câu thường có trung vị tới chữ đầu không chậm hơn cách hiện tại quá 0,3 s, đo xen kẽ hai cách.
- [ ] Một agent riêng rà soát cả nhánh, chú ý năm chỗ dễ hỏng ở đầu kế hoạch. Sửa lỗi nghiêm trọng và quan trọng, kèm test.
- [ ] Viết báo cáo `docs/bo-nao/30-tang-nhanh/ghep-ngu-canh-soat-cau/bao-cao/2026-12-09-2.2M-quyet-viec.md`.
- [ ] Thêm mục test 4 phần vào `HUONG_DAN_TEST.md`.
- [ ] Cập nhật `ROADMAP.md`, `KE-HOACH-TONG.md` (đưa ý số 8 ra khỏi mục "Đã bỏ"), viết tóm tắt cho anh.
- [ ] Commit. Merge và push chỉ khi anh đồng ý.
