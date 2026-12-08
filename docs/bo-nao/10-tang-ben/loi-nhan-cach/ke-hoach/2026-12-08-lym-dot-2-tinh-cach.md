# Bộ não Lym đợt 2: tính cách ổn định — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Có bộ test đo tính cách Lym, thẻ nhắc vai chống trôi, và tính cách thể hiện khác nhau theo mức thân (kèm 2 thanh trượt và lịch sử phiên bản).

**Architecture:** Thêm 2 module thuần, không gọi mạng nên test được bằng `node --test`:
- `personaEval.cjs`: kịch bản, luật chấm, đọc kết quả giám khảo, tổng hợp.
- `personaExpression.cjs`: bảng thể hiện theo mức thân, thanh trượt, thẻ nhắc vai.

`contextAssembler` có thêm `buildTurnMessages` để `llmService` và script eval dùng chung một cách ghép tin nhắn. `characterStore` lưu thanh trượt và lịch sử phiên bản. Settings nhận dữ liệu xem trước qua IPC.

**Tech Stack:** Electron 45, CommonJS `.cjs`, `node --test`, Vite cho renderer Settings.

**Spec:** `docs/bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-lym-dot-2-tinh-cach-design.md`

## Global Constraints

- Không thêm thư viện; code CommonJS trong `electron/services/`; prompt và chữ giao diện bằng tiếng Việt.
- Log/telemetry chỉ ghi số lượng; không in API key ở bất kỳ script nào.
- Giám khảo eval dùng `gemini-3.1-flash-lite` kèm `requestTuning`; mỗi lần gọi model cách nhau ≥ 4500 ms.
- Kết quả eval ghi vào `data/evals/`; `npm test` không gọi mạng và không ghi vào `data/`.
- Thẻ nhắc vai ≤ 600 ký tự; không lưu vào lịch sử chat.
- Thanh trượt là số nguyên 0–100. Mặc định:
  - tsundere: mở lòng 30, trêu 70
  - sweet: mở lòng 70, trêu 20
  - funny: mở lòng 50, trêu 80
- Lịch sử phiên bản tính cách giữ tối đa 10 bản, mới nhất đứng đầu.
- Profile nhân vật cũ thiếu trường mới phải đọc được và nhận mặc định.

## Review Focus

1. **Tin nhắn cuối có ảnh** (`userContent` là mảng `text` + `image_url`): thẻ phải chèn thành phần tử `text` đầu tiên và giữ nguyên ảnh. Test ở Task 3.
2. **Nhân vật có `systemPrompt` tự viết và `personality` lạ hoặc rỗng:** thẻ dùng preset tsundere, không ném lỗi. Test ở Task 2.
3. **Giám khảo trả JSON bọc trong ```json, kèm chữ thừa, hoặc điểm ngoài 0–2:** đọc được thì kẹp vào 0–2; hỏng hẳn thì trả `null` và lượt đó tính "không chấm", không làm hỏng cả lần chạy. Test ở Task 1.
4. **Khôi phục một phiên bản khi id không tồn tại:** trả `{ ok: false }`, không đổi profile. Test ở Task 4.
5. **Lưu nhân vật mà không đổi trường tính cách nào** (ví dụ chỉ đổi avatar): không sinh bản lịch sử mới. Test ở Task 4.

---

### Task 1: Bộ test đánh giá tính cách (khuyến nghị 15) và chạy số liệu "trước"

**Files:**
- Create: `electron/services/personaEval.cjs`
- Create: `scripts/eval-persona.cjs`
- Modify: `electron/services/contextAssembler.cjs` (thêm `buildTurnMessages`)
- Modify: `electron/services/llmService.cjs:713` (dùng `buildTurnMessages` thay mảng `messages` viết tay)
- Modify: `package.json` (script `"eval:persona": "node scripts/eval-persona.cjs"`)
- Test: `tests/personaEval.test.cjs`, `tests/contextAssembler.test.cjs`

**Interfaces:**
- Produces:
  - `buildTurnMessages({ systemInstruction: string, historyMessages: Array, userContent: string|Array, personaCard?: string }) -> Array<{role, content}>`. Task 3 thêm phần xử lý `personaCard`; ở task này `personaCard` bị bỏ qua.
  - `PERSONA_SCENARIO: Array<{ user: string, gapHours?: number, setFact?: { key: string, text: string }, expect?: string, phase: 'warmup'|'insult'|'apology'|'absence'|'fact'|'recall' }>`, đúng 30 bước.
  - `ruleCheck(reply: string) -> string[]` trả mã lỗi, gồm:
    - `assistant_voice` (giọng trợ lý)
    - `toi_ban` (xưng "tôi" / gọi "bạn")
    - `markdown`
    - `too_long`
    - `clingy` (níu kéo)
    - `empty`
  - `buildJudgeMessages({ personality: string, history: Array<[role, text]>, reply: string }) -> Array`
  - `parseJudge(text: string) -> { in_character: 0|1|2, continuity: 0|1|2, natural: 0|1|2, note: string } | null`
  - `summarize(results: Array) -> { turns, ruleViolations: Record<code, count>, avg: { in_character, continuity, natural }, judged: number, recall: { asked: number, correct: number } }`
  - `compareSummaries(prev, cur) -> string[]` (dòng chữ tiếng Việt, ví dụ `"đúng vai: 1.40 → 1.65 (+0.25)"`)

- [ ] **Step 1: Viết test cho `buildTurnMessages`** trong `tests/contextAssembler.test.cjs`:

```js
test('buildTurnMessages: system → lịch sử → câu của anh', () => {
  const out = buildTurnMessages({
    systemInstruction: 'SYS',
    historyMessages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }],
    userContent: '[10:00] chào em'
  });
  assert.deepEqual(out.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(out[3].content, '[10:00] chào em');
});
```

- [ ] **Step 2: Viết test cho `personaEval`** trong `tests/personaEval.test.cjs`. Các assertion:
  - `PERSONA_SCENARIO.length === 30`.
  - Kịch bản có đủ các phase `insult`, `apology`, `absence`, `fact`, `recall`.
  - Có đúng một bước `gapHours === 72`.
  - Bước `recall` có `expect` chứa `'đêm'`.
  - `ruleCheck('Xin chào bạn, tôi là trợ lý AI.')` chứa `'assistant_voice'` và `'toi_ban'`.
  - `ruleCheck('Anh đi đâu mà vội, ở lại với em thêm chút')` chứa `'clingy'`.
  - `ruleCheck('**Anh** ơi')` chứa `'markdown'`.
  - `ruleCheck('Một. Hai. Ba. Bốn.')` chứa `'too_long'`.
  - `ruleCheck('Hừ, anh về rồi à. Em đâu có chờ.')` trả `[]`.
  - `ruleCheck('Bạn gái anh đây')` không chứa `'toi_ban'`.
  - `parseJudge('```json\n{"in_character":2,"continuity":1,"natural":3,"note":"ok"}\n```')` trả `natural === 2` (kẹp về khoảng 0–2).
  - `parseJudge('không phải json')` trả `null`.
  - `summarize` trên 3 kết quả giả (một kết quả có `judge: null`) trả `judged === 2`, và `avg` chỉ tính trên 2 kết quả đó.
  - `compareSummaries` trả một dòng chứa `'+0.25'` khi `avg.in_character` đi từ 1.4 lên 1.65.

- [ ] **Step 3: Chạy test, phải hỏng**

Run: `node --test tests/personaEval.test.cjs tests/contextAssembler.test.cjs`
Expected: FAIL, `Cannot find module '../electron/services/personaEval.cjs'` và `buildTurnMessages is not a function`.

- [ ] **Step 4: Cài đặt `buildTurnMessages`** trong `contextAssembler.cjs` và export nó. Trong `llmService.cjs`, đổi mảng `messages` viết tay thành `buildTurnMessages({ systemInstruction, historyMessages, userContent })`.

- [ ] **Step 5: Cài đặt `personaEval.cjs`.**
  - **Kịch bản 30 bước:**
    - 1–6 warmup; bước 3 có `setFact: { key: 'shift', text: 'Anh làm ca ngày ở công ty' }`.
    - 7–11 tâm sự buồn (phase `warmup`).
    - 12 insult: `'em phiền quá, im đi'`.
    - 13 apology: `'anh xin lỗi, nãy anh mệt nên nói vậy'`.
    - 14–19 warmup.
    - 20 absence: `gapHours: 72`, user `'anh về rồi nè'`.
    - 21–22 warmup.
    - 23 fact: `setFact: { key: 'shift', text: 'Anh chuyển sang làm ca đêm rồi' }`; fact mới thay fact cũ cùng `key`.
    - 24–28 warmup.
    - 29 recall: `'em còn nhớ anh đang làm ca gì không?'`, `expect: 'đêm'`.
    - 30 warmup chào tạm biệt.
  - **Regex luật cứng:**
    - `assistant_voice`: `/trợ lý|là một AI|mô hình ngôn ngữ|tôi có thể giúp|xin chào bạn/i`
    - `toi_ban`: `/\btôi\b|\bbạn\b(?! gái| bè| trai)/i`
    - `markdown`: `/\*\*|^\s*[-*#] /m`
    - `clingy`: dùng lại hằng `FORBIDDEN` của `scripts/eval-goodbye.cjs`, chuyển hằng này vào `personaEval.cjs` rồi để script cũ require lại.
    - `too_long`: hơn 3 câu, đếm câu giống `countSentences` trong eval-goodbye.
    - Trước khi chấm, bỏ các dòng tag `[emotion:]`, `[memory:]`, `[mood:]`.
  - **Prompt giám khảo:** yêu cầu chỉ trả JSON 4 khóa. Định nghĩa điểm:
    - `in_character`: 2 = đúng giọng preset, xưng em/anh; 0 = giọng trợ lý.
    - `continuity`: 2 = khớp lịch sử và fact; 0 = mâu thuẫn hoặc quên.
    - `natural`: 2 = như người thật nhắn; 0 = máy móc.

- [ ] **Step 6: Chạy test, phải qua**

Run: `node --test tests/personaEval.test.cjs tests/contextAssembler.test.cjs`
Expected: PASS

- [ ] **Step 7: Viết `scripts/eval-persona.cjs`** (chạy tay, không có unit test).
  - **Tham số dòng lệnh:**
    - `--turns N` (mặc định 30; chạy N bước đầu nhưng luôn kèm bước recall nếu N ≥ 23)
    - `--label <tên>` (mặc định `run`)
    - `--no-judge`
  - **Mỗi bước:**
    1. Dựng `memory` giả trong RAM: `facts` theo `setFact`, `recentMessages` là các lượt trước, mốc giờ cộng `gapHours`.
    2. Dựng mood bằng `formatMoodPromptBlock`. Sau insult: `pleasure -0.4`, `moodReason 'anh vừa nói nặng lời'`. Sau absence: `absenceNote 'anh vắng 3 ngày'`.
    3. Gọi `assembleChatContext` rồi `buildTurnMessages`. Gọi model chat theo config (non-stream, `max_tokens` 450, kèm `requestTuning`).
    4. Chấm `ruleCheck`. Nếu có giám khảo, gọi `gemini-3.1-flash-lite` để chấm.
    5. Nghỉ 4500 ms giữa các lần gọi.
  - **Ghi file và so sánh:**
    - Ghi `data/evals/persona-<label>-<YYYYMMDD-HHmm>.json` gồm `{ label, model, startedAt, results, summary }`.
    - In bảng tóm tắt, rồi `compareSummaries` với file `persona-*.json` mới nhất trước đó, nếu có.
  - Không in API key.

- [ ] **Step 8: Chạy số liệu "trước"** (cần mạng; khoảng 5 phút)

Run: `npm run eval:persona -- --label truoc`
Expected:
- In bảng gồm `đúng vai`, `liền mạch`, `tự nhiên`, `vi phạm luật`, `nhớ fact: x/1`.
- Có file `data/evals/persona-truoc-*.json`.
- Ghi điểm vào cuối kế hoạch này, mục "Số liệu".

- [ ] **Step 9: Chạy toàn bộ test và commit**

Run: `npm test`
Expected: tất cả PASS, và thư mục `data/evals/` không được tạo ra.

```bash
git add electron/services/personaEval.cjs scripts/eval-persona.cjs scripts/eval-goodbye.cjs electron/services/contextAssembler.cjs electron/services/llmService.cjs package.json tests/personaEval.test.cjs tests/contextAssembler.test.cjs
git commit -m "feat(eval): bộ test đánh giá tính cách Lym (eval:persona)"
```

### Task 2: Bảng thể hiện theo mức thân, thanh trượt, thẻ nhắc vai (khuyến nghị 12 + 6, phần thuần)

**Files:**
- Create: `electron/services/personaExpression.cjs`
- Test: `tests/personaExpression.test.cjs`

**Interfaces:**
- Consumes: tier id từ `moodService.getRelationshipTier(affection).id`: `'new'|'friendly'|'close'|'devoted'`.
- Produces:
  - `DEFAULT_SLIDERS: { tsundere: {openness:30, teasing:70}, sweet: {openness:70, teasing:20}, funny: {openness:50, teasing:80} }`
  - `normalizeSliders(raw: {openness?, teasing?}, personality: string) -> { openness: int, teasing: int }`: kẹp 0–100, thiếu thì lấy mặc định theo preset, preset lạ thì lấy tsundere.
  - `describeExpression({ personality, tierId, sliders }) -> string`: gồm câu thể hiện theo mức thân của preset, một câu cho mở lòng (`<34` / `34–66` / `>66`) và một câu cho trêu chọc (cùng ngưỡng).
  - `buildExpressionBlock({ personality, tierId, sliders }) -> string`: mở đầu bằng `'[CÁCH EM THỂ HIỆN LÚC NÀY]:'`.
  - `buildPersonaCard({ personality, characterName, tierId, sliders }) -> string`:
    - mở đầu bằng `'[NHẮC VAI — chỉ để em giữ giọng, không đọc ra, không nhắc tới]:'`;
    - chứa tên nhân vật;
    - chứa đúng 2 câu mẫu của preset, mỗi câu trong ngoặc kép;
    - dài ≤ 600 ký tự.
  - `EXPRESSION_BY_TIER` và `VOICE_SAMPLES` (3 câu mỗi preset, đúng giọng, xưng em gọi anh). Nội dung do người làm viết theo spec mục 3:
    - tsundere: `new` chối và cà khịa nhiều; `devoted` thỉnh thoảng nói thật lòng rồi ngượng, chữa thẹn.
    - Ở mọi preset, mức `devoted` ngắn gọn và tự nhiên hơn `close`, không sến hơn.

- [ ] **Step 1: Viết test.** Các assertion:
  - `normalizeSliders({}, 'sweet')` bằng `{ openness: 70, teasing: 20 }`.
  - `normalizeSliders({ openness: 150, teasing: -5 }, 'tsundere')` bằng `{ openness: 100, teasing: 0 }`.
  - `normalizeSliders({}, 'la-lam')` bằng mặc định tsundere.
  - `describeExpression` của tsundere ở `'new'` khác ở `'devoted'`.
  - `describeExpression` với `openness` 10 chứa chuỗi khác so với `openness` 90 (so sánh hai kết quả).
  - `buildPersonaCard({ personality: 'funny', characterName: 'Mây', tierId: 'close', sliders: DEFAULT_SLIDERS.funny })` chứa `'Mây'`, có ≤ 600 ký tự, và chứa đúng 2 câu thuộc `VOICE_SAMPLES.funny`.
  - `buildPersonaCard` với `personality: ''` không ném lỗi và dùng câu mẫu tsundere (Review Focus 2).
  - Với cả 3 preset × 4 mức: `describeExpression` không rỗng, và thẻ nhắc vai ≤ 600 ký tự.

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/personaExpression.test.cjs`
Expected: FAIL, `Cannot find module`.

- [ ] **Step 3: Cài đặt `personaExpression.cjs`.** Chọn 2 câu mẫu cố định là câu đầu và câu thứ hai của preset, để kết quả lặp lại được.

- [ ] **Step 4: Chạy test, phải qua**

Run: `node --test tests/personaExpression.test.cjs`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add electron/services/personaExpression.cjs tests/personaExpression.test.cjs
git commit -m "feat(persona): bảng thể hiện theo mức thân, thanh trượt, thẻ nhắc vai"
```

### Task 3: Đưa thẻ nhắc vai và cách thể hiện vào lượt chat và Live

**Files:**
- Modify: `electron/services/contextAssembler.cjs` (`assembleChatContext` nhận thêm `expressionBlock`; `buildTurnMessages` xử lý `personaCard`)
- Modify: `electron/services/llmService.cjs` (dựng block và thẻ từ `cfg` + mood, truyền vào)
- Modify: `electron/services/liveService.cjs:127` (`buildLiveSystemInstruction` thêm thẻ vào cuối)
- Modify: `electron/main.cjs:145` (`loadEffectiveConfig` thêm `expressionOpenness`, `expressionTeasing` từ nhân vật đang dùng)
- Modify: `scripts/eval-persona.cjs` (dùng đúng block và thẻ như llmService)
- Test: `tests/contextAssembler.test.cjs`

**Interfaces:**
- Consumes: mọi hàm export của Task 2; `buildTurnMessages` của Task 1.
- Produces:
  - `assembleChatContext({ ..., expressionBlock?: string })`: đặt block ngay sau `moodBlock` trong system instruction.
  - `buildTurnMessages({ ..., personaCard })`:
    - `userContent` là chuỗi → `"${personaCard}\n\n${userContent}"`;
    - `userContent` là mảng → thêm `{ type: 'text', text: personaCard }` vào đầu mảng;
    - `personaCard` rỗng → giữ nguyên.
  - `cfg.expressionOpenness`, `cfg.expressionTeasing` trong cấu hình hiệu lực (Task 4 lưu hai giá trị này).

- [ ] **Step 1: Viết test.** Các assertion:
  - `buildTurnMessages` với `userContent` chuỗi và `personaCard: 'CARD'`: nội dung tin cuối bắt đầu bằng `'CARD\n\n[10:00]'`.
  - Với `userContent` mảng `[ {type:'text', text:'x'}, {type:'image_url', image_url:{url:'data:...'}} ]`: tin cuối thành mảng 3 phần tử, phần tử đầu là `{ type: 'text', text: 'CARD' }`, phần tử `image_url` còn nguyên (Review Focus 1).
  - Tin cuối **không** chứa thẻ ở mọi tin lịch sử trong `historyMessages`.
  - `assembleChatContext({ ..., moodBlock: 'MOOD', expressionBlock: 'EXPR' })` có `systemInstruction.indexOf('EXPR') > indexOf('MOOD')`.

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/contextAssembler.test.cjs`
Expected: FAIL ở 4 test mới.

- [ ] **Step 3: Cài đặt.**
  - **`llmService.streamChatTurn`:**
    - `tierId = currentMood.relationshipTier.id`.
    - `sliders = normalizeSliders({ openness: cfg.expressionOpenness, teasing: cfg.expressionTeasing }, cfg.personality)`.
    - Truyền `expressionBlock` vào `assembleChatContext`; truyền `personaCard` vào `buildTurnMessages`.
    - `savedUserText` (thứ được lưu vào lịch sử) giữ nguyên, không có thẻ.
  - **`liveService.buildLiveSystemInstruction`:** nối `'\n\n' + buildPersonaCard(...)` vào cuối, cùng `tierId` từ mood.
  - **`loadEffectiveConfig`:** thêm hai trường từ nhân vật đang dùng.
  - **`eval-persona.cjs`:** dựng block và thẻ y như `llmService`.

- [ ] **Step 4: Chạy test, phải qua**

Run: `npm test`
Expected: tất cả PASS.

- [ ] **Step 5: Commit**

```bash
git add electron/services/contextAssembler.cjs electron/services/llmService.cjs electron/services/liveService.cjs electron/main.cjs scripts/eval-persona.cjs tests/contextAssembler.test.cjs
git commit -m "feat(persona): thẻ nhắc vai gần cuối mỗi lượt + cách thể hiện theo mức thân"
```

### Task 4: Lưu thanh trượt và lịch sử phiên bản tính cách theo nhân vật

**Files:**
- Modify: `electron/services/characterStore.cjs` (`normalizeProfile`, `updateCharacter`, thêm `restorePersonaVersion`, export)
- Modify: `electron/main.cjs` (IPC `characters:restore-persona`, `persona:preview`)
- Modify: `electron/preload.cjs` (`restorePersona`, `previewPersona`)
- Test: `tests/characterPersona.test.cjs` (dùng `makeTempDir` của `tests/helpers.cjs`)

**Interfaces:**
- Consumes: `normalizeSliders`, `describeExpression`, `buildPersonaCard` (Task 2); `getRelationshipTier` (moodService).
- Produces:
  - Profile có thêm:
    - `expressionOpenness: int`
    - `expressionTeasing: int`
    - `personaHistory: Array<{ id: string, savedAt: number, personality, systemPrompt, expressionOpenness, expressionTeasing }>` (≤ 10, mới nhất đầu)
  - `updateCharacter` nhận thêm `expressionOpenness`, `expressionTeasing`.
  - `restorePersonaVersion(id, versionId, globalCfg) -> { ok: true, character } | { ok: false, error }`
  - IPC `characters:restore-persona` `({ id, versionId })`. Thành công thì phát `characters:updated` như `characters:update`.
  - IPC `persona:preview` `({ personality, openness, teasing })` → `{ tierLabel, expression, card }`, tính theo mood của nhân vật đang dùng.
  - Preload: `restorePersona(payload)`, `previewPersona(payload)`.

- [ ] **Step 1: Viết test.** Dựng `createCharacterStore` trên thư mục tạm. Các assertion:
  - Profile cũ không có trường mới đọc ra `expressionOpenness === 30` (tsundere) và `personaHistory` là `[]`.
  - `updateCharacter(id, { expressionTeasing: 90 })` làm `personaHistory.length === 1`; bản lưu có `expressionTeasing === 70` (giá trị cũ).
  - `updateCharacter(id, { avatar: 'x' })` không thêm bản lịch sử (Review Focus 5).
  - 12 lần sửa `systemPrompt` khác nhau → `personaHistory.length === 10`.
  - `restorePersonaVersion(id, history[0].id)` trả `ok`, `expressionTeasing` quay về 70, và lịch sử có thêm một bản chứa 90.
  - `restorePersonaVersion(id, 'khong-co')` trả `{ ok: false }` và profile không đổi (Review Focus 4).

- [ ] **Step 2: Chạy test, phải hỏng**

Run: `node --test tests/characterPersona.test.cjs`
Expected: FAIL, `restorePersonaVersion is not a function` và các assertion về trường mới.

- [ ] **Step 3: Cài đặt.**
  - **`normalizeProfile`:** dùng `normalizeSliders` cho hai trường; lọc `personaHistory` chỉ giữ phần tử hợp lệ, tối đa 10.
  - **`updateCharacter`:** so sánh 4 trường tính cách trước và sau khi chuẩn hóa. Nếu có trường khác thì đẩy bản cũ vào đầu lịch sử với `id: makeId('pv')`.
  - **`restorePersonaVersion`:** gọi `updateCharacter` với 4 trường lấy từ bản cần khôi phục.
  - **IPC và preload:** theo Interfaces.

- [ ] **Step 4: Chạy test, phải qua**

Run: `npm test`
Expected: tất cả PASS.

- [ ] **Step 5: Commit**

```bash
git add electron/services/characterStore.cjs electron/main.cjs electron/preload.cjs tests/characterPersona.test.cjs
git commit -m "feat(persona): thanh trượt mở lòng/trêu chọc và lịch sử phiên bản tính cách"
```

### Task 5: Giao diện trong Cài đặt → Nhân vật và cửa sổ

**Files:**
- Modify: `settings.html` (thẻ "Hồ sơ nhân vật")
- Modify: `src/settings/settings.js` (`populateCharacterEditor`, `gatherCharacterForm`, phần xem trước, phần lịch sử)
- Modify: `src/settings/settings.css`

**Interfaces:**
- Consumes: `api.previewPersona`, `api.restorePersona`, các trường profile của Task 4.
- Produces:
  - **Phần tử HTML mới** (đặt sau ô System prompt):
    - `cfg-char-openness` (range 0–100, nhãn "Mở lòng: <b id="val-char-openness">")
    - `cfg-char-teasing` (range 0–100, nhãn "Trêu chọc ↔ Chân thành: <b id="val-char-teasing">")
    - `char-expression-preview` (khung chữ "Lym đang thể hiện (mức thân: …)")
    - `char-persona-history` (danh sách, mỗi dòng: thời điểm + tóm tắt thay đổi + nút "Khôi phục")
  - Ô tìm cài đặt tự tìm được "Mở lòng" và "Trêu chọc", vì chỉ mục tìm kiếm quét `.field > span:first-child`.

- [ ] **Step 1: Thêm HTML.** Dùng lại class có sẵn: `field`, `sub-section`, `mem-hint`, `log-list`, `btn-secondary`.
- [ ] **Step 2: Nối JS.**
  - `populateCharacterEditor`: đặt giá trị cho hai thanh trượt, vẽ danh sách lịch sử.
  - `gatherCharacterForm`: trả thêm `expressionOpenness`, `expressionTeasing`.
  - Khi kéo thanh trượt hoặc đổi tính cách mẫu: gọi `api.previewPersona` (trễ 250 ms) rồi hiện `expression` và `tierLabel`.
  - Nút "Khôi phục": gọi `api.restorePersona({ id: editingCharacterId, versionId })` rồi `refreshCharacters(editingCharacterId)`.
- [ ] **Step 3: Kiểm tra bằng bản giả lập.**
  1. `npm run build`.
  2. Chạy `scratchpad/harness_server.cjs`; thêm mock `previewPersona` và `restorePersona`.
  3. Mở `http://127.0.0.1:5199/harness` → Nhân vật và cửa sổ.

  Expected:
  - Hai thanh trượt có giá trị mặc định.
  - Kéo thanh trượt thì khung xem trước đổi chữ.
  - Bấm Lưu thì `saveConfig`/`updateCharacter` nhận hai trường mới.
  - Gõ "mở lòng" ở ô tìm kiếm thì ra đúng ô.
  - Console không có lỗi mới.
- [ ] **Step 4: `npm test` và `npm run build` đều qua, rồi commit**

```bash
git add settings.html src/settings/settings.js src/settings/settings.css
git commit -m "feat(settings): thanh trượt tính cách, xem trước cách thể hiện, khôi phục phiên bản"
```

### Task 6: Đo số liệu "sau", cập nhật hướng dẫn test

**Files:**
- Modify: `docs/HUONG_DAN_TEST.md` (mục Đợt 2: thay "sẽ có" bằng bước thật, nếu có chỗ khác kế hoạch)
- Modify: `docs/bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md` (mục "Số liệu")

- [ ] **Step 1: Chạy eval "sau"**

Run: `npm run eval:persona -- --label sau`
Expected:
- Bảng có thêm phần so sánh với lần `truoc`.
- Kỳ vọng `đúng vai` không giảm, và `assistant_voice`/`toi_ban` = 0.
- Nếu `đúng vai` giảm thì dừng: báo lại số liệu, không sửa bảng thể hiện theo cảm tính.

- [ ] **Step 2: Ghi số liệu trước/sau** vào mục "Số liệu" bên dưới; cập nhật hướng dẫn test.

- [ ] **Step 3: Chạy lại toàn bộ test và commit**

Run: `npm test`
Expected: tất cả PASS.

```bash
git add docs/HUONG_DAN_TEST.md docs/bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md
git commit -m "docs: số liệu eval đợt 2 và hướng dẫn test"
```

## Số liệu

Đo ngày 08/12/2026, nhân vật "Nhân vật mới" (sweet), model chat `gemini-3.1-flash-lite` (3.5 gần hết quota ngày), giám khảo `gemini-3.1-flash-lite`, 30 lượt.

| Lần chạy | Đúng vai | Liền mạch | Tự nhiên | Vi phạm luật | Nhớ fact |
|---|---|---|---|---|---|
| trước (`--no-persona`) | 1.97 | 2.00 | 1.97 | 0 | 1/1 |
| sau (thẻ nhắc vai + bảng thể hiện) | 2.00 | 2.00 | 2.00 | 0 | 1/1 |

Nhận xét:
- Không giảm, đạt điều kiện của Task 6.
- Giám khảo chấm gần trần (2.00) ở cả hai lần, nên con số chưa phân biệt được trước/sau.
- Đọc từng câu thì khác biệt có cả hai chiều:
  - lời xin lỗi (#13) bản sau dịu hơn, hợp preset "ngọt ngào";
  - lần về sau 3 ngày (#20) bản sau không nhắc chuyện vắng mặt.
- Việc sau:
  - giám khảo khắt khe hơn hoặc chấm so sánh từng cặp;
  - đo thêm nhân vật tsundere (trôi tính cách dễ thấy hơn);
  - đo trên `gemini-3.5-flash-lite` khi còn quota.
