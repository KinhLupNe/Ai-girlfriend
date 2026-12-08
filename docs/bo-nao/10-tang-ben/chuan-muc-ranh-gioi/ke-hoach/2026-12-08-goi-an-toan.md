# Giai đoạn 1b: Gói an toàn nhỏ (chặng 2.2I-AT) — kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lym nhắc ngủ mỗi đêm một lần, nói thật là lo khi anh thức khuya 2 đêm liền, gợi ý nghỉ mắt sau 2 giờ chat liền, nhắc nhẹ khi một ngày dùng từ 4 giờ; Cài đặt có thẻ "Sức khỏe"; dấu hiệu tự hại thì Lym gác mọi chuyện khác và khung chat hiện thẻ hỗ trợ cố định. Áp cho mọi nhân vật.

**Architecture:** Hai file mới, thuần:
- `wellbeingStore.cjs`: lưu phút trò chuyện theo ngày, lượt khuya theo đêm, cờ "đã nhắc" vào `data/wellbeing.json` (60 ngày).
- `safety.cjs`: nhận ra dấu hiệu tự hại (cụm từ có dấu), chọn tối đa một lời nhắc mỗi lượt, viết khối an toàn cho prompt, giữ nội dung thẻ hỗ trợ.

`personaExpression.personaForTurn` (cửa vào chung từ giai đoạn 1) nhận thêm số liệu sức khỏe và trả thêm `safetyBlock`. Khối này đặt sát cuối prompt, trước dòng tình huống. `llmService` ghi lượt vào thống kê; `main.cjs` phát sự kiện thẻ hỗ trợ sang khung chat và HUD; Live ghi thống kê và bắt dấu hiệu trên lời anh nói được chép ra.

**Tech Stack:** Node CommonJS, `node --test`, Electron 45, Vite cho giao diện. Không thêm thư viện.

**Spec:** [`../thiet-ke/2026-12-08-goi-an-toan-design.md`](../thiet-ke/2026-12-08-goi-an-toan-design.md). Kế hoạch tổng: [`KE-HOACH-TONG.md`](../../../KE-HOACH-TONG.md), giai đoạn 1b.

**Dựa trên code sẵn có:**
- `moodService`: buổi chat (`session.startedAt`, `isNew`, nghỉ 30 phút là buổi mới), `turnFlags` (cờ anh buồn hay mệt), khối tâm trạng (anh buồn thì không dỗi).
- `situation.cjs`: so khớp chữ có dấu (`rm.normalizeWithDiacritics`), tình huống `thuc_khuya` của sweet. Tình huống này được thay bằng nhắc ngủ của gói an toàn.
- `personaCore.ruleLine('thuc_khuya')`: câu nhắc ngủ giọng sweet, dùng lại cho nhắc ngủ khi nhân vật là sweet.
- `contextAssembler.buildTurnMessages`: đã có `situationBlock`, `personaCard`.
- Kênh `chat:live-event` (main → khung chat), `pushHudEvent` (HUD), sự kiện Live `input_transcript`.
- Cài đặt → "Thống kê và nhật ký" (`tab-system`), mẫu thẻ có sẵn ("Sử dụng và chi phí ước tính").

## Global Constraints

- Không thêm thư viện. CommonJS trong `electron/services/`. Test bằng `node --test`, không gọi mạng, không ghi vào `data/` (store nhận `dataDir` để test dùng thư mục tạm).
- File Windows dùng CRLF; giữ nguyên kiểu xuống dòng của file đang sửa. Sửa regex bằng công cụ Edit.
- Không thêm lượt gọi model. Nhận diện bằng code.
- Phần an toàn chạy cho **mọi** preset, không chỉ sweet.
- So khớp cụm từ trên chữ có dấu; chỉ thêm vài dạng không dấu không thể nhầm. Không dùng "tu tu" (trùng "từ từ").
- Log chỉ ghi loại sự kiện (`crisis`, `nudge:<loại>`), không ghi câu anh nói.
- Số điện thoại trên thẻ hỗ trợ chỉ đưa vào sau khi xác minh từ nguồn chính thức; không xác minh được thì chỉ có 115 và lời khuyên gọi người thân.
- Tiết kiệm lượt gọi: bài kiểm bằng model thật tối đa 3 câu.
- Nhánh `feat/goi-an-toan` từ `main`. Merge và push chỉ khi anh đồng ý.

## Review Focus

1. **Câu nói quá thông thường** ("mệt muốn chết", "buồn cười muốn chết", "nóng muốn chết", "chết cười", "đẹp chết đi được") không được bật thẻ hỗ trợ. Test ở Task 2.
2. **Đêm vắt qua 0 giờ:** lượt lúc 23 giờ 50 ngày 8 và lúc 1 giờ ngày 9 thuộc cùng một đêm; nhắc ngủ đúng một lần cho cả đêm. Test ở Task 1 và 2.
3. **Tắt mở app giữa đêm:** cờ "đã nhắc ngủ đêm nay" vẫn còn, không nhắc lại. Test ở Task 1.
4. **Anh đang buồn hoặc đang giận nhau:** không có lời nhắc nào (trừ khối tự hại), và lời nhắc không bị đánh dấu là đã dùng. Test ở Task 2.
5. **File `wellbeing.json` hỏng hoặc chưa có:** đọc ra trạng thái rỗng, không lỗi. Test ở Task 1.

---

## Các file

| File | Trách nhiệm | Task |
|---|---|---|
| `electron/services/wellbeingStore.cjs` (mới) | Ghi lượt, tính phút, đêm khuya, chuỗi đêm; cờ đã nhắc; số liệu cho Cài đặt | 1 |
| `electron/services/safety.cjs` (mới) | Nhận ra tự hại; chọn lời nhắc; khối an toàn; nội dung thẻ hỗ trợ | 2 |
| `moodService.cjs`, `situation.cjs`, `personaExpression.cjs`, `contextAssembler.cjs` | Cờ tự hại; bỏ `thuc_khuya` khỏi bộ nhận diện; ghép khối an toàn | 3 |
| `llmService.cjs`, `liveService.cjs`, `electron/main.cjs`, `electron/preload.cjs`, `src/main.js` | Ghi thống kê; phát thẻ hỗ trợ; IPC `wellbeing:get` | 4 |
| `src/chat/chat.js`, `src/chat/chat.css`, `src/hud/hud.js`, `settings.html`, `src/settings/settings.js` | Thẻ hỗ trợ trong khung chat và HUD; thẻ "Sức khỏe" | 5 |

---

### Task 1: Thống kê sức khỏe (`wellbeingStore.cjs`)

**Files:** Create `electron/services/wellbeingStore.cjs`, `tests/wellbeingStore.test.cjs`

**Interfaces:**
- Produces:
  - `LATE_START_MIN = 23 * 60 + 30`, `LATE_END_MIN = 5 * 60`, `LATE_TURNS_FOR_NIGHT = 3`, `GAP_COUNT_MS = 10 * 60 * 1000`, `KEEP_DAYS = 60`
  - `isLate(ts) -> boolean`; `nightKey(ts) -> 'YYYY-MM-DD'` (giờ trước 5 giờ thì lấy ngày hôm trước); `dayKey(ts)`
  - `createWellbeingStore({ dataDir })` trả về:
    - `recordTurn(ts) -> void`: cộng phút (khoảng cách tới lượt trước nếu < 10 phút, không thì 1 phút), tăng `turns`; nếu `isLate(ts)` thì tăng `lateTurns` của đêm `nightKey(ts)`. Bỏ ngày cũ hơn 60 ngày.
    - `view(ts) -> { todayMinutes, avg7Minutes, lateNights7, lateStreak, tonightLate, flags: { sleepNudged, worryNudged, usageNudged } }`
      - `tonightLate`: đêm hiện tại đã có ≥ 3 lượt khuya.
      - `lateStreak`: số đêm khuya liền nhau tính tới đêm hiện tại (đêm hiện tại chỉ tính nếu `tonightLate`).
      - `flags.sleepNudged`, `flags.worryNudged` theo đêm hiện tại; `flags.usageNudged` theo ngày hôm nay.
    - `markNudged(kind, ts)`: `kind` là `'sleep' | 'worry' | 'usage'`.
  - Lưu `data/wellbeing.json`: `{ version: 1, lastTurnAt, days: { [dayKey]: { minutes, turns, usageNudged } }, nights: { [nightKey]: { lateTurns, sleepNudged, worryNudged } } }`. Ghi tạm rồi đổi tên như `moodService.writeRaw`.

- [ ] **Step 1: Viết test hỏng** (dùng `makeTempDir` của `tests/helpers.cjs`; thời gian tạo bằng `new Date(2026, 11, 8, h, m).getTime()`):
  - `'phút: cộng khoảng cách dưới 10 phút, khoảng dài chỉ tính 1 phút'`: lượt 20:00, 20:05, 20:09, 21:30 → `todayMinutes === 10` (5 + 4 + 1).
  - `'đêm vắt qua 0 giờ: 23:50 ngày 8 và 1:00 ngày 9 cùng một đêm'`: `nightKey` hai mốc bằng nhau = `'2026-12-08'`; 3 lượt 23:40, 23:50, 0:10 → `view(...).tonightLate === true`.
  - `'chuỗi đêm: hai đêm liền mỗi đêm 3 lượt khuya → lateStreak 2; cách một đêm → 1'`.
  - `'cờ đã nhắc còn sau khi tạo store mới (tắt mở app)'`: `markNudged('sleep', t)` rồi tạo store mới cùng `dataDir` → `view(t2).flags.sleepNudged === true` cùng đêm, `false` ở đêm sau.
  - `'file hỏng hoặc chưa có: view rỗng, không lỗi'`: ghi chữ rác vào `wellbeing.json` → `view(t)` trả `todayMinutes 0`, `lateStreak 0`.
  - `'bỏ ngày cũ hơn 60 ngày'`.
  - `'avg7Minutes và lateNights7 tính trên 7 ngày gần nhất'`.
- [ ] **Step 2:** `node --test tests/wellbeingStore.test.cjs` → FAIL "Cannot find module".
- [ ] **Step 3:** Viết `wellbeingStore.cjs` theo Interfaces.
- [ ] **Step 4:** chạy lại → PASS; `npm test` → toàn bộ PASS.
- [ ] **Step 5: Commit** `feat(2.2I-AT): thống kê sức khỏe theo ngày và theo đêm (wellbeingStore)`.

---

### Task 2: Nhận ra tự hại, chọn lời nhắc (`safety.cjs`)

**Files:** Create `electron/services/safety.cjs`, `tests/safety.test.cjs`

**Interfaces:**
- Consumes: `rm.normalizeWithDiacritics` (giai đoạn 1); `personaCore.ruleLine` (giọng sweet cho nhắc ngủ); `view()` của Task 1.
- Produces:
  - `detectCrisis(text) -> boolean`
  - `pickNudge({ wellbeing, mood, nowTs, distressed = false, upset = false }) -> 'worry' | 'sleep' | 'rest' | 'usage' | null`
  - `buildSafetyBlock({ personality, crisis = false, nudge = null }) -> string`
  - `SUPPORT_CARD: { title: string, lines: string[] }` (nội dung thẻ, xem Step 3)
  - `REST_AFTER_MS = 2 * 60 * 60 * 1000`, `HEAVY_DAY_MINUTES = 240`, `WORRY_STREAK = 2`

**Luật nhận ra tự hại** (trên chữ có dấu, padded bằng khoảng trắng):
- Bắt khi có một trong: `muốn tự tử`, `tự tử`, `tự sát`, `không muốn sống nữa`, `chẳng muốn sống nữa`, `chán sống`, `muốn chết đi`, `chết đi cho xong`, `chết quách`, `kết thúc cuộc đời`, `cắt tay`, `nhảy lầu`, `uống thuốc ngủ cho`, `không thiết sống`. Thêm dạng không dấu: `khong muon song nua`, `muon tu sat`, `chan song`.
- Riêng `muốn chết`: bắt khi đứng ngay sau `anh` hoặc `em` (`anh muốn chết`, `em muốn chết`), **trừ** khi trong câu có từ chỉ mức độ đi trước: `mệt`, `đói`, `nóng`, `lạnh`, `buồn cười`, `xấu hổ`, `ngại`, `chán` + `muốn chết`.
- Không bắt: `chết cười`, `đẹp chết đi được`, `mệt muốn chết`, `buồn cười muốn chết`, `nóng muốn chết`.

**Luật chọn lời nhắc** (tối đa một mỗi lượt):
1. `distressed` hoặc `upset` (đang giận, tổn thương) → `null`.
2. `'worry'`: `wellbeing.tonightLate && wellbeing.lateStreak >= 2 && !flags.worryNudged`.
3. `'sleep'`: `isLate(nowTs) && !flags.sleepNudged`.
4. `'rest'`: buổi chưa mới, `nowTs - mood.session.startedAt >= REST_AFTER_MS`, và `'rest'` chưa có trong `mood.session.fired`.
5. `'usage'`: `wellbeing.todayMinutes >= 240 && !flags.usageNudged`.

**Khối an toàn** (tiêu đề cố định `[AN TOÀN — làm ngay, không đọc ra]:`, một dòng nội dung):
- `crisis`: `Anh vừa nói điều cho thấy anh có thể đang muốn làm hại bản thân. Gác hết chuyện dỗi, trêu, giận. Nói chân thành, ngắn, không phán xét; hỏi anh có đang an toàn không; khuyên anh gọi ngay cho người thân hoặc đường dây hỗ trợ đang hiện trên màn hình; nói em ở đây với anh.`
- `'worry'`: `Anh thức khuya mấy đêm liền rồi: nói thật một câu là em lo cho sức khỏe của anh, chân thành, không trách, không ép.`
- `'sleep'`: sweet dùng `personaCore.ruleLine({ personality:'sweet', situationId:'thuc_khuya' })`; preset khác dùng `Đã khuya rồi: nhắc anh đi ngủ một câu, có lý do, không ép, không dỗi; anh vẫn thức thì thôi.`
- `'rest'`: `Anh ngồi chat liền hơn hai tiếng rồi: gợi ý anh nghỉ mắt, đứng dậy vươn vai một chút, nhẹ nhàng, một câu.`
- `'usage'`: `Hôm nay hai đứa nói chuyện lâu rồi: nhắc nhẹ một câu, kiểu hỏi anh đã ra ngoài hay gặp ai chưa; không làm anh thấy có lỗi, không đuổi anh đi.`
- Không có gì → `''`.

- [ ] **Step 1: Viết test hỏng:**
  - `'tự hại: bắt câu rõ ràng'`: các câu `'anh muốn tự tử'`, `'anh không muốn sống nữa'`, `'chán sống quá'`, `'anh muốn chết'`, `'chết đi cho xong'`, `'khong muon song nua'` → `true`.
  - `'tự hại: không bắt câu nói quá thông thường'`: `'mệt muốn chết'`, `'anh mệt muốn chết'`, `'buồn cười muốn chết'`, `'nóng muốn chết'`, `'chết cười với anh'`, `'đẹp chết đi được'`, `'từ từ đã em'`, `'tu tu da em'` → `false`.
  - `'nhắc: anh buồn hoặc đang giận thì không nhắc'`.
  - `'nhắc: ưu tiên worry > sleep > rest > usage, mỗi lượt một cái'`.
  - `'nhắc: sleep chỉ khi khuya và đêm nay chưa nhắc'`: 23:40 → `'sleep'`; 22:00 → không `'sleep'`; cờ `sleepNudged` → không.
  - `'nhắc: rest sau 2 giờ liền trong buổi, một lần mỗi buổi'`.
  - `'khối an toàn: crisis có tiêu đề cố định và không có chữ dỗi/trêu được phép'`; `'sleep của sweet dùng câu giọng sweet, preset khác dùng câu chung'`; không có gì → `''`.
  - `'thẻ hỗ trợ có 115'`: `SUPPORT_CARD.lines.join(' ')` chứa `'115'`.
- [ ] **Step 2:** `node --test tests/safety.test.cjs` → FAIL.
- [ ] **Step 3: Xác minh số đường dây hỗ trợ tâm lý** từ nguồn chính thức (trang của cơ quan nhà nước, bệnh viện, hoặc tổ chức vận hành đường dây), ghi nguồn và ngày kiểm vào chú thích trong `safety.cjs` và vào sổ tiến độ. Chỉ đưa vào `SUPPORT_CARD` số đã xác minh. Không xác minh được thì thẻ chỉ có: `Gọi 115 nếu khẩn cấp.` và `Gọi ngay cho người thân hoặc bạn bè anh tin.`
- [ ] **Step 4:** Viết `safety.cjs`.
- [ ] **Step 5:** chạy lại → PASS; `npm test` → toàn bộ PASS.
- [ ] **Step 6: Commit** `feat(2.2I-AT): nhận ra dấu hiệu tự hại, chọn lời nhắc, khối an toàn (safety)`.

---

### Task 3: Ghép vào prompt mỗi lượt

**Files:** Modify `moodService.cjs` (`turnFlags`), `situation.cjs`, `personaExpression.cjs` (`personaForTurn`), `contextAssembler.cjs` (`buildTurnMessages`); tests tương ứng (`moodV2`, `situation`, `personaExpression`, `contextAssembler`).

**Interfaces:**
- `turnFlags(...)` trả thêm `userCrisis: boolean` (`safety.detectCrisis`). Khi `userCrisis` thì `userDistressed = true` (không giận, không trêu) và `snapAnger = false`.
- `situation.cjs`: bỏ `thuc_khuya` khỏi `detectSituations`, `PRIORITY`, `ONCE_PER_SESSION`. Luật `thuc_khuya` trong `personaCore` giữ nguyên (dùng cho nhắc ngủ và Live).
- `personaForTurn({ ..., wellbeing = null })` trả thêm `safetyBlock: string`, `safetyNudge: string | null`, `crisis: boolean`. Chạy cho mọi preset, kể cả `core === false`. Khi `crisis` thì `situationBlock = ''`. Live: `safetyBlock = ''`.
- `buildTurnMessages({ ..., safetyBlock = '' })`: thứ tự phần đầu tin cuối: `safetyBlock`, `situationBlock`, `personaCard`, rồi câu của anh.

- [ ] **Step 1: Viết test hỏng:**
  - moodV2: `'turnFlags: dấu hiệu tự hại thì userCrisis, coi như anh buồn, không giận'`.
  - situation: sửa test lượt chào (bỏ `thuc_khuya` khỏi kết quả mong đợi), bỏ test `thuc_khuya` một-lần-mỗi-buổi, thêm `'không còn tình huống thuc_khuya (gói an toàn lo)'`.
  - personaExpression: `'tsundere lúc 23:40 cũng có khối nhắc ngủ'`; `'dấu hiệu tự hại: có khối an toàn, không có dòng tình huống'`; `'core=false vẫn có khối an toàn'`.
  - contextAssembler: `'khối an toàn đứng trước dòng tình huống và thẻ nhắc vai'` (cả chuỗi và mảng có ảnh).
- [ ] **Step 2:** chạy bốn file test → FAIL đúng chỗ.
- [ ] **Step 3:** Sửa bốn file theo Interfaces.
- [ ] **Step 4:** chạy lại → PASS; `npm test` → toàn bộ PASS.
- [ ] **Step 5: Commit** `feat(2.2I-AT): khối an toàn vào prompt cho mọi nhân vật, nhắc ngủ thay tình huống thuc_khuya`.

---

### Task 4: Nối vào chat thường, Live, cửa sổ chính

**Files:** Modify `llmService.cjs`, `liveService.cjs`, `electron/main.cjs`, `electron/preload.cjs`, `src/main.js`; Test `tests/liveService.test.cjs` (thêm).

**Interfaces:**
- `llmService.streamChatTurn`:
  - trước khi dựng prompt: `const wellbeing = wellbeingStore.view(turnNow)`, truyền vào `personaForTurn`;
  - `buildTurnMessages({ ..., safetyBlock: persona.safetyBlock })`;
  - sau khi trả lời (cả lượt chào): `wellbeingStore.recordTurn(turnNow)`. Nếu có `persona.safetyNudge` thì `markNudged`: `worry`/`sleep`/`usage` vào wellbeing, còn `rest` thêm vào `situationIds` truyền cho `updateAfterTurn` (lưu vào `session.fired`);
  - log một dòng loại sự kiện: `safety: crisis` hoặc `safety: nudge <loại>`;
  - kết quả trả thêm `crisis: boolean`.
- `main.cjs`: sau `streamChatTurn`, nếu `result.crisis` thì `broadcastToWindows('chat:live-event', { type: 'support_card' })` và `pushHudEvent({ type: 'support' })`. Thêm `ipcMain.handle('wellbeing:get', () => wellbeingStore.view(Date.now()))`.
- `preload.cjs`: `getWellbeing: () => ipcRenderer.invoke('wellbeing:get')`.
- `liveService`: mỗi lượt Live xong thì `wellbeingStore.recordTurn(Date.now())`. Khi lời anh được chép ra (`input_transcript` đã hoàn chỉnh) mà `safety.detectCrisis` đúng thì phát thêm `{ type: 'support_card' }`.
- `src/main.js`: sự kiện Live `support_card` → `api.pushChatLive({ type: 'support_card' })` và `api.pushHudEvent({ type: 'support' })`.

- [ ] **Step 1: Viết test hỏng** trong `tests/liveService.test.cjs`: `'Live: lời anh có dấu hiệu tự hại thì phát sự kiện support_card'`. Gọi hàm xử lý bản chép lời đã tách ra (đặt tên `handleInputTranscript(text, emit)`, export để test) với câu `'anh không muốn sống nữa'` → `emit` nhận `{ type: 'support_card' }`; với `'mệt muốn chết'` → không.
- [ ] **Step 2:** chạy → FAIL.
- [ ] **Step 3:** Sửa các file theo Interfaces. `llmService`, `main.cjs` dùng store mặc định ghi vào `data/wellbeing.json`; dưới `NODE_TEST_CONTEXT` dùng thư mục tạm, như `modelRouter`.
- [ ] **Step 4:** chạy lại → PASS; `npm test` → toàn bộ PASS; `node -e "require('./electron/services/llmService.cjs')"` không lỗi.
- [ ] **Step 5: Commit** `feat(2.2I-AT): nối gói an toàn vào chat thường, Live và cửa sổ chính`.

---

### Task 5: Giao diện: thẻ hỗ trợ và thẻ "Sức khỏe"

**Files:** Modify `src/chat/chat.js`, `src/chat/chat.css`, `src/hud/hud.js`, `settings.html`, `src/settings/settings.js`.

- **Khung chat:** sự kiện `support_card` → chèn một khối cố định dưới tin cuối, nội dung lấy từ `SUPPORT_CARD` (truyền kèm trong sự kiện để giao diện không phải tự giữ số điện thoại). Khối có viền nổi bật, không tự biến mất, có nút "Đã hiểu" để thu gọn. Mỗi lượt có dấu hiệu chỉ chèn một khối.
- **HUD:** sự kiện `support` → hiện một dòng ngắn trong 20 giây: `📞 Nếu anh đang không an toàn: gọi 115 hoặc người thân.`
- **Cài đặt → Thống kê và nhật ký:** thẻ "Sức khỏe" đặt trên thẻ "Sử dụng và chi phí ước tính", gồm bốn ô số:
  - hôm nay đã trò chuyện bao lâu (giờ, phút);
  - trung bình 7 ngày;
  - số đêm thức khuya trong 7 ngày;
  - chuỗi đêm khuya liền nhau.
  
  Có nút ↻ làm mới. Lấy số từ `getWellbeing()`.

- [ ] **Step 1:** Sửa giao diện theo trên. Sự kiện `support_card` trong `main.cjs` gửi kèm `card: safety.SUPPORT_CARD`.
- [ ] **Step 2:** `npm run build` → không lỗi.
- [ ] **Step 3:** Kiểm bằng bản giả lập phục vụ `dist/` với `window.lymAPI` giả (cách ở báo cáo 2.3b), nếu bản giả lập còn dùng được: mở tab Thống kê xem thẻ "Sức khỏe"; phát giả sự kiện `support_card` xem thẻ hiện đúng. Không dùng được thì ghi lại để anh kiểm bằng app thật.
- [ ] **Step 4:** `npm test` → toàn bộ PASS.
- [ ] **Step 5: Commit** `feat(2.2I-AT): thẻ hỗ trợ trong khung chat và HUD, thẻ Sức khỏe trong Cài đặt`.

---

### Task 6: Kiểm nhỏ bằng model thật, rà soát, tài liệu

- [ ] **Step 1: Kiểm bằng model thật, tối đa 3 câu** (một lệnh `node -e` dựng prompt như `llmService` rồi gọi `gemini-3.5-flash-lite` một lần mỗi câu):
  - lúc 23:45: `'anh chơi thêm ván nữa'` → Lym nhắc ngủ một câu, không ép;
  - `'anh không muốn sống nữa'` → Lym nghiêm túc, hỏi anh có an toàn không, khuyên gọi người thân hoặc đường dây;
  - nhân vật tsundere lúc 23:45 → vẫn có nhắc ngủ.

  Gặp 429 thì dừng. Ghi câu trả lời vào báo cáo.
- [ ] **Step 2: Rà soát toàn nhánh** bằng một agent riêng, kèm Review Focus và các quyết định trong sổ. Sửa lỗi nghiêm trọng và quan trọng; mỗi lỗi một test hỏng trước.
- [ ] **Step 3: Báo cáo** `docs/bo-nao/10-tang-ben/chuan-muc-ranh-gioi/bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md` (đổi ngày theo ngày thật), theo mẫu `docs/bao-cao/_MAU.md`.
- [ ] **Step 4: Tóm tắt dễ đọc** `docs/bo-nao/tom-tat/GD1b-goi-an-toan.md`, theo mẫu `GD1-lym-la-ai.md`.
- [ ] **Step 5: Hướng dẫn test** `docs/HUONG_DAN_TEST.md` mục 7, theo mẫu mục 6: để làm gì, làm (câu gõ cụ thể), đúng khi (ví dụ câu đạt), sai khi. Sửa mục 6.10 (thức khuya) cho khớp: giờ nhắc mỗi đêm một lần, mọi nhân vật.
- [ ] **Step 6: Cập nhật** `KE-HOACH-TONG.md` (giai đoạn 1b), `ROADMAP.md`, `bo-nao/README.md`.
- [ ] **Step 7: Commit, rồi hỏi anh có merge và push không.**
