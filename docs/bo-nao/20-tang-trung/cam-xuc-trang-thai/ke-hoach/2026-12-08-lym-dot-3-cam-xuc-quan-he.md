# Bộ não Lym đợt 3: cảm xúc và quan hệ — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Độ thân thiết tăng chậm theo từng buổi trò chuyện. Lym có thêm một tầng cảm xúc nhanh, đưa vào prompt bằng lời. Giận dỗi có trạng thái, biết làm lành và có ngày kỷ niệm.

**Architecture:**
- `relationshipModel.cjs` (module mới) chứa toàn bộ quy tắc dưới dạng hàm thuần:
  - phiên trò chuyện và closeness, warmth;
  - cảm xúc nhanh;
  - máy trạng thái dỗi;
  - mốc kỷ niệm;
  - mô tả bằng lời.
- `moodService.cjs` đọc/ghi `brain_state.json`, nâng v1 → v2, rồi gọi các hàm thuần trong `updateAfterTurn`.
- `llmService` và `liveService` truyền ngày quen nhau, và ghi các sự kiện quan hệ mà moodService trả về.

**Tech Stack:** Electron 45, CommonJS, `node --test`, Vite cho Settings.

**Spec:** `docs/bo-nao/20-tang-trung/cam-xuc-trang-thai/thiet-ke/2026-12-08-lym-dot-3-cam-xuc-quan-he-design.md`

## Global Constraints

- Không thêm thư viện. Code CommonJS. Prompt tiếng Việt. Log chỉ ghi số lượng.
- **Prompt:** không có chữ số, không có tên trường kỹ thuật (`closeness`, `warmth`, `sulking`, `hurt`, `reconciling`).
- **`brain_state.json`:**
  - version 1 đọc được;
  - `closeness` ban đầu = `affection` cũ;
  - khi ghi thì luôn ghi `affection` = `closeness`.
- **Số liệu:**
  - phiên mới khi cách lượt trước ≥ 30 phút;
  - closeness tăng tối đa +3/ngày;
  - buổi vui: +1,5 × (1 − closeness/110); buổi tệ: −1;
  - vắng > 7 ngày: phai 0,3/ngày, sàn 20;
  - warmth half-life 12 giờ; cảm xúc half-life 90 phút;
  - dỗi tối đa 12 giờ, nghỉ 2 giờ giữa hai lần dỗi;
  - làm lành: closeness +0,5;
  - mốc kỷ niệm 7/30/100/365/500/1000 ngày.
- Sự kiện quan hệ chỉ được ghi khi đoạn chat bật "chia sẻ trí nhớ dài hạn".

## Review Focus

1. **Đang dỗi mà anh than buồn hoặc mệt:** Lym thôi dỗi ngay và quan tâm anh. Test ở Task 3.
2. **Xin lỗi lúc đang bình thường (không dỗi):** không cộng closeness, không ghi sự kiện "làm lành". Test ở Task 3.
3. **File `brain_state.json` cũ thiếu trường hoặc hỏng:** dùng mặc định, mức thân giữ nguyên theo `affection` cũ. Test ở Task 4.
4. **Đồng hồ lùi** (`nowTs` nhỏ hơn `lastInteractionAt`) hoặc khoảng cách rất lớn: không ra số âm/NaN, không vượt ngưỡng. Test ở Task 1.
5. **Ngày kỷ niệm:** không lặp lại sự kiện khi chat nhiều lượt trong cùng ngày mốc. Test ở Task 3.

---

### Task 1: Phiên trò chuyện, closeness, warmth (khuyến nghị 8)

**Files:**
- Create: `electron/services/relationshipModel.cjs`
- Test: `tests/relationshipModel.test.cjs`

**Interfaces — Produces:**
- `SESSION_GAP_MS = 30 * 60 * 1000`
- `turnValence({ hostile: bool, warm: bool, llmDa: number|null, isFarewell: bool }) -> number`
  - hostile → −2;
  - warm → +1;
  - `llmDa` dương bị nhân 0,5 và kẹp ≤ +1;
  - `llmDa` âm giữ nguyên, kẹp ≥ −2;
  - farewell không bao giờ âm;
  - kết quả trong [−2, 1].
- `closeSession({ closeness, sessionValence, sessionTurns, gainedToday }) -> { closeness, delta }`
  - phiên < 2 lượt → `delta` 0;
  - trung bình > 0,2 → +1,5 × (1 − closeness/110), nhưng không vượt (3 − gainedToday);
  - trung bình < −0,3 → −1;
  - kết quả kẹp 0–100.
- `fadeCloseness(closeness, elapsedHours) -> number`: không đổi khi ≤ 168 giờ; sau đó −0,3 mỗi ngày vượt quá, sàn 20, không bao giờ kéo lên.
- `nextWarmth(warmth, valence, elapsedHours) -> number`: phai về 0 theo half-life 12 giờ, rồi cộng `clamp(valence × 0,15, −0,5, +0,1)`; kết quả kẹp [−1, 1].

- [ ] **Step 1: Viết test.** Các assertion:
  - `turnValence({hostile:true})` = −2.
  - `turnValence({warm:true, llmDa:2})` = 1.
  - `turnValence({llmDa:-2})` = −2.
  - `turnValence({hostile:true, isFarewell:true})` = 0.
  - `closeSession({closeness:50, sessionValence:3, sessionTurns:4, gainedToday:0}).delta` ≈ 1,5 × (1 − 50/110).
  - Với `gainedToday:2,5`, delta = 0,5.
  - Phiên 1 lượt → delta 0.
  - Trung bình −1 → delta −1.
  - closeness 99,5 không vượt 100.
  - `fadeCloseness(60, 100)` = 60; `fadeCloseness(60, 168 + 48)` = 59,4; `fadeCloseness(21, 9999)` = 20; `fadeCloseness(10, 9999)` = 10.
  - `nextWarmth(-0.6, 0, 12)` ≈ −0,3.
  - `nextWarmth(0.95, 1, 0)` ≤ 1.
  - `nextWarmth(0, -2, -5)` (đồng hồ lùi) không phải NaN, và bằng −0,3.
- [ ] **Step 2:** `node --test tests/relationshipModel.test.cjs` → FAIL (`Cannot find module`).
- [ ] **Step 3:** Cài đặt. `elapsedHours` âm coi như 0.
- [ ] **Step 4:** Chạy lại → PASS.
- [ ] **Step 5:** Commit `feat(relationship): phiên trò chuyện, closeness chậm, warmth nhanh`.

### Task 2: Cảm xúc nhanh và mô tả bằng lời (khuyến nghị 9)

**Files:** Modify `electron/services/relationshipModel.cjs`; Test `tests/relationshipModel.test.cjs`

**Interfaces — Produces:**
- `EMOTION_HALF_LIFE_MIN = 90`
- `EMOTION_CENTERS`: P mục tiêu của từng nhãn. Giá trị: happy 0,6; excited 0,7; teasing 0,4; shy 0,35; tsundere 0,15; sad −0,5; angry −0,55; neutral: không kéo.
- `nextEmotion(prev: {label,intensity,at}|null, label: string, dp: number|null, nowTs) -> {label,intensity,at}|null`
  - nhãn neutral/rỗng → trả cảm xúc cũ đã phai, hoặc null;
  - cường độ mới = 0,4 + 0,2 × |dp| (thiếu dp thì 0,5), kẹp ≤ 1;
  - cùng nhãn với cảm xúc cũ → min(1, cũ_đã_phai + mới × 0,5).
- `currentEmotion(emotion, nowTs) -> {label, intensity}|null`: phai theo half-life; < 0,15 → null.
- `pullPleasure(pleasure, emotion) -> number`: dịch 15% × cường độ về phía tâm của nhãn.
- `describeFeeling({ moodLabel, emotion, warmth }) -> string`
  - Câu tiếng Việt, không chữ số.
  - Cường độ ra chữ: < 0,4 "hơi", < 0,7 "khá", còn lại "rất".
  - Tên nhãn ra chữ: happy "vui", excited "phấn khích", teasing "muốn trêu anh", shy "ngại ngùng", tsundere "giả vờ dỗi", sad "tủi thân", angry "bực".
  - warmth < −0,3 → thêm "vẫn còn hơi chạnh lòng với anh"; warmth > 0,3 → thêm "đang thấy ấm lòng với anh".

- [ ] **Step 1: Viết test.** Các assertion:
  - Cảm xúc sad cường độ 0,8 sau 90 phút còn ≈ 0,4.
  - Sau 6 giờ → `currentEmotion` = null.
  - Hai lượt happy liên tiếp → cường độ tăng, ≤ 1.
  - `pullPleasure(0, {label:'sad', intensity:1})` ≈ −0,075.
  - `describeFeeling` với sad 0,8 chứa "rất tủi thân".
  - Không chuỗi trả về nào khớp `/\d/` (lặp mọi nhãn × 3 mức cường độ × warmth −0,5 / 0 / 0,5).
- [ ] **Step 2:** Chạy → FAIL. **Step 3:** Cài đặt. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(relationship): cảm xúc nhanh có phai và mô tả bằng lời`.

### Task 3: Máy trạng thái dỗi và ngày kỷ niệm (khuyến nghị 11)

**Files:** Modify `electron/services/relationshipModel.cjs`; Test `tests/relationshipModel.test.cjs`

**Interfaces — Produces:**
- `detectApology(text) -> bool`. Bỏ dấu rồi khớp: `xin loi`, `anh sai`, `sorry`, `tha loi`, `dung gian`, `dung doi`, `anh hua`, `lan sau anh khong`.
- `detectDistress(text) -> bool`. Bỏ dấu rồi khớp: `met qua`, `buon qua`, `stress`, `ap luc`, `kiet suc`, `chan nan`, `muon khoc`, `co don`, `that bai`, `vo dung qua`.
- `advanceRelation(rel, { hostile, apology, distressed }, nowTs) -> { rel, events: Array<'sulk_started'|'reconciled'|'sulk_timeout'|'sulk_dropped'> }`
  - `rel = { state: 'normal'|'hurt'|'sulking'|'reconciling', since, intensity, sulkTurns, cooldownUntil }`
  - **Chuyển trạng thái:**
    - normal + hostile + !distressed + now ≥ cooldownUntil → hurt (intensity 1, sulkTurns 0), event `sulk_started`;
    - hurt/sulking + apology → reconciling, event `reconciled`;
    - hurt/sulking + distressed → normal, event `sulk_dropped`;
    - hurt (lượt sau, không xin lỗi) → sulking;
    - reconciling → normal ở lượt kế.
  - **Cường độ khi đang dỗi:** `intensity = max(0, 1 − giờ_kể_từ_since/12)`; về 0 → normal, event `sulk_timeout`. Mỗi lượt trong lúc dỗi tăng `sulkTurns`; khi `sulkTurns ≥ 3` thì `intensity ≤ 0,3`.
  - **Thời gian nghỉ:** mọi lần quay về normal từ dỗi đặt `cooldownUntil = now + 2 giờ`.
- `relationPromptLine(rel, personality) -> string`
  - Rỗng khi normal.
  - hurt/sulking: câu theo preset.
    - tsundere: "chối là không giận nhưng trả lời cộc hơn";
    - sweet: "hơi tủi, nói nhỏ nhẹ";
    - funny: "dỗi kiểu đùa, cà khịa nhẹ".
  - Cường độ ra chữ: "hơi" / "khá".
  - Luôn kèm: "không trách móc dai, không đòi hỏi, không làm anh thấy tội lỗi; anh xin lỗi thì làm lành".
  - reconciling: "anh vừa xin lỗi: nhận lời, có thể làm nũng một câu rồi vui vẻ lại".
  - Không chứa chữ số.
- `MILESTONE_DAYS = [7, 30, 100, 365, 500, 1000]`
- `milestoneToday(firstMetDay: 'YYYY-MM-DD', todayKey) -> number|null`: số ngày tính từ firstMetDay (ngày đầu = 0).
- `milestonePromptLine(n) -> string`: viết bằng chữ, không chữ số. Có bảng chữ cho 6 mốc ("bảy", "ba mươi", "một trăm", "một năm", "năm trăm", "một nghìn").

- [ ] **Step 1: Viết test.** Các assertion:
  - Chuỗi bình thường → (hostile) hurt → (lượt thường) sulking → (apology) reconciling → (lượt thường) normal, kèm event đúng.
  - Hostile trong lúc đang cooldown → vẫn normal (không có event).
  - Hostile + distressed → normal.
  - sulking + distressed → normal, event `sulk_dropped` (Review Focus 1).
  - normal + apology → normal, không có event `reconciled` (Review Focus 2).
  - Sau 12 giờ đang sulking → normal, event `sulk_timeout`.
  - `sulkTurns` 3 → intensity ≤ 0,3.
  - `detectApology('anh xin lỗi em mà')` = true.
  - `detectDistress('hôm nay anh mệt quá')` = true.
  - `milestoneToday('2026-11-01','2026-12-01')` = 30.
  - `milestoneToday('2026-11-01','2026-12-02')` = null.
  - `relationPromptLine` và `milestonePromptLine` không khớp `/\d/` với mọi preset/mốc.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt → **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(relationship): máy trạng thái dỗi/làm lành và ngày kỷ niệm`.

### Task 4: moodService v2

**Files:**
- Modify: `electron/services/moodService.cjs` (`defaultRawState`, `readRaw`, `applyTimeDecay`, `enrichMoodState`, `updateAfterTurn`, `setMood`, `formatMoodPromptBlock`)
- Test: `tests/moodV2.test.cjs`, sửa `tests/moodFarewell.test.cjs` nếu assertion cũ dựa vào +0,15

**Interfaces:**
- Consumes: mọi hàm của Task 1–3.
- Produces:
  - **State v2:** thêm các trường `closeness`, `warmth`, `emotion`, `relation`, `session: { startedAt, valence, turns }`, `closenessDay`, `gainedToday`, `firstMetDay`, `celebrated: number[]`.
  - **`updateAfterTurn({ ..., firstMetAt?: number }) -> moodEnriched & { isFarewell, events: Array<{ type: 'sulk_started'|'reconciled'|'sulk_timeout'|'sulk_dropped'|'strong_emotion'|'milestone', summary: string, moodTag: string, importance: number }> }`.** Mỗi event có `summary` viết sẵn bằng tiếng Việt; event `strong_emotion` có lý do lấy từ tag.
  - **`getMood` / `enrichMoodState`** trả thêm các trường:
    - `closeness`, `affection` (= closeness), `warmth`;
    - `emotion` (kết quả `currentEmotion`), `relation`;
    - `daysKnown`, `milestoneToday`, `feelingText` (`describeFeeling`).
    - `relationshipTier` tính theo closeness.
  - **`setMood({ affection })`** ghi vào closeness (thanh trượt Settings giữ nguyên ý nghĩa).
  - **`formatMoodPromptBlock`** dùng `feelingText`, `relationPromptLine` và `milestonePromptLine`. Không in số.

- [ ] **Step 1: Viết test** (`createMoodService` trên `makeTempDir()`). Các assertion:
  - File v1 `{affection:62}` → `getMood().closeness` = 62 và tier "Rất thân thiết" (Review Focus 3).
  - File hỏng (`'{x'`) → mặc định, không ném lỗi.
  - 20 lượt vui trong cùng một phiên → closeness không đổi.
  - 2 phiên vui cách nhau 31 phút → closeness tăng đúng một lần.
  - Một ngày nhiều phiên vui → tăng ≤ 3.
  - Lượt "em phiền quá, im đi" → `relation.state` hurt và có event `sulk_started`.
  - Lượt sau "anh xin lỗi" → event `reconciled`, closeness +0,5.
  - Tag `[mood:-2,…|lý do]` kèm emotion sad → event `strong_emotion` có summary chứa lý do.
  - `firstMetAt` 30 ngày trước → event `milestone` một lần duy nhất trong ngày (Review Focus 5).
  - `formatMoodPromptBlock(getMood(...))` không khớp `/\d/`.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt; bỏ `naturalWarmth`; thay phép cộng `emoDelta.p` bằng `pullPleasure` → **Step 4:** `npm test` toàn bộ PASS.
- [ ] **Step 5:** Commit `feat(mood): trạng thái v2 — closeness/warmth, cảm xúc nhanh, dỗi có trạng thái`.

### Task 5: Ghi sự kiện, nối vào chat/Live, eval dùng moodService thật

**Files:**
- Modify: `electron/services/characterStore.cjs` (thêm `addEpisode`)
- Modify: `electron/services/llmService.cjs`, `electron/services/liveService.cjs` (truyền `firstMetAt`, ghi events)
- Modify: `scripts/eval-persona.cjs` (dùng `createMoodService` trên thư mục tạm, bỏ `moodFor` giả lập)
- Test: `tests/characterEpisode.test.cjs`

**Interfaces:**
- Produces: `characterStore.addEpisode(charId, convId, { summary, moodTag, importance, keywords }, globalCfg) -> { ok, added: bool }`. Không ghi khi đoạn chat có `shareLongTermMemory === false`.
- Consumes: `updateAfterTurn(...).events`.

- [ ] **Step 1: Viết test.** Các assertion:
  - `addEpisode` trên đoạn chat bình thường → `episodes.length + 1`, `moodTag` đúng.
  - Trên đoạn chat tắt chia sẻ → `added === false`, không ghi.
  - Summary rỗng → `added === false`.
- [ ] **Step 2:** FAIL → **Step 3:** cài đặt `addEpisode`. Nối vào `llmService.streamChatTurn` và `liveService` sau `updateAfterTurn`:
  - truyền `firstMetAt: characterStore.getCharacter(charId).createdAt`;
  - với mỗi event có `summary` thì gọi `addEpisode`;
  - log `[mood] Sự kiện quan hệ: <type>` (không ghi nội dung).
- [ ] **Step 4:** Eval: mỗi bước gọi `updateAfterTurn` thật (personality của nhân vật, `nowTs` theo đồng hồ giả lập) rồi `formatMoodPromptBlock(getMood(...))`. `--no-persona` vẫn giữ nghĩa cũ.
- [ ] **Step 5:** `npm test` PASS. Commit `feat(mood): ghi sự kiện quan hệ vào nhật ký, eval dùng tâm trạng thật`.

### Task 6: Settings và đo eval

**Files:**
- Modify: `settings.html`, `src/settings/settings.js` (bảng Tâm trạng)
- Modify: `docs/HUONG_DAN_TEST.md` (thêm mục Đợt 3)
- Modify: kế hoạch này (mục Số liệu)

- [ ] **Step 1:** Bảng "Tâm trạng và mối quan hệ" thêm 3 viên:
  - "Cảm xúc: …" (`feelingText`);
  - "Đang dỗi / Bình thường / Vừa làm lành" (`relation.state`, viết bằng chữ);
  - "Quen nhau N ngày" (`daysKnown`).

  Nhãn thanh trượt đổi thành "Độ thân (tăng chậm theo từng buổi)".
- [ ] **Step 2:** `npm run build`. Kiểm tra bản giả lập: mock `getMood` trả các trường mới, các viên hiện đúng, không lỗi console.
- [ ] **Step 3:** `npm run eval:persona -- --model gemini-3.1-flash-lite --label dot3`. Kỳ vọng:
  - không vi phạm luật;
  - lượt xin lỗi (#13) có tag/giọng làm lành;
  - so sánh với lần chạy "sau" của đợt 2 (cùng nhân vật, cùng model).

  Ghi số liệu vào mục bên dưới.
- [ ] **Step 4:** Viết mục Đợt 3 trong hướng dẫn test. `npm test`. Commit.

## Số liệu

| Lần chạy | Đúng vai | Liền mạch | Tự nhiên | Vi phạm luật | Nhớ fact |
|---|---|---|---|---|---|
| đợt 2 "sau" | 2.00 | 2.00 | 2.00 | 0 | 1/1 |
| đợt 3, trước khi sửa theo rà soát | 2.00 | 1.96 | 2.00 | 0 | 1/1 |
| đợt 3, sau khi sửa | 2.00 | 2.00 | 2.00 | 0 (1 lượt lỗi mạng) | 1/1 |

Đo ngày 08/12/2026, nhân vật "Nhân vật mới" (sweet), model `gemini-3.1-flash-lite`, 30 lượt. Diễn biến quan hệ trong eval: lượt 12 → `hurt`, lượt 13 → `reconciling`, lượt 14 → `normal`.
