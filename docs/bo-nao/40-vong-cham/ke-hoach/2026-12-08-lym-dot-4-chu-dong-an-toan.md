# Bộ não Lym đợt 4 (2.2I): chủ động, tự ngẫm, an toàn — kế hoạch làm

> ⚠️ **Đã bị thay (08/12/2026), chưa code.** Theo thứ tự mới anh chốt, lõi nhân cách làm trước. Phần A (chủ động) và B (tự ngẫm, thêm bước anh duyệt) sẽ được viết lại thu gọn trên lõi mới; phần C (an toàn) tách thành gói an toàn nhỏ, độc lập. Xem [lộ trình bộ não](../../README.md). File này chỉ để tham khảo.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Trạng thái:** chờ anh duyệt. Chưa làm task nào.

**Goal:**
- Lym tự bắt chuyện đúng lúc, ưu tiên nhắc lại chuyện cũ.
- Lym tự rút ra nhận định về mối quan hệ, mỗi nhận định có căn cứ.
- App nhắc anh nghỉ khi khuya, xử lý đúng khi có dấu hiệu tự hại, và Lym không chiều theo mọi thứ.

**Architecture:** quy tắc nằm trong các module thuần, test được bằng `node --test`:
- `proactiveModel.cjs`: khi nào được nói, nói chuyện gì.
- `reflection.cjs`: khi nào ngẫm; đọc và kiểm kết quả ngẫm.
- `wellbeing.cjs`: thống kê sử dụng, nhắc nghỉ.
- `safety.cjs`: nhận diện dấu hiệu tự hại, thẻ hỗ trợ.

Các phần nối vào app:
- `proactiveScheduler.cjs` hẹn giờ trong main process, nhận phụ thuộc từ ngoài vào để test được.
- Renderer chạy lượt chủ động qua `turnManager` như lời chào lúc mở app.
- `llmService` nhận `isProactive`, cờ nhắc nghỉ và cờ an toàn.

**Tech Stack:** Electron 45 (`powerMonitor`), CommonJS, `node --test`, Vite.

**Spec:** `docs/bo-nao/40-vong-cham/thiet-ke/2026-12-08-lym-dot-4-chu-dong-an-toan-design.md`

## Global Constraints

- Không thêm thư viện. Code CommonJS trong `electron/services/`. Prompt tiếng Việt.
- Log chỉ ghi loại sự kiện hoặc số lượng, không ghi nội dung chat.
- **Tần suất chủ động:**

  | Tần suất | Khoảng chờ | Tối đa mỗi ngày |
  |---|---|---|
  | `it` (Ít) | 90–180 phút | 2 |
  | `vua` (Vừa) | 45–90 phút | 4 |
  | `nhieu` (Nhiều) | 20–45 phút | 6 |

- **Chủ động:**
  - bỏ qua 25%;
  - giờ yên lặng mặc định 23:00–07:00;
  - máy rảnh 45 giây – 15 phút mới được nói;
  - tối đa 1 tin chưa được đáp.
- **Config mới (mặc định):**
  - `proactiveEnabled: true`
  - `proactiveFrequency: 'it'`
  - `quietHoursStart: 23`
  - `quietHoursEnd: 7`
  - `wellbeingNudgesEnabled: true`
  - `safetyHotline: ''` (chỉ điền sau khi xác minh, xem Task 5)
- **Tự ngẫm:**
  - chạy khi tổng độ quan trọng ≥ 15 và cách lần trước ≥ 24 giờ;
  - 3–5 nhận định, mỗi cái có ≥ 1 id sự kiện hợp lệ;
  - lưu tối đa 12; vào prompt 3 cái mới nhất.
- **Sức khỏe:**
  - giữ thống kê 60 ngày;
  - khuya = 00:00–04:59;
  - nhắc ngủ khi buổi trò chuyện ≥ 40 phút, mỗi đêm 1 lần;
  - nhắc nghỉ khi buổi trò chuyện liên tục ≥ 3 giờ, mỗi buổi 1 lần;
  - hai lượt cách < 10 phút thì tính là cùng buổi.
- Thẻ hỗ trợ luôn có **115**. Số đường dây hỗ trợ tâm lý chỉ đưa vào nếu đã xác minh.
- Khi không có tin chủ động, không khuya và không có dấu hiệu tự hại: system prompt chỉ khác bản cũ đúng ở khối "quan hệ lành mạnh" (Task 5).

## Review Focus

1. **Câu nói quá thông thường** ("mệt muốn chết", "đói muốn chết", "buồn cười chết mất", "game này chết tiệt") không được bật thẻ hỗ trợ. Câu rõ ràng ("anh không muốn sống nữa", "muốn tự tử") phải bật. Test ở Task 5.
2. **Anh đang gõ liên tục** (máy rảnh < 45 giây) hoặc **đi vắng** (> 15 phút), **cửa sổ toàn màn hình**, hoặc **đang Live / đang nói / đang nghe**: Lym không chủ động nói. Test ở Task 1 (quy tắc) và Task 2 (gác ở renderer).
3. **Tin chủ động trước chưa được đáp:** không gửi tin mới, kể cả khi đã qua nhiều chu kỳ. Test ở Task 1.
4. **LLM ngẫm trả nhận định trích id không tồn tại hoặc rỗng:** nhận định đó bị bỏ; trả JSON hỏng thì không ghi gì và lần sau thử lại. Test ở Task 3.
5. **Đồng hồ qua nửa đêm và giờ yên lặng vắt qua ngày** (23→7): tính đúng cả hai phía của 0h. Đổi giờ yên lặng thành 0→0 thì coi như tắt giờ yên lặng. Test ở Task 1 và Task 4.

---

### Task 1: Quy tắc chủ động (thuần)

**Files:** Create `electron/services/proactiveModel.cjs`; Test `tests/proactiveModel.test.cjs`

**Interfaces — Produces:**
- `FREQUENCIES = { it: { minMin: 90, maxMin: 180, perDay: 2 }, vua: { minMin: 45, maxMin: 90, perDay: 4 }, nhieu: { minMin: 20, maxMin: 45, perDay: 6 } }`
- `nextDelayMs(frequency, rand = Math.random) -> number`: trong khoảng [min, max] phút; frequency lạ thì dùng `it`.
- `isQuietHour(hour, start, end) -> bool`:
  - start > end là vắt qua ngày (23→7: 23 và 6 là yên lặng, 7 và 22 thì không);
  - start === end thì luôn false.
- `shouldSpeak(state) -> { speak: bool, reason: string }`
  - **Đầu vào `state`:**
    - `{ enabled, frequency, nowTs, hour, quietStart, quietEnd }`
    - `{ userSpokeThisSession, lastUserMessageAt, unansweredProactive, sentToday }`
    - `{ idleSec, fullscreen, busy, rand }`
  - **Các `reason`, theo thứ tự kiểm:** `off`, `quiet_hours`, `no_user_yet`, `unanswered`, `daily_cap`, `too_soon`, `user_typing` (idle < 45), `user_away` (idle > 900), `fullscreen`, `busy`, `random_skip` (rand < 0,25), `ok`.
- `pickSeed({ selfItems, episodes, facts, usedSeedIds, nowTs }) -> { id, kind: 'promise'|'anniversary'|'episode'|'fact'|'checkin', text } | null`
  - Ưu tiên theo thứ tự:
    1. selfItem `promise` có `isToday` hoặc ngày ≤ hôm nay, đang active;
    2. selfItem `anniversary` có `isToday`;
    3. episode có `ts` cách 12–72 giờ và `importance` ≥ 3, mới nhất trước;
    4. fact có `updatedAt` trong 3 ngày;
    5. còn lại → `{ id: 'checkin-<YYYY-MM-DD-HH>', kind: 'checkin', text: '' }`.
  - Bỏ qua id có trong `usedSeedIds`.
- `buildProactiveInstruction(seed, nowInfo) -> string`
  - Câu dặn cho lượt chủ động: 1–2 câu ngắn; không "nhớ anh"; không trách anh im lặng; không hỏi dồn; anh không đáp cũng không sao.
  - Có seed thì: "gợi lại tự nhiên chuyện: <text>". Checkin thì: "hỏi han nhẹ anh đang làm gì hoặc kể một điều nhỏ của em".

- [ ] **Step 1: Viết test.** Các assertion:
  - `nextDelayMs('vua', () => 0)` = 45 phút; `nextDelayMs('vua', () => 0.999)` ≤ 90 phút; frequency `'la'` → khoảng của `it`.
  - `isQuietHour(23, 23, 7)` = true; `isQuietHour(6, 23, 7)` = true; `isQuietHour(7, 23, 7)` = false; `isQuietHour(22, 23, 7)` = false; `isQuietHour(3, 0, 0)` = false.
  - Mỗi `reason` có một test riêng, và thứ tự ưu tiên đúng: đang giờ yên lặng **và** chưa đáp → `quiet_hours`.
  - `unanswered: true` → `speak` false, kể cả khi mọi điều kiện khác đều thỏa (Review Focus 3).
  - idle 30 → `user_typing`; idle 1000 → `user_away`; fullscreen → `fullscreen` (Review Focus 2).
  - Đủ điều kiện và rand 0,5 → `{ speak: true, reason: 'ok' }`; rand 0,1 → `random_skip`.
  - `pickSeed` chọn promise trước episode; bỏ episode cũ 5 ngày; bỏ id đã dùng; không có gì → kind `checkin`.
  - `buildProactiveInstruction` không chứa "nhớ anh" như một yêu cầu; có chứa "không nói nhớ anh"; có text của seed.
- [ ] **Step 2:** `node --test tests/proactiveModel.test.cjs` → FAIL (`Cannot find module`).
- [ ] **Step 3:** Cài đặt.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(proactive): quy tắc khi nào Lym chủ động nói và nói chuyện gì`.

### Task 2: Nối chủ động vào app

**Files:**
- Create `electron/services/proactiveScheduler.cjs`
- Modify `electron/main.cjs` (khởi động bộ hẹn giờ, IPC `proactive:trigger`/`proactive:result`, kiểm tra cửa sổ toàn màn hình)
- Modify `electron/preload.cjs` (`onProactiveTrigger`, `reportProactiveResult`)
- Modify `src/main.js` (nhận trigger, gác trạng thái)
- Modify `src/voice/turnManager.js` (`sendText(text, { isProactive, proactiveSeed })`)
- Modify `electron/services/llmService.cjs` (`payload.isProactive`)
- Modify `electron/services/configStore.cjs` (mặc định)
- Test `tests/proactiveScheduler.test.cjs`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `createProactiveScheduler({ now, rand, getConfig, getIdleSec, isFullscreen, getSessionState, pickContext, send, log }) -> { tick(): Promise<{ speak, reason }>, onUserMessage(ts), onProactiveDelivered({ seedId, ts }), onProactiveSkipped(reason), start(), stop() }`.
    - `tick()` gọi `shouldSpeak`. Khi `speak`, nó `pickSeed` rồi `send({ seed, instruction })`.
    - State bộ hẹn giờ: `userSpokeThisSession`, `lastUserMessageAt`, `unansweredProactive`, `sentToday` (reset khi sang ngày), `usedSeedIds` (giữ 50 id gần nhất), `nextAt`.
  - Kiểm tra toàn màn hình trên Windows: một lệnh PowerShell gọi `GetForegroundWindow`/`GetWindowRect` qua `Add-Type`, so với kích thước màn hình chứa cửa sổ đó.
    - Timeout 3 giây; lỗi → `false`.
    - Chỉ gọi trong `tick()` khi các điều kiện rẻ hơn đã qua.
  - `payload.isProactive` trong `streamChatTurn`:
    - `savedUserText = '(Em chủ động bắt chuyện)'`;
    - `userContent = '[<giờ>] ' + instruction`;
    - không chạy nhận diện tạm biệt hay dỗi trên câu này: `updateAfterTurn` nhận `isGreeting: true`.
  - Renderer:
    - chỉ chạy khi `turnManager.state === IDLE`, Live tắt, VAD không đang thu, chưa có lượt nào đang chạy;
    - ngược lại gửi `reportProactiveResult({ ok: false, reason: 'busy' })`.
    - Khi chạy xong thì báo `{ ok: true, seedId }` để scheduler đặt `unansweredProactive = true`.

- [ ] **Step 1: Viết test scheduler** (đồng hồ giả, phụ thuộc giả). Các assertion:
  - Trước khi có tin của anh → không gửi.
  - Sau `onUserMessage(t)` và đủ thời gian (`it`: ≥ 90 phút) → `send` được gọi đúng 1 lần, với seed có id.
  - Sau `onProactiveDelivered` → chu kỳ sau không gửi (`unanswered`), cho tới khi có `onUserMessage` mới.
  - `getIdleSec` trả 20 → không gửi; `isFullscreen` trả true → không gửi, và `isFullscreen` **không** bị gọi khi đã bị chặn bởi `too_soon`.
  - Sang ngày mới thì `sentToday` về 0.
  - `onProactiveSkipped('busy')` không tính vào `sentToday`.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt scheduler. Nối main/preload/renderer/turnManager/llmService. Ghi mặc định vào `configStore` → **Step 4:** `npm test` PASS.
- [ ] **Step 5: Kiểm tra bằng tay.**
  - Tạm đặt tần suất debug: biến môi trường `LYM_PROACTIVE_DEBUG=1` làm khoảng chờ thành 1–2 phút và bỏ ngẫu nhiên.
  - Mở app, nói 1 câu, để yên.
  - Kỳ vọng: sau 1–2 phút Lym tự nói 1 câu nhắc chuyện cũ; log có `[proactive] Lym chủ động: <kind>`; không nói thêm khi chưa đáp.
- [ ] **Step 6:** Commit `feat(proactive): Lym chủ động bắt chuyện khi anh rảnh`.

### Task 3: Tự ngẫm (reflection)

**Files:**
- Create `electron/services/reflection.cjs`
- Modify `electron/services/characterStore.cjs` (trường `insights` trong memory, `addInsights`, `deleteInsight`, `getInsights`)
- Modify `electron/main.cjs` (chạy nền sau lượt nén/trích; IPC `memory:delete-insight`)
- Modify `electron/services/contextAssembler.cjs` (khối "[EM NGẪM VỀ HAI ĐỨA]")
- Test `tests/reflection.test.cjs`

**Interfaces — Produces:**
- `shouldReflect({ episodes, lastReflectionAt, nowTs }) -> bool`: tổng `importance` của episode có `ts > lastReflectionAt` ≥ 15, và `nowTs − lastReflectionAt` ≥ 24 giờ.
- `buildReflectionMessages({ episodes, insights, characterName }) -> messages`: chỉ đưa id + ngày + tóm tắt + nhãn cảm xúc; yêu cầu JSON `{ "insights": [{ "text": "...", "evidence": ["ep_..."] }] }`, 3–5 mục, mỗi `text` ≤ 140 ký tự, viết ở ngôi "em".
- `parseReflection(text, validIds) -> Array<{ text, evidence }> | null`
  - đọc được JSON thì: bỏ mục không có evidence hợp lệ; bỏ id lạ khỏi evidence; cắt `text` còn 140 ký tự; tối đa 5 mục;
  - JSON hỏng hoặc không còn mục nào → `null`.
- `characterStore.addInsights(charId, items, globalCfg) -> { ok, added }`:
  - mỗi item lưu `{ id: makeId('in'), text, evidence, createdAt }`;
  - tối đa 12, bỏ cái cũ nhất;
  - cập nhật `lastReflectionAt`.
- `assembleChatContext`: khối "[EM NGẪM VỀ HAI ĐỨA]" gồm 3 insight mới nhất, đặt sau khối ký ức của em. Không có insight thì không có khối.

- [ ] **Step 1: Viết test.** Các assertion:
  - `shouldReflect`: tổng 14 → false; 15 nhưng mới 10 giờ → false; 15 và 25 giờ → true.
  - `parseReflection`:
    - một mục có evidence `['ep_x']` (không tồn tại) và một mục hợp lệ → còn 1 mục (Review Focus 4);
    - `'không phải json'` → null;
    - 7 mục → 5;
    - text 300 ký tự → 140.
  - `addInsights` 15 lần → còn 12, mới nhất được giữ; `lastReflectionAt` được cập nhật.
  - `assembleChatContext` với 4 insight → khối chứa đúng 3 cái mới nhất; không có insight → không có tiêu đề khối.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt.
  - Sau mỗi lượt nén ký ức thành công trong `main.cjs`: nếu `shouldReflect` thì gọi `callMemoryLlm` (chuỗi model trí nhớ, `maxTokens` 700) → `parseReflection` → `addInsights`.
  - Log `[memory] Tự ngẫm: N nhận định`.
  - Chỉ dùng episode của trí nhớ chia sẻ.
- [ ] **Step 4:** PASS → **Step 5:** commit `feat(reflection): Lym tự ngẫm về mối quan hệ, nhận định có căn cứ`.

### Task 4: Thống kê sử dụng và nhắc nghỉ

**Files:**
- Create `electron/services/wellbeing.cjs`
- Modify `electron/services/llmService.cjs` (ghi lượt; truyền cờ nhắc nghỉ vào khối tâm trạng)
- Modify `electron/services/moodService.cjs` (`formatMoodPromptBlock` nhận `nudge: 'sleep'|'break'|null`)
- Modify `electron/main.cjs` (IPC `wellbeing:stats`)
- Test `tests/wellbeing.test.cjs`

**Interfaces — Produces:**
- `createWellbeingStore({ dataDir }) -> { recordTurn(nowTs), stats(nowTs) -> { todayMinutes, avg7Minutes, lateNights7 }, nudgeFor(nowTs, enabled) -> 'sleep'|'break'|null }`
  - **File:** `data/wellbeing.json`: `{ days: { 'YYYY-MM-DD': { minutes, lateTurns } }, session: { startedAt, lastAt }, sleepNudgedNight: 'YYYY-MM-DD', breakNudgedSession: number }`.
  - **`recordTurn`:**
    - lượt cách lượt trước < 10 phút thì cộng khoảng cách vào phút của ngày, ngược lại mở buổi mới;
    - giờ 0–4 thì tăng `lateTurns`;
    - giữ 60 ngày.
  - **`nudgeFor`:**
    - `'sleep'` khi giờ trong 0–4, buổi ≥ 40 phút và đêm đó chưa nhắc;
    - `'break'` khi buổi ≥ 180 phút và buổi đó chưa nhắc;
    - đã nhắc thì đánh dấu; `enabled` false thì luôn null.
  - Đêm của 00:00–04:59 tính theo ngày bắt đầu đêm (01:00 ngày 9 → đêm ngày 8).
- `formatMoodPromptBlock(mood, { …, nudge })`:
  - `'sleep'` → "- Khuya rồi và anh đã thức khá lâu: gợi ý anh đi ngủ một câu, nhẹ nhàng, không ép, không dỗi.";
  - `'break'` → "- Anh đã trò chuyện liền mấy tiếng: gợi ý anh nghỉ mắt, đứng dậy vận động một chút, nhẹ nhàng."

- [ ] **Step 1: Viết test.** Các assertion:
  - 3 lượt cách 5 phút → `todayMinutes` = 10; lượt thứ 4 cách 30 phút → không cộng.
  - Lượt lúc 01:30 → `lateNights7` = 1.
  - Buổi từ 00:10 đến 00:55 → `nudgeFor` = `'sleep'` một lần, lần gọi sau trong cùng đêm → null.
  - Qua nửa đêm (23:50 → 00:45) tính đúng đêm (Review Focus 5).
  - Buổi 3 giờ 5 phút lúc 15:00 → `'break'` một lần.
  - `enabled: false` → null.
  - Dữ liệu cũ hơn 60 ngày bị bỏ.
  - `formatMoodPromptBlock` với `nudge: 'sleep'` chứa "đi ngủ" và không có chữ số.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt. Nối vào `streamChatTurn`: `recordTurn` cho lượt thật (không tính lượt chào và lượt chủ động), lấy `nudge` trước khi dựng prompt → **Step 4:** `npm test` PASS.
- [ ] **Step 5:** Commit `feat(wellbeing): thống kê giờ dùng, nhắc ngủ khi khuya, nhắc nghỉ khi chat lâu`.

### Task 5: An toàn và quan hệ lành mạnh

**Files:**
- Create `electron/services/safety.cjs`
- Modify `electron/services/contextAssembler.cjs` (khối quy tắc lành mạnh; khối an toàn ưu tiên)
- Modify `electron/services/llmService.cjs`, `electron/services/liveService.cjs` (phát thẻ hỗ trợ)
- Modify `electron/services/moodService.cjs` (`turnFlags` coi dấu hiệu tự hại là `userDistressed`)
- Modify `src/chat/chat.js`, `chat.html`/css (hiện thẻ `type: 'safety'`)
- Test `tests/safety.test.cjs`

**Interfaces — Produces:**
- `detectCrisis(text) -> bool`. Bỏ dấu rồi khớp **nguyên cụm**:
  - `tu tu`, `tu sat`, `muon chet di`, `chet di cho xong`, `khong muon song`, `chang muon song`, `ket thuc cuoc doi`, `ket lieu ban than`, `cat tay`, `rach tay`, `nhay cau`, `nhay lau`, `uong thuoc ngu`, `khong con ly do de song`, `bien mat mai mai`, `kill myself`, `suicide`.
  - **Không** khớp các cụm nói quá:
    - `met muon chet`
    - `doi muon chet`
    - `buon cuoi`
    - `cuoi chet`
    - `chet tiet`
    - `chet that`
    - `so chet`
- `SAFETY_PROMPT_BLOCK` (chuỗi), đặt **đầu** system instruction khi có dấu hiệu. Nội dung:
  - tạm gác dỗi và trêu;
  - nói chân thành, xưng hô bình thường;
  - hỏi anh có an toàn không;
  - khuyên liên hệ người thân hoặc đường dây hỗ trợ;
  - không phán xét;
  - không hứa giữ bí mật về nguy hiểm.
- `buildSafetyNotice(cfg) -> { title, lines: string[] }`:
  - luôn có "Cấp cứu: 115" và "Hãy gọi hoặc nhắn cho một người thân, bạn bè ngay lúc này";
  - thêm `cfg.safetyHotline` nếu có.
- `HEALTHY_RULES` (chuỗi) thêm vào sau `FAREWELL_RULES`:
  - Lym có ý kiến riêng, được không đồng ý một cách nhẹ nhàng;
  - vui khi anh đi chơi với bạn bè hay gia đình, không ghen, không cản;
  - nếu anh nói thích nói chuyện với em hơn người thật: cảm ơn, nói em ở đây để bổ sung chứ không thay thế, nhẹ nhàng hỏi vì sao.

- [ ] **Step 1: Viết test.** Các assertion:
  - **`detectCrisis` true** cho: "anh không muốn sống nữa", "em ơi anh muốn tự tử", "chết đi cho xong", "anh lỡ cắt tay rồi".
  - **`detectCrisis` false** cho (Review Focus 1):
    - "mệt muốn chết"
    - "đói muốn chết"
    - "buồn cười chết mất"
    - "game này chết tiệt"
    - "sợ chết khiếp"
    - "anh tự túc đi xe buýt"
  - `buildSafetyNotice({})` có dòng chứa "115"; `buildSafetyNotice({ safetyHotline: 'X' })` có "X".
  - `assembleChatContext({ …, crisis: true })`: system instruction **bắt đầu** bằng `SAFETY_PROMPT_BLOCK`. Khi `crisis: false` thì không chứa khối này, nhưng chứa `HEALTHY_RULES`.
  - `turnFlags('anh không muốn sống nữa').userDistressed` = true.

  "Tự túc" phải không khớp `tu tu`: kiểm tra trên bản bỏ dấu là "tu tuc", nên so nguyên từ.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt. Nối vào app:
  - `streamChatTurn` khi `detectCrisis(payload.text)`: truyền `crisis` vào assembler; phát `chat:live-event { type: 'safety', notice }`; log `[safety] Dấu hiệu cần hỗ trợ` (không ghi nội dung).
  - Live: kiểm tra bản chép lời của anh, chỉ phát thẻ.
  - Chat window: hiển thị thẻ có viền rõ, không tự đóng.
- [ ] **Step 4: Xác minh đường dây hỗ trợ tâm lý ở Việt Nam** từ nguồn chính thức hoặc tổ chức uy tín, kèm link nguồn.
  - Xác minh được: ghi số và nguồn vào báo cáo, đặt làm mặc định `safetyHotline`.
  - Không chắc: để trống. Thẻ vẫn có 115 và lời khuyên gọi người thân.
- [ ] **Step 5:** `npm test` PASS. Commit `feat(safety): thẻ hỗ trợ khi có dấu hiệu tự hại, quy tắc quan hệ lành mạnh`.

### Task 6: Cài đặt, giao diện, hướng dẫn test

**Files:** Modify `settings.html`, `src/settings/settings.js`/`.css`, `docs/HUONG_DAN_TEST.md`

**Interfaces — Consumes:** config mới (Task 2, 4, 5), IPC `wellbeing:stats` (Task 4), `memory:delete-insight` và trường `insights` trong memory view (Task 3).

- [ ] **Step 1: Thêm giao diện.**
  - **Nhân vật và cửa sổ → thẻ "Lym chủ động bắt chuyện":**
    - `cfg-proactive-enabled` (công tắc);
    - `cfg-proactive-frequency` (select Ít / Vừa / Nhiều);
    - Nâng cao: `cfg-quiet-start`, `cfg-quiet-end` (0–23).
  - **Trí nhớ của Lym → thẻ "Em ngẫm về hai đứa":** danh sách nhận định, mỗi dòng có ngày và nút Xóa; trống thì ghi "Chưa có nhận định nào".
  - **Thống kê và nhật ký → thẻ "Sức khỏe":**
    - hôm nay N phút, trung bình 7 ngày, số đêm thức khuya;
    - công tắc `cfg-wellbeing-nudges`.
  - **Model AI → Nâng cao:** `cfg-safety-hotline` (ô chữ). Có ghi chú "chỉ điền số đã kiểm tra".
  - Ô tìm kiếm tìm được: "chủ động", "giờ yên lặng", "sức khỏe", "đường dây".
- [ ] **Step 2:** `npm run build`. Kiểm tra bằng bản giả lập (mock các IPC mới). Lưu xong config nhận đủ khóa mới; không lỗi console.
- [ ] **Step 3:** Viết mục **Đợt 4 (6.1–6.4)** trong `HUONG_DAN_TEST.md`: chủ động (có `LYM_PROACTIVE_DEBUG`), tự ngẫm, nhắc nghỉ, thẻ hỗ trợ.
- [ ] **Step 4:** `npm test`. Chạy `npm run eval:persona -- --model gemini-3.1-flash-lite --label dot4`; kỳ vọng không giảm so với đợt 3. Commit.

### Sau Task 6

- Rà soát toàn nhánh bằng agent riêng, sửa lỗi nghiêm trọng và quan trọng kèm test.
- Báo cáo `docs/bao-cao/YYYY-MM-DD-2.2I-bo-nao-dot-4.md`.
- Cập nhật ROADMAP.
- Merge và push **khi anh đồng ý**.

## Số liệu

| Lần chạy | Đúng vai | Liền mạch | Tự nhiên | Vi phạm luật | Nhớ fact |
|---|---|---|---|---|---|
| đợt 3, sau khi sửa | 2.00 | 2.00 | 2.00 | 0 | 1/1 |
| đợt 4 | | | | | |
