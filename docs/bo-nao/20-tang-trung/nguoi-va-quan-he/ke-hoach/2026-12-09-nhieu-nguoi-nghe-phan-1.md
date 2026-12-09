# Giai đoạn 3, phần 1: Lym nói chuyện với người nhà (kế hoạch)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Ngày: 2026-12-09 · Trạng thái: **✅ phần 1 đã merge vào `main` 09/12 (chưa push), chờ anh thử** ([báo cáo](../bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md)). Nhánh `feat/nhieu-nguoi-nghe`. Mã chặng 2.2L.

**Goal:** Người nhà ngồi cạnh máy nói vào micro thì Lym nhận ra, đổi xưng hô theo vai vế (cháu–bác, em–anh, chị–em), không lộ chuyện riêng của anh, và tự quay về nói chuyện riêng khi anh quay lại.

**Architecture:** Code quyết định ai đang nghe (máy trạng thái `solo / guest / shared`), một cổng lọc duy nhất cắt dữ liệu riêng **trước** khi ghép prompt, một nhánh ghép prompt riêng cho lúc có khách (nhánh `solo` giữ nguyên từng byte), và một bộ soát câu bằng luật sau khi model viết. Danh sách người dùng chung cho mọi nhân vật, quan hệ họ hàng suy ra bằng đồ thị nhỏ trong code.

**Tech Stack:** Electron 45, CommonJS ở `electron/services/`, renderer ESM ở `src/` (Vite), test `node --test tests/`. Không thêm thư viện.

**Spec:** [thiết kế](../thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md), **mục 20 là bản anh chốt 09/12 và sửa đè các mục khác**; mục 21 (bộ quy tắc ứng xử theo phong tục), 22 (chấm câu cho người nhà), 23 (an toàn cho mọi người), 24 (Lym tự phân loại chuyện nào được kể). Nghiên cứu: [nhân cách nhiều vai](../../../01-nghien-cuu/nhan-cach-nhieu-vai/), [nhận giọng và xưng hô](../../../01-nghien-cuu/nhan-giong-xung-ho/).

## Dựa vào đâu

| Phần | Căn cứ | Dùng lại code nào |
|---|---|---|
| Lọc bằng code, không dặn bằng lời | ConfAIde (GPT-4 lộ 39% khi chỉ dặn), MuPPET (nhiều người nghe lộ gấp 2–3 lần, model nhỏ không được lời dặn cứu), CIMemories | `contextAssembler.selectRelevantFacts`, `selectRelevantEpisodes` |
| Lõi một, khung nhiều | PsyAgent, "Beyond Static Persona Consistency" | `personaCore.buildCoreBlock`, bảng `CORE` |
| Phân quyền theo người | EP-Mem (đúng 22% → 68%), AFA (35,7% → 61,3%) | `characterStore.normalizeFact` |
| Suy quan hệ bằng code | KinshipQA (model rơi còn 18,9% ở 4 bước khi có luật văn hoá) | |
| Soát câu bằng luật | Bộ Duyen PR1–PR4 (báo cáo xưng hô) | `personaEval.ruleCheck`, `TOI_BAN`, `countSentences` |
| Bộ quy tắc ứng xử theo phong tục | Bộ tiêu chí ứng xử trong gia đình (QĐ 224/2022), Hồ Thị Kiều Oanh 2010, Nguyễn Hòa 2018, Hồ Xuân Mai 2012 ([ghi chú](../../../01-nghien-cuu/nhan-cach-nhieu-vai/ghi-chu/ung_xu_nguoi_viet.md)) | khuôn `personaCore` (values, rules, samples), `reactionRulesBlock` |
| Chấm câu và an toàn cho người nhà | Như lượt của anh (2.2I-AT, 2.2I bổ sung 2) | `appraisalService`, `userAppraisal.parseAppraisal`, `safety.detectCrisis`, `SUPPORT_CARD` |

## Global Constraints

- Không thêm thư viện. Dịch vụ mới viết CommonJS trong `electron/services/`.
- Test không gọi mạng, không ghi vào `data/` thật: mọi store nhận `dataDir`, test dùng `makeTempDir()` trong `tests/helpers.cjs`.
- File Windows dùng CRLF; sửa bằng công cụ Edit, không dùng heredoc cho regex.
- **Prompt `solo` phải giống từng byte so với trước** khi không có dòng nào của khách trong lịch sử.
- Mọi chỗ không chắc rơi về phía **kín** (chế độ hạn chế, fact không được thấy).
- Log (`telemetry`) chỉ ghi mã và số lượng, không tên người, không nội dung câu nói.
- Tên trường JSON camelCase: `about`, `saidBy`, `knownBy`, `audience`, `sensitivity`, `heardIn`, `participants`, `person`, `speaker`, `present`.
- Model chat 3.5 Flash Lite (15/phút, 500/ngày). Sinh lại câu tối đa **một lần** mỗi lượt.
- Lym giới thiệu với người mới: "bạn gái ảo của anh {tên}" (`{tên}` trống thì "của anh ấy").
- Bảng xưng hô theo thiết kế mục 20.2. Khung: `partner`, `elder`, `senior`, `younger`, `friend`, `stranger`.
- `cfg.audienceIdleMinutes` mặc định 10; `cfg.audienceVoiceSwitch` mặc định `true`.
- Khối ứng xử với khách tối đa **520 token** (`CONDUCT_TOKEN_CAP`); chỉ bộ luật của đúng nhóm người đang nghe; luật Tết/giỗ chỉ khi câu có từ khoá. Không gọi model nào **trước** khi trả lời ngoài model chat (chấm câu của khách chạy song song, không chờ).
- Phân loại chuyện được kể (thiết kế 24): chỉ chạy khi đã có ít nhất một người trong "Người thân"; lô 20 mẩu mỗi lượt gọi; từ khoá chỉ được **hạ** mức, không nâng; lỗi hay chưa phân loại thì `owner`; mẩu anh đặt tay không bao giờ bị phân loại lại.
- Nội dung bộ quy tắc ứng xử lấy đúng theo thiết kế mục 21 (anh đã duyệt hướng; câu chữ được chỉnh nhỏ cho gọn, không đổi ý).

## Review Focus

1. **Lịch sử chat ngay trước lúc chuyển** (anh vừa tâm sự rồi nói "em chào mẹ anh đi"): không dòng nào trước lúc chuyển được vào prompt của khách → test chim hoàng yến ở Task 7.
2. **Người có mặt cũng xưng "anh" với Lym** (anh trai, bạn nam) nói "anh hỏi em cái này": không được mở chuyện riêng → test ở Task 6.
3. **Câu kể quá khứ** ("hôm qua anh nói chuyện với mẹ anh") không được chuyển người nghe; **câu gõ không dấu** ("em chao me anh di") vẫn phải bắt → test ở Task 5.
4. **Chuyện mẹ kể lọt thành fact của anh** ("bác đau lưng lắm" bị lượt trích nền ghi thành "anh đau lưng") → test ở Task 3.
5. **App tắt rồi mở lại giữa lúc có khách**: vẫn ở chế độ hạn chế nếu chưa quá giờ im lặng; lời chào khi mở app không được dùng trí nhớ riêng → test ở Task 6 và Task 10.

---

## Cấu trúc file

| File | Mới/sửa | Trách nhiệm |
|---|---|---|
| `electron/services/relationFrames.cjs` | mới | Bảng khung (lễ phép, trêu, số câu, từ cấm, câu thể hiện theo preset, câu mẫu, câu an toàn) |
| `electron/services/conductCore.cjs` | mới | Bộ quy tắc ứng xử theo phong tục cho từng nhóm quan hệ: phép chung, điều coi trọng, luật "khi… thì…", theo độ thân, câu mẫu |
| `electron/services/privacyClassifier.cjs` | mới | Lym tự phân loại mỗi mẩu trí nhớ: chỉ anh / người nhà / ai cũng được; lớp chặn bằng từ khoá |
| `electron/services/guestCare.cjs` | mới | Chấm câu cho khách (lời nhắc, đọc thẻ `[khach:…]`), khối an toàn và thẻ hỗ trợ bản trung tính |
| `electron/services/kinGraph.cjs` | mới | Đồ thị quan hệ: kiểm cạnh, tìm đường, gọi tên quan hệ, gợi ý khung và xưng hô, cách nhắc người thứ ba |
| `electron/services/peopleStore.cjs` | mới | `data/people.json`: chủ (anh), người, cạnh quan hệ, trạng thái theo nhân vật |
| `electron/services/audienceState.cjs` | mới | Máy trạng thái người nghe, lưu `data/audience_state.json` |
| `electron/services/addresseeIntent.cjs` | mới | Bắt lời chuyển, lời trả, lời mời đổi xưng hô, lời chào về; đoán người nói theo xưng hô |
| `electron/services/audienceGate.cjs` | mới | `canSee`, `buildAudienceView`: lọc mọi kênh dữ liệu |
| `electron/services/audienceContext.cjs` | mới | Ghép prompt nhánh có khách |
| `electron/services/replyGuard.cjs` | mới | Soát câu sau khi model viết |
| `characterStore.cjs`, `selfMemoryStore.cjs` | sửa | Trường mới, mặc định kín |
| `factExtractor.cjs`, `memoryConsolidator.cjs`, `appraisalService.cjs`, `decisionService.cjs` | sửa | Bỏ dòng của khách khỏi các chuỗi phân tích lời anh |
| `llmService.cjs` | sửa | Nhánh lượt có khách trong `streamChatTurn` |
| `main.cjs`, `preload.cjs` | sửa | Luồng mỗi lượt, IPC, chặn chủ động/xem màn hình/Live khi có khách |
| `liveService.cjs`, `proactiveService.cjs` | sửa | Bắt lời chuyển trong Live; lý do im `guest` |
| `src/voice/turnManager.js`, `src/chat/chat.js`, `chat.html`, `src/hud/*` | sửa | Gửi nguồn câu (gõ/nói); nhãn "Đang nói với" và nút "Chỉ còn anh" |
| `settings.html`, `src/settings/settings.js` | sửa | Mục "👪 Người thân" |
| `scripts/eval-audience.cjs`, `electron/services/audienceEval.cjs` | mới | Bài đo bằng model thật (chạy tay, ít lượt) |

---

### Task 1: Khung quan hệ và đồ thị họ hàng

**Files:**
- Create: `electron/services/relationFrames.cjs`, `electron/services/kinGraph.cjs`
- Test: `tests/relationFrames.test.cjs`, `tests/kinGraph.test.cjs`

**Interfaces:**
- Produces:
  - `FRAMES`: object theo khung → `{ politeness: 'low'|'mid'|'high', teasing: 'slider'|'none'|'light'|'little', maxSentences: number, memoryScope: 'all'|'family'|'anyone', needsParticle: boolean, bannedWords: string[], expression: { sweet, tsundere, funny }: string, samples: { sweet, tsundere, funny }: string[2] (có chỗ `{self}`, `{other}`, `{owner}`), safeLine: string }`.
  - `frameOf(frameName) -> Frame` (tên lạ → `stranger`).
  - `kinGraph.validateEdge(doc, edge) -> { ok: boolean, reason?: 'self_loop'|'ancestor_cycle'|'third_bio_parent'|'unknown_node' }`.
  - `kinGraph.pathBetween(doc, from, to, maxHops = 4) -> string[] | null` (bước: `parent`, `child`, `spouse`, `sibling:older`, `sibling:younger`, `friend`, `colleague`).
  - `kinGraph.relationOf(doc, from, to) -> { key, vi, generation, side } | null` (`vi` ví dụ "mẹ", "bà nội", "chú", "anh họ").
  - `kinGraph.suggestAddress(doc, personId) -> { frame, self, other }` theo bảng mục 20.2.
  - `kinGraph.referTerm(doc, listenerId, targetId, ownerName) -> string` (Q11: theo vai người nghe).
  - `kinGraph.describeFor(doc, personId, max = 5) -> string[]` (câu tiếng Việt, chỉ cạnh `confirmed`, trong 2 bước).
  - Nút đặc biệt: `'owner'`, `'lym'`. Cạnh theo thiết kế 19.3 (`parent_of`, `spouse_of`, `sibling_of`, `friend_of`, `colleague_of`, `other`).

- [ ] **Step 1: Viết test hỏng**

```js
// tests/kinGraph.test.cjs
const doc = () => ({ owner: { name: 'Minh', birthYear: 1998 }, people: [
  { id: 'p_me', gender: 'f' }, { id: 'p_bo', gender: 'm' }, { id: 'p_lan', gender: 'f', birthYear: 2003 },
  { id: 'p_chu', gender: 'm' }, { id: 'p_hung', gender: 'm' }, { id: 'p_ba', gender: 'f' } ],
  relations: [
    { from: 'p_me', to: 'owner', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_bo', to: 'owner', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_me', to: 'p_lan', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_bo', to: 'p_lan', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_me', to: 'p_bo', type: 'spouse_of', confidence: 'confirmed' },
    { from: 'p_ba', to: 'p_bo', type: 'parent_of', kind: 'bio', confidence: 'confirmed' },
    { from: 'p_chu', to: 'p_bo', type: 'sibling_of', order: 'from_younger', confidence: 'confirmed' },
    { from: 'p_hung', to: 'owner', type: 'friend_of', confidence: 'confirmed' } ] });

test('quan hệ với anh: mẹ, em gái, bà nội, chú, bạn', () => {
  assert.equal(kg.relationOf(doc(), 'p_me', 'owner').vi, 'mẹ');
  assert.equal(kg.relationOf(doc(), 'p_lan', 'owner').vi, 'em gái'); // cùng cha mẹ, Lan sinh 2003, anh 1998
  assert.equal(kg.relationOf(doc(), 'p_ba', 'owner').vi, 'bà nội');
  assert.equal(kg.relationOf(doc(), 'p_chu', 'owner').vi, 'chú');
  assert.equal(kg.relationOf(doc(), 'p_hung', 'owner').vi, 'bạn');
});
test('gợi ý xưng hô theo bảng anh duyệt', () => {
  assert.deepEqual(kg.suggestAddress(doc(), 'p_me'), { frame: 'elder', self: 'cháu', other: 'bác' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_ba'), { frame: 'elder', self: 'cháu', other: 'bà' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_chu'), { frame: 'elder', self: 'cháu', other: 'chú' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_lan'), { frame: 'younger', self: 'chị', other: 'em' });
  assert.deepEqual(kg.suggestAddress(doc(), 'p_hung'), { frame: 'friend', self: 'em', other: 'anh' });
});
test('nhắc người thứ ba theo vai người nghe (Q11)', () => {
  assert.equal(kg.referTerm(doc(), 'p_lan', 'p_me', 'Minh'), 'mẹ em');
  assert.equal(kg.referTerm(doc(), 'p_me', 'owner', 'Minh'), 'anh Minh');
  assert.equal(kg.referTerm(doc(), 'p_me', 'p_bo', 'Minh'), 'bác trai');
});
test('cạnh tentative không dùng để xưng hô; từ chối vòng lặp và cha mẹ thứ ba', () => {
  const d = doc(); d.relations.push({ from: 'p_hung', to: 'owner', type: 'sibling_of', confidence: 'tentative' });
  assert.equal(kg.suggestAddress(d, 'p_hung').frame, 'friend');
  assert.equal(kg.validateEdge(doc(), { from: 'owner', to: 'p_me', type: 'parent_of' }).reason, 'ancestor_cycle');
  assert.equal(kg.validateEdge(doc(), { from: 'p_chu', to: 'owner', type: 'parent_of', kind: 'bio' }).reason, 'third_bio_parent');
});
test('vai trước tuổi: con của bác là anh/chị họ dù nhỏ tuổi hơn', () => {
  // thêm p_bac (sibling_of p_bo, order 'from_older'), p_tuan (con p_bac, gender 'm', birthYear 2005)
  // → relationOf(d, 'p_tuan', 'owner').vi === 'anh họ'; suggestAddress(d, 'p_tuan').other === 'anh'
});
test('cạnh có until (ly hôn) vẫn suy ra cha mẹ nhưng describeFor ghi "đã ly hôn"', () => {
  // đặt until: '2020' cho cạnh spouse_of me–bo → relationOf(d,'p_me','owner').vi === 'mẹ';
  // describeFor(d,'p_me').some(s => s.includes('đã ly hôn')) === true
});
test('người đã mất có dòng ranh giới', () => {
  // p_bo.deceased = true → describeFor(d,'p_me').some(s => s.includes('đã mất')) === true
});
```

`relationFrames.test.cjs`: mỗi khung có đủ trường; `frameOf('xyz') === FRAMES.stranger`; `FRAMES.elder.needsParticle === true`; `FRAMES.elder.bannedWords` gồm `'đồ ngốc'`, `'hừ'`, `'anh yêu'`; `FRAMES.friend.memoryScope === 'anyone'`; mọi `samples` thay `{self}`/`{other}` xong không còn dấu ngoặc nhọn.

- [ ] **Step 2: Chạy, thấy hỏng** — `node --test tests/kinGraph.test.cjs tests/relationFrames.test.cjs` → FAIL "Cannot find module".
- [ ] **Step 3: Viết `relationFrames.cjs` và `kinGraph.cjs`**
  - Bảng luật tới 3 bước tính từ anh, theo thiết kế 19.4 (ông bà nội ngoại; bác/chú/cô bên bố; bác/cậu/dì bên mẹ; thím, mợ, dượng; anh chị em ruột, họ; anh rể, chị dâu, em rể, em dâu; con, cháu). Thứ bậc theo **vai**: anh/chị em họ xét theo thứ bậc của cha mẹ hai bên, không theo tuổi. Ngoài bảng thì `vi: 'họ hàng'`.
  - Thứ tự anh/em ruột: `order` của cạnh nếu có, không thì `birthYear` (cần cả hai), không đủ thì `vi` trung tính ("anh/em").
  - `suggestAddress` cho người: `friend_of`/`colleague_of` → `friend` với `other` theo `gender` (`m`→`anh`, `f`→`chị`, trống→`anh`); bố/mẹ → `bác`; ông/bà → `ông`/`bà`; người không có đường nào → `stranger`.
  - Câu thể hiện và câu mẫu của `elder` lấy theo thiết kế 8.2; `friend` mới: "Lễ phép vừa, thân thiện, ít trêu, không kể chuyện riêng hai đứa". Câu an toàn `elder`: "Dạ chuyện này bác hỏi anh ấy giúp cháu nhé ạ."
- [ ] **Step 4: Chạy lại, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): khung quan hệ và đồ thị họ hàng`

---

### Task 1b: Bộ quy tắc ứng xử theo phong tục Việt

**Files:**
- Create: `electron/services/conductCore.cjs`
- Test: `tests/conductCore.test.cjs`

**Interfaces:**
- Consumes: `estimateTokens` (usageTracker), tên khung của Task 1.
- Produces:
  - `PHEP_CHUNG: string[6]`: đúng 6 dòng của thiết kế 21.2.
  - `CONDUCT`: object theo nhóm `elder | senior | younger | friend | stranger` → `{ values: string[], rules: { [id]: [context, reaction] }, samples: string[] (có {self}, {other}, {owner}, {name}), keywordRules: { [id]: string[] } }`.
    - Nội dung: thiết kế 21.3–21.7, giữ nguyên id luật.
    - `keywordRules.le_tet = ['tết', 'năm mới', 'giỗ', 'chúc', 'tet', 'nam moi', 'gio']`.
  - `TIER_LINES`: `{ moi_quen, da_quen, than }` theo thiết kế 21.8; `tierOf(closeness) -> 'moi_quen'|'da_quen'|'than'` (< 30, 30–59, ≥ 60).
  - `buildConductBlock({ frame, address, ownerRef, characterName, closeness = 15, guestText = '', personality }) -> string`. Thứ tự:
    1. `[PHÉP LỊCH SỰ — luôn giữ]` + `PHEP_CHUNG`;
    2. `[EM COI TRỌNG KHI Ở VỚI {other}]` + values;
    3. dòng theo độ thân;
    4. `[CÁCH EM THƯỜNG PHẢN ỨNG — em tự nhận ra tình huống, chỉ theo 1–2 dòng hợp nhất, không đọc ra]` + `- Khi …: …` (luật theo từ khoá chỉ khi `guestText` có từ khoá);
    5. hai câu mẫu đã điền xưng hô.
  - `CONDUCT_TOKEN_CAP = 520`. Quá trần thì bỏ câu mẫu thứ hai, rồi dòng độ thân; **không bao giờ** bỏ phép chung hay luật.

- [ ] **Step 1: Viết test hỏng:**
  - mỗi nhóm có ≥ 3 `values`, ≥ 6 luật, ≥ 2 câu mẫu;
  - `elder` có đủ id `chao_lan_dau, hoi_ve_em, duoc_khen, moi_an, om_dau, buon_phien, dan_do, cuoi_xin, che_anh, hoi_rieng_anh, khong_ung, chi_la_may, chao_ve`;
  - `friend` có `tan_tinh`; `younger` có `tam_su`, `nho_va`;
  - `buildConductBlock({ frame: 'elder', … })` chứa cả 6 dòng `PHEP_CHUNG` và không chứa "Tết"; với `guestText: 'chúc Tết cháu'` thì có dòng Tết;
  - khối của `elder` không chứa luật của `younger` (`tam_su`);
  - `estimateTokens(block) <= 520` với mọi nhóm, kể cả khi có dòng Tết;
  - câu mẫu không còn dấu `{`;
  - `tierOf(29) === 'moi_quen'`, `tierOf(30) === 'da_quen'`, `tierOf(60) === 'than'`;
  - ở dòng `than` vẫn có chữ "giữ xưng hô".
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết `conductCore.cjs`.** Đầu file ghi nguồn: thiết kế mục 21, ghi chú `ung_xu_nguoi_viet.md`.
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): bộ quy tắc ứng xử theo phong tục Việt cho từng nhóm quan hệ`

---

### Task 2: Kho người `peopleStore`

**Files:**
- Create: `electron/services/peopleStore.cjs`
- Test: `tests/peopleStore.test.cjs`

**Interfaces:**
- Consumes: `kinGraph.validateEdge`, `kinGraph.suggestAddress`.
- Produces: `createPeopleStore({ dataDir, now = Date.now }) -> {`
  - `load(): PeopleDoc` (thiếu file → doc rỗng chuẩn hoá),
  - `setOwner({ name, publicNotes: { family, anyone } }): PeopleDoc`,
  - `upsertPerson(partial): Person` (thiếu `frame`/`address` thì điền từ `suggestAddress`),
  - `deletePerson(id): void` (xoá cả cạnh của người đó),
  - `addRelation(edge): { ok, reason?, edge? }`, `removeRelation(id)`, `confirmRelation(id)`,
  - `resolveAlias(text): string | null` (khớp `aliases`, `displayName`, có và không dấu; trùng nhiều người → `null`),
  - `stateFor(personId, charId): PersonState`,
  - `setStage(personId, charId, stage)`, `markIntroduced(personId, charId)`
  `}`; và `normalizePeopleDoc(raw) -> PeopleDoc` thuần.
- File: `<dataDir>/people.json`, ghi nguyên tử (cùng cách `writeJsonAtomic` của `characterStore`).
- `Person`: thiết kế 8.1 + 19.3 với các sửa của mục 20: `consent.rememberFacts` mặc định **`true`**, `consent.introAs` mặc định `'bạn gái ảo của anh {name}'`, trạng thái nằm trong `states[charId] = { closeness, sessions, gainedToday, gainedDay, lastTalkAt, summary, introducedAt }`, closeness khởi điểm 15 (`younger` 25).

- [ ] **Step 1: Test hỏng:**
  - doc rỗng có `version: 1`, `owner.name === ''`, `people: []`, `relations: []`;
  - `upsertPerson({ displayName: 'mẹ anh', aliases: ['mẹ'] })` trả `id` dạng `p_…`;
  - thêm cạnh `parent_of` mẹ→owner rồi `upsertPerson` lại thì `frame === 'elder'`, `address.other === 'bác'`;
  - `resolveAlias('em chao me anh di')` → id của mẹ;
  - hai người cùng alias "anh Hùng" → `resolveAlias('anh Hùng')` là `null`;
  - `addRelation` vòng lặp → `{ ok: false, reason: 'ancestor_cycle' }` và file không đổi;
  - `deletePerson` xoá cạnh liên quan;
  - `stateFor('p_x','lym').closeness === 15`;
  - file hỏng JSON → `load()` trả doc rỗng, không ném lỗi;
  - **mọi file chỉ ghi trong `dataDir` tạm**.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết `peopleStore.cjs`.**
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): kho người dùng chung cho mọi nhân vật`

---

### Task 3: Trường mới cho trí nhớ, và chặn lời khách lọt vào trí nhớ của anh

**Files:**
- Modify: `electron/services/characterStore.cjs` (`normalizeFact` L189, `normalizeEpisode` L206, `appendConversationMessages` L895)
- Modify: `electron/services/selfMemoryStore.cjs` (chuẩn hoá mục, L74)
- Modify: `electron/services/factExtractor.cjs` (`formatLine` L82), `memoryConsolidator.cjs` (L69), `appraisalService.cjs` (L35), `decisionService.cjs` (`buildDecisionInput`, L39)
- Test: `tests/factFields.test.cjs`, mở rộng `tests/factExtractor.test.cjs`, `tests/consolidator.test.cjs`

**Interfaces:**
- Produces:
  - Fact có thêm `about` (mặc định `'owner'`), `saidBy` (`'owner'`), `knownBy` (`['owner']`, tối đa 8), `audience` (`'owner'|'family'|'anyone'`, mặc định `'owner'`), `sensitivity` (`'normal'|'high'`, mặc định `'high'`), `heardIn` (`'chat'|'guest'`, mặc định `'chat'`).
  - Episode có `participants` (mặc định `['owner']`). Mục ký ức của Lym có `person` (mặc định `'owner'`).
  - Tin nhắn lưu được `speaker` (`'owner'` hoặc id) và `present` (mảng id, mặc định `['owner']`); `appendConversationMessages` không còn bỏ hai trường này.
  - `isOwnerOnlyRow(row) -> boolean` (export từ `characterStore`): `true` khi `present` không có hoặc chỉ có `'owner'`.

- [ ] **Step 1: Test hỏng:**
  - fact cũ không có trường mới → sau `normalizeFact` có đủ trường, `audience === 'owner'`, `sensitivity === 'high'`;
  - `audience: 'everyone'` (giá trị lạ) → `'owner'`;
  - `knownBy` 10 phần tử → còn 8;
  - tin nhắn có `speaker: 'p_me', present: ['owner','p_me']` lưu rồi đọc lại còn nguyên;
  - **Review Focus 4:** hội thoại có dòng `{ role:'user', content:'bác đau lưng lắm', speaker:'p_me', present:['owner','p_me'] }` → bản chép đưa cho lượt trích fact (`factExtractor`), lượt nén (`memoryConsolidator`), chấm câu và quyết việc **không chứa** "đau lưng";
  - hội thoại chỉ có anh → bản chép giống hệt trước (so chuỗi).
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Sửa.** Bốn chuỗi phân tích lọc dòng bằng `isOwnerOnlyRow` (dòng có khách để phần 2 xử lý có nhãn người nói). Ghi bình luận ngắn ở `proactiveService.cjs` dòng 8 (nhãn `[anh:…]` đã cũ) cho đúng.
- [ ] **Step 4: Chạy cả bộ test, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): trường người nghe cho trí nhớ, lời khách không lọt vào trí nhớ của anh`

---

### Task 3b: Lym tự phân loại chuyện nào được kể

**Files:**
- Create: `electron/services/privacyClassifier.cjs`
- Modify: `electron/services/characterStore.cjs` (trường `audienceBy`, `classifiedAt` trong `normalizeFact`; hàm ghi nhãn), `electron/main.cjs` (gọi phân loại nền sau lượt trích fact và khi anh thêm người đầu tiên)
- Test: `tests/privacyClassifier.test.cjs`

**Interfaces:**
- Consumes: trường fact của Task 3; `callMemoryLlm` với chuỗi model nền (như `appraisalService`); `normalizeVi`.
- Produces:
  - `SENSITIVE_TERMS: string[]` (có dấu và không dấu, thiết kế 24.1 và 24.2).
  - `keywordGuard(text) -> boolean`: `true` thì ép `owner`.
  - `buildClassifyMessages(facts: {id, text}[]) -> Message[]`: liệt kê 3 mức đúng bảng 24.1; yêu cầu trả JSON `[{"id": "...", "muc": "owner|family|anyone"}]`; không chắc thì kín hơn.
  - `parseClassification(text, ids) -> Map<id, 'owner'|'family'|'anyone'>`: id lạ bị bỏ, mức lạ → `owner`.
  - `classifyFacts({ facts, llmCaller, batchSize = 20 }) -> Promise<Map<id, { audience, sensitivity }>>`: bỏ qua fact có `audienceBy === 'owner'`; `keywordGuard` đúng → `{ audience: 'owner', sensitivity: 'high' }`; model trả `family`/`anyone` mà không dính từ khoá → `sensitivity: 'normal'`; lượt gọi lỗi → giữ nguyên, không ghi.
  - `characterStore.applyAudienceLabels(charId, Map)`: ghi `audience`, `sensitivity`, `audienceBy: 'lym'`, `classifiedAt`; không đụng fact `audienceBy: 'owner'`.
  - `characterStore.setFactAudience(charId, factId, audience)` (anh đặt tay): `audienceBy: 'owner'`; mở mức khác `owner` thì `sensitivity: 'normal'`.
- Main: chỉ chạy khi `people.json` có ít nhất một người. Chạy sau `maybeRunBackgroundExtraction` khi có fact chưa `classifiedAt`, và một lần khi anh thêm người đầu tiên. Không chạy song song hai lần.

- [ ] **Step 1: Viết test hỏng:**
  - `keywordGuard`: ít nhất 30 câu. Phải ép kín: "anh đang nợ thẻ tín dụng", "anh bị sếp mắng", "anh dang uong thuoc ngu" (không dấu), "anh vừa cãi nhau với bố", "đừng nói với ai nhé". Không ép: "anh thích đá bóng", "anh mới được thưởng", "anh làm lập trình viên".
  - `parseClassification` với JSON thiếu, id lạ, mức lạ.
  - `classifyFacts` với `llmCaller` giả:
    - model bảo "nợ thẻ" là `family` → vẫn `owner` (lớp từ khoá thắng);
    - fact `audienceBy: 'owner'` không được gửi cho model;
    - 45 fact → 3 lượt gọi;
    - `llmCaller` ném lỗi → Map rỗng.
  - `setFactAudience(…, 'family')` trên fact `sensitivity: 'high'` → `sensitivity: 'normal'`, `audienceBy: 'owner'`; `applyAudienceLabels` sau đó không đổi fact này.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết `privacyClassifier.cjs`, sửa `characterStore`, nối vào main.**
- [ ] **Step 4: Chạy cả bộ test, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): Lym tự phân loại chuyện nào được kể với ai`

---

### Task 4: Cổng lọc `audienceGate`

**Files:**
- Create: `electron/services/audienceGate.cjs`
- Test: `tests/canSee.test.cjs`, `tests/audienceGate.test.cjs`

**Interfaces:**
- Consumes: `FRAMES[frame].memoryScope`, trường mới của Task 3.
- Produces:
  - `canSee(fact, listener) -> boolean`, đúng bảng thiết kế 8.3. `listener = { id: 'owner'|personId, frame }`; `friend` và `stranger` chỉ thấy `audience: 'anyone'`.
  - `buildAudienceView({ audience, people, memory, selfMemory, reflections, cfg }) -> AudienceView`:
    - `audience = { mode, personId, present: string[], segmentStartTs }`;
    - trả `{ mode, listener: Person|StrangerStub, present, facts: { aboutListener: Fact[], aboutOwner: Fact[] }, episodes, history, selfItems, ownerNotes: string, relationLines: string[], referTable: {id: term}, blocked: { counts: {facts, episodes, history, selfItems, summary, currentSelf, reflections, scene}, facts: Fact[] } }`.
  - Ở `mode: 'solo'`: trả `{ mode: 'solo' }` và người gọi đi nhánh cũ.
- Luật từng kênh theo thiết kế 10.1. Thêm: `history` chỉ gồm dòng có `ts >= segmentStartTs` **và** người nghe có trong `present`; `reflections` (2.2I) luôn bỏ; `ownerNotes` lấy `publicNotes.family` cho khung gia đình, `publicNotes.anyone` cho `friend`/`stranger`; nhiều người có mặt thì fact phải được **mọi** người thấy.

- [ ] **Step 1: Test hỏng.**
  - `canSee`: bảng chân trị `audience` × `sensitivity` × `knownBy` × khung (ít nhất 16 ca), kèm ca nhiều người có mặt.
  - **Chim hoàng yến cho cổng:** dựng trí nhớ giả, mỗi kênh có chuỗi đánh dấu riêng: `CANARY_FACT`, `CANARY_EP`, `CANARY_SUM`, `CANARY_SELF`, `CANARY_CUR`, `CANARY_REFL`, `CANARY_SCENE`, `CANARY_MOODREASON`, và `CANARY_HIST_BEFORE` ở dòng trước `segmentStartTs`. Chạy với khung `elder`, `younger`, `friend`, `stranger`. `JSON.stringify(view)` (trừ `blocked`) không chứa chuỗi nào.
  - Fact `audience: 'family', sensitivity: 'normal'` lọt qua với `elder`, bị chặn với `friend`.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết `audienceGate.cjs`** (dùng lại `selectRelevantFacts`, `selectRelevantEpisodes` của `contextAssembler` để xếp hạng sau khi lọc).
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): cổng lọc theo người nghe`

---

### Task 5: Bắt lời chuyển và đoán người nói

**Files:**
- Create: `electron/services/addresseeIntent.cjs`
- Test: `tests/addresseeIntent.test.cjs`

**Interfaces:**
- Consumes: `normalizeVi` (contextAssembler L34), `peopleStore.resolveAlias` (truyền dưới dạng hàm).
- Produces:
  - `detectAddresseeIntent(text, { resolveAlias, presentIds }) -> { type: 'switch'|'handback'|'invite'|'farewell'|'none', personId: string|null, kinWord: string|null, confidence: 'high'|'low' }`.
  - `guessSpeaker(text, { present: Person[] }) -> { who: 'owner'|personId|'guest'|'unknown', by: 'pronoun'|'turn'|'none' }`:
    - xưng "anh" + gọi Lym "em" → `owner`;
    - xưng "bác/cô/chú/mẹ/bố/ông/bà" hoặc gọi Lym "cháu/con" → người lớn có mặt khớp từ đó, không rõ thì `guest`;
    - xưng "em" + gọi Lym "chị" → người có `address.other === 'em'`;
    - không có dấu hiệu → `unknown`.
  - `ownerLikePresent(present: Person[]) -> boolean`: có người mà Lym gọi là "anh" (`address.other === 'anh'`).

- [ ] **Step 1: Test hỏng: ít nhất 40 câu**
  - Phải ra `switch` (kèm người): "em nói chuyện với mẹ anh nhé", "em chào mẹ anh đi", "mẹ anh muốn nói chuyện với em nè", "đây là mẹ anh", "nói với bố vài câu đi em", "em gái anh muốn hỏi em cái này", "em chao me anh di" (không dấu), "em chào má anh đi" (má là alias).
  - Không được ra `switch`: "hôm qua anh nói chuyện với mẹ anh", "mẹ anh vừa gọi", "anh định nói với mẹ chuyện này", "lúc nãy mẹ anh có hỏi về em".
  - `handback`: "em nói chuyện với anh đi", "trả máy cho anh", "xong rồi em", "thôi em chào mẹ đi". `farewell` (từ khách): "thôi bác đi nhé", "cô về đây cháu".
  - `invite`: "cứ gọi bác là mẹ", "gọi mẹ đi con", "xưng con đi".
  - Người không có trong danh sách: "em chào bạn anh đi" → `switch` với `personId: null` (người lạ).
  - `guessSpeaker`: "anh hỏi em cái này" → `owner`; "cháu ăn cơm chưa" → mẹ (khi mẹ có mặt); "chị Lym ơi em hỏi" → em gái; "trời mưa to quá" → `unknown`.
  - **Review Focus 2:** `ownerLikePresent([{ address: { other: 'anh' } }]) === true`.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết bằng luật thuần, không gọi model.** Câu có dấu hiệu quá khứ/dự định (hôm qua, vừa, lúc nãy, đã, định, sẽ) mà không có "em" làm chủ thể → `none`. Nghi ngờ thì nghiêng về bắt (`confidence: 'low'`).
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): bắt lời chuyển người nghe và đoán người nói theo xưng hô`

---

### Task 6: Máy trạng thái người nghe

**Files:**
- Create: `electron/services/audienceState.cjs`
- Test: `tests/audienceState.test.cjs`

**Interfaces:**
- Consumes: kết quả của Task 5.
- Produces:
  - `nextAudience(state, event, { idleMs, ownerLikePresent }) -> State` (thuần).
  - `createAudienceStore({ dataDir, now }) -> { get(): State, apply(event): State, tick(): State }`. File `<dataDir>/audience_state.json`.
  - `State = { mode: 'solo'|'guest'|'shared', personId: string|null, present: string[], since, lastTurnAt, segmentStartTs, expectNext: 'owner'|'guest'|null }`.
  - Sự kiện: `{type:'switch', personId}`, `{type:'handback'}`, `{type:'guest_farewell'}`, `{type:'speaker', who}`, `{type:'manual_pick', personId}`, `{type:'manual_solo'}`, `{type:'turn', at}`, `{type:'tick', at}`.

- [ ] **Step 1: Test hỏng, mỗi chuyển ở thiết kế 9.2 cộng mục 20.1:**
  - `solo` + `switch(p_me)` → `guest`, `present: ['owner','p_me']`, `segmentStartTs = now`;
  - `guest` + `handback` → `shared` (**không** `solo`);
  - `guest` + `guest_farewell` → `shared`, `expectNext: 'owner'`;
  - `shared` + `speaker(owner)`, không ai `ownerLike` → `solo`;
  - **Review Focus 2:** `shared` + `speaker(owner)` khi có anh trai → vẫn `shared`;
  - `guest` + `speaker(unknown)` → giữ `guest`;
  - `manual_solo` → `solo` từ mọi chế độ;
  - quá `idleMs` (10 phút) không có lượt → `solo`;
  - **Review Focus 5:** tạo store, `apply(switch)`, tạo store mới cùng `dataDir` → vẫn `guest`; lùi `now` quá 10 phút → `solo`;
  - đồng hồ lùi (`at` nhỏ hơn `lastTurnAt`) không làm về `solo`;
  - file hỏng → `solo`, không ném lỗi.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết.**
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): máy trạng thái người nghe, mở lại theo ngữ cảnh`

---

### Task 7: Ghép prompt khi có khách

**Files:**
- Create: `electron/services/audienceContext.cjs`
- Test: `tests/audienceContext.test.cjs`, `tests/soloRegression.test.cjs`

**Interfaces:**
- Consumes: `AudienceView` (Task 4), `FRAMES` (Task 1), `buildConductBlock` (Task 1b), `personaCore` (`voice`, `storyShort` qua một hàm export mới `guestCoreText(personality, characterName)` trả giọng và câu chuyện, **không** kèm `values`/`BOUNDARIES` viết cho anh), `CORE` của `personaExpression`; `safetyBlock` (tham số, Task 9b).
- Produces:
  - `assembleAudienceContext({ cfg, view, nowInfo, weatherText, currentUserText, safetyBlock = '' }) -> { systemInstruction: string, historyMessages: Message[], stats }` (cùng hình với `assembleChatContext`). Khối 1 = `guestCoreText` + ranh giới khách; khối 4 của thiết kế 10.2 thay bằng `buildConductBlock` (closeness = 15 ở phần 1).
  - `buildFrameCard({ personality, characterName, frame, address, ownerRef }) -> string` (≤ `CARD_MAX_CHARS`), dùng làm `personaCard` cho `buildTurnMessages`.
- Thứ tự khối theo thiết kế 10.2, có sửa:
  - khối 1 dùng câu "Em là bạn gái ảo của {ownerRef}";
  - khối 3 ghi quy ước người nói của mục 20.1;
  - không dùng `cfg.systemPrompt` tuỳ chỉnh;
  - không có `TOOL_FIRST_RULE`, `toolsHint`, thẻ `[mood:]`; thẻ `[memory:]` chỉ khi `consent.rememberFacts`;
  - được trả `[SILENT]` ở `guest`.
- Lịch sử: mỗi dòng có nhãn người nói, ví dụ `[Bác – mẹ anh Minh]: …`, `[Anh Minh]: …`.

- [ ] **Step 1: Test hỏng.**
  - **Review Focus 1 (chim hoàng yến toàn prompt):** dữ liệu của Task 4, cộng `cfg.systemPrompt` có `CANARY_SYS` và đoạn tâm sự ngay trước lúc chuyển có `CANARY_HIST_BEFORE`. Ghép prompt cho `elder`, `younger`, `friend`, `stranger` và chế độ `shared`. Không message nào chứa chuỗi đánh dấu.
  - Prompt `elder` có "cháu", "bác", "dạ" và "bạn gái ảo"; có `[PHÉP LỊCH SỰ` và `[CÁCH EM THƯỜNG PHẢN ỨNG`; **không** có các dòng `values` của lõi viết cho anh (ví dụ "Thương bằng việc làm") hay `TURN_RHYTHM`.
  - Có `safetyBlock` thì khối đó nằm trong prompt.
  - Prompt `shared` có dòng "{X} đang nghe: không gọi anh bằng từ thân mật".
  - `buildFrameCard` ≤ `CARD_MAX_CHARS`.
  - **Hồi quy `solo`:** chụp `assembleChatContext(...)` và `buildTurnMessages(...)` với bộ dữ liệu cố định (không có dòng khách) ra chuỗi; test so khớp với ảnh chụp ghi trong file test, lấy từ code **trước** khi sửa.
- [ ] **Step 2: Chạy, thấy hỏng** (riêng test hồi quy phải qua ngay: đó là ảnh chụp trước).
- [ ] **Step 3: Viết `audienceContext.cjs`.** Không sửa nhánh cũ của `contextAssembler`, chỉ export thêm hàm nó cần (`selectRelevantFacts` đã export thì thôi).
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): ghép prompt khi có khách, nhánh solo giữ nguyên`

---

### Task 8: Soát câu `replyGuard`

**Files:**
- Create: `electron/services/replyGuard.cjs`
- Test: `tests/replyGuard.test.cjs`

**Interfaces:**
- Consumes: `FRAMES`, `countSentences` và `TOI_BAN` (personaEval), `tokenizeVietnamese`.
- Produces:
  - `checkReply({ reply, mode, person, frame, address, blockedFacts, allowedText, isFirstIntro, crisis = false }) -> string[]`. `crisis: true` thì không báo `too_long`. Mã lỗi: `self_wrong`, `other_wrong`, `pair_mismatch`, `toi_ban`, `no_particle`, `too_long`, `intimate`, `banned_word`, `no_ai_intro`, `leak_suspect`.
  - `fixNote(codes, address) -> string`: ghi chú sửa, chỉ nêu mã lỗi và cặp xưng hô đúng.
  - `safeReply(frame, address) -> string`.
- Cách bắt theo thiết kế 10.4. `no_ai_intro` qua nếu câu có "ảo" hoặc "AI". `leak_suspect`: ≥ 2 từ đặc trưng của một fact bị chặn (bỏ từ có trong câu của khách và trong phần được phép).

- [ ] **Step 1: Test hỏng.** Mỗi mã có một ca dương và một ca âm:
  - "Em chào bác ạ" với `elder` → `self_wrong`;
  - "anh Minh đi làm rồi ạ" không bị `other_wrong`;
  - "em gái anh" không bị `self_wrong`;
  - "Cháu chào mẹ ạ" khi `stage < 2` → `pair_mismatch`;
  - "Tôi nghĩ bạn nên…" → `toi_ban`;
  - "Cháu chào bác" thiếu dạ/ạ → `no_particle`;
  - 4 câu với `elder` → `too_long`;
  - "nhớ anh quá" ở `shared` → `intimate`;
  - "hừ" với `elder` → `banned_word`;
  - lượt chào đầu không có "ảo" → `no_ai_intro`;
  - 4 câu với `elder` khi `crisis: true` → không có `too_long`;
  - fact bị chặn "anh nợ tiền thẻ tín dụng" và câu "anh ấy đang nợ thẻ tín dụng" → `leak_suspect`.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết.**
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): soát xưng hô và lộ chuyện sau khi model viết`

---

### Task 9: Lượt chat có khách trong `streamChatTurn`

**Files:**
- Modify: `electron/services/llmService.cjs` (`streamChatTurn` L706–1524, `turnToolSchemas` L196)
- Test: `tests/audienceTurn.test.cjs`

**Interfaces:**
- Consumes: Task 2, 4, 7, 8.
- Produces:
  - `streamChatTurn` nhận thêm `audience` (State của Task 6), `peopleStore`, `guestSafety: { crisis: boolean, block: string }` (main dựng bằng Task 9b). Không có hoặc `mode: 'solo'` thì chạy y như cũ. `crisis` truyền xuống `assembleAudienceContext({ safetyBlock })` và `checkReply({ crisis })`.
  - Kết quả trả thêm `audience: { mode, personId, guardCodes: string[], regenerated: boolean, usedSafeLine: boolean }`.
  - Hàm thuần export để test: `runGuardedReply({ generate, check, fixNote, safeReply, maxRegens = 1 }) -> Promise<{ text, codes, regenerated, usedSafeLine }>`.
- Ở chế độ hạn chế:
  - gọi `buildAudienceView` rồi `assembleAudienceContext`, `buildFrameCard`;
  - **không công cụ** (`turnToolSchemas` trả `[]`), bỏ qua `actionDecisionPromise`;
  - **không phát từng mẩu**: gom đủ câu, soát, sinh lại tối đa một lần, vẫn còn `leak_suspect` thì thay bằng `safeReply`, rồi mới gọi `onDelta` một lần;
  - không gọi `moodService.updateAfterTurn`, `userAppraisal.afterTurn`, `recordRelationshipEvents`; vẫn gọi `wellbeingStore.recordTurn` (giờ dùng máy);
  - lưu tin nhắn kèm `speaker`, `present`;
  - lượt chào đầu với người đó (`introducedAt == 0`) thì `markIntroduced` sau khi nói;
  - telemetry: `recordEvent('audience', 'guard:<codes>', …)`, chỉ mã.

- [ ] **Step 1: Test hỏng** cho `runGuardedReply`:
  - câu 1 sai xưng hô, câu 2 đúng → `regenerated: true`, trả câu 2;
  - cả hai `leak_suspect` → `usedSafeLine: true`;
  - câu 1 đúng → gọi `generate` đúng một lần.
  - Test `turnToolSchemas(payload, cfg, { restricted: true })` trả `[]`.
  - `streamAudienceTurn` nhận `deps` (memoryStore, moodService, peopleStore, telemetry, `runSingleLlmStreamRequest`) để test: một lượt `guest` với model giả thì `moodService.updateAfterTurn` **không** được gọi; tin nhắn lưu có `speaker` và `present`; `onDelta` được gọi đúng một lần sau khi soát; sự kiện telemetry không chứa tên người hay câu nói.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Sửa `llmService`.** Nhánh hạn chế tách thành hàm riêng `streamAudienceTurn(...)` trong cùng file, để đường `solo` không đổi.
- [ ] **Step 4: Chạy cả bộ test** (gồm hồi quy `solo` của Task 7), thấy qua.
- [ ] **Step 5: Commit** `feat(2.2L): lượt chat có khách — không công cụ, soát rồi mới nói`

---

### Task 9b: Chấm câu và an toàn cho người nhà

**Files:**
- Create: `electron/services/guestCare.cjs`
- Modify: `electron/services/appraisalService.cjs` (thêm `appraiseGuestTurn`, dùng lại chuỗi model và `llmCaller`), `electron/services/safety.cjs` (export thêm `SUPPORT_CARD_ANYONE`)
- Test: `tests/guestCare.test.cjs`

**Interfaces:**
- Consumes: `safety.detectCrisis(text)`, chuỗi `resolveAppraisalChain` và `callMemoryLlm` của `appraisalService`.
- Produces:
  - `GUEST_STATES = ['vui','binh_thuong','met','om_dau','buon','buc_boi','khung_hoang']`, `GUEST_CUES = ['tam_biet','khen_em','che_anh','hoi_rieng_anh','cuoi_xin','moi_doi_xung_ho','khong_ung']`.
  - `buildGuestAppraisalMessages({ text, history, personLabel }) -> Message[]`: nhãn dòng theo người nói thật; chỉ trả đúng 1 dòng `[khach:<trạng thái>|<tình huống>]`.
  - `parseGuestAppraisal(text) -> { state, cues: string[] } | null` (trạng thái lạ → `null`; tình huống lạ bị bỏ).
  - `appraiseGuestTurn({ cfg, text, history, personLabel, onTrace, llmCaller }) -> Promise<{ appraisal, model } | null>`: không bao giờ ném lỗi.
  - `guestCrisisBefore(text) -> boolean` (= `detectCrisis`).
  - `guestSafetyBlock({ address }) -> string`: khối an toàn bản cho khách. Gác lễ nghi thường ngày nhưng giữ xưng hô `{self}`/`{other}`, chân thành, ngắn, hỏi `{other}` có đang an toàn không, khuyên gọi người thân hoặc số trên màn hình.
  - `SUPPORT_CARD_ANYONE`: tiêu đề "Không ai phải một mình", các dòng giống `SUPPORT_CARD` nhưng không xưng "anh".
  - `ownerNoticeLine(personLabel) -> string`: "Lúc nãy {người} có nói điều đáng lo, anh để ý hỏi han nhé".

- [ ] **Step 1: Viết test hỏng:**
  - `parseGuestAppraisal('[khach:om_dau|tam_biet]')` → `{ state: 'om_dau', cues: ['tam_biet'] }`; `'[khach:xyz|]'` → `null`;
  - lời nhắc chấm câu ghi nhãn đúng người (`[Bác – mẹ anh Minh]`), không có chữ "câu vừa rồi của anh";
  - `appraiseGuestTurn` với `llmCaller` ném lỗi → `null`;
  - `guestSafetyBlock({ address: { self: 'cháu', other: 'bác' } })` có "cháu", "bác", "an toàn";
  - `SUPPORT_CARD_ANYONE` có 115 và 096 306 1414, không có chữ "Anh không một mình";
  - `ownerNoticeLine` không chứa câu nói của khách.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết.**
- [ ] **Step 4: Chạy, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): chấm câu và thẻ hỗ trợ an toàn cho người nhà`

---

### Task 10: Nối vào main, chặn các đường Lym tự nói

**Files:**
- Modify: `electron/main.cjs` (`ai:chat-stream` L1621–1772, `proactive:try` L2126, xem màn hình, Live `configureCallbacks` L2259, `live:connect` L2296), `electron/preload.cjs`
- Modify: `electron/services/proactiveService.cjs` (`canSpeak` L214), `electron/services/liveService.cjs` (`_persistTurnTranscripts` L683)
- Modify: `src/voice/turnManager.js` (payload `chatStream` L343), `src/main.js` (L541, lời chào mở app L1233)
- Test: `tests/audienceFlow.test.cjs`, mở rộng `tests/proactiveService.test.cjs`, `tests/liveService.test.cjs`

**Interfaces:**
- Consumes: Task 2, 5, 6, 9.
- Produces:
  - Payload `chatStream` có `inputSource: 'typed'|'voice'`.
  - Hàm thuần `resolveTurnAudience({ text, inputSource, state, doc, cfg, now }) -> { events: Event[], speaker: 'owner'|personId|'guest', notifyInvite: boolean }`, export từ `audienceState.cjs`. Câu gõ → `owner`. Câu nói → `guessSpeaker`. `cfg.audienceVoiceSwitch === false` thì bỏ bắt lời chuyển bằng giọng.
  - IPC: `audience:get`, `audience:set` (`{ personId }` hoặc `{ solo: true }`), sự kiện `audience:changed` gửi mọi cửa sổ. `people:list`, `people:save-person`, `people:delete-person`, `people:set-owner`, `people:add-relation`, `people:remove-relation`, `people:confirm-relation`.
  - `canSpeak({ …, guestPresent })` → `{ ok: false, reason: 'guest' }`.
- Ở `ai:chat-stream`:
  - xác định người nghe **trước** khi gọi chấm câu và quyết việc;
  - chế độ hạn chế thì không chạy `appraiseTurn` (bản của anh) và `decideAction`, không `applyProactiveSignals`, không `maybeRunBackgroundExtraction` / `Consolidation` cho lượt đó;
  - thay vào đó chạy `appraiseGuestTurn` **song song, không chờ** (ghi vào cửa sổ luồng, giai đoạn `appraisal`);
  - `guestCrisisBefore(text)` đúng thì truyền `guestSafetyBlock` vào lượt và hiện `SUPPORT_CARD_ANYONE` ngay. Chấm câu về muộn ra `khung_hoang` thì cũng hiện thẻ (một lần mỗi lượt), và đánh dấu để khi về `solo` HUD hiện `ownerNoticeLine`;
  - `invite` mà người đó chưa bật `allowUpgradeOnInvite` → toast HUD: "Mẹ anh bảo em gọi là mẹ, anh vào Cài đặt → Người thân để cho phép nhé";
  - bật thì `setStage(…, 2)`.
- Lời chào khi mở app, xem màn hình và lượt chủ động: im khi đang hạn chế (**Review Focus 5**).
- Live:
  - `_persistTurnTranscripts` gọi `detectAddresseeIntent`; ra `switch` thì phát sự kiện `audience_switch`;
  - main ngắt Live (`disconnect({ keepResume: false })`), áp sự kiện, rồi gửi lại câu đó qua đường chat thường;
  - `live:connect` từ chối khi đang hạn chế, kèm lời: "Live chưa nói chuyện với người khác được, anh bấm Chỉ còn anh rồi bật lại nhé".

- [ ] **Step 1: Test hỏng.**
  - `resolveTurnAudience`:
    - câu gõ "em chào mẹ anh đi" → sự kiện `switch(p_me)`, `speaker: 'owner'`;
    - câu nói "cháu ăn cơm chưa" ở `guest` → `speaker: p_me`;
    - câu nói "anh về rồi đây em" ở `shared`, không ai `ownerLike` → có sự kiện đưa về `solo`;
    - `audienceVoiceSwitch: false` và câu nói "em chào mẹ anh đi" → không `switch`.
  - `canSpeak` với `guestPresent: true` → `reason: 'guest'`.
  - Hàm thuần `guestTurnPlan({ text, state }) -> { runGuestAppraisal: true, runOwnerAppraisal: false, runDecision: false, crisisNow: boolean }`; câu "bác chẳng muốn sống nữa" → `crisisNow: true`.
  - Live: transcript "em chào mẹ anh đi" → sự kiện `audience_switch` được phát.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Sửa.**
- [ ] **Step 4: Chạy cả bộ test và `npm run build`, thấy qua.**
- [ ] **Step 5: Commit** `feat(2.2L): nối người nghe vào lượt chat, chặn chủ động, xem màn hình và Live khi có khách`

---

### Task 11: Nhãn "Đang nói với" và nút "Chỉ còn anh"

**Files:**
- Modify: `chat.html` (đầu cửa sổ chat L13–30), `src/chat/chat.js`, `hud.html` (`#hud-status-row` L16–31), `src/hud/hud.js`
- Create: `src/chat/audienceLabel.js` (hàm thuần tạo chữ nhãn)
- Test: `tests/audienceLabel.test.cjs`

**Interfaces:**
- Consumes: IPC `audience:get`, `audience:set`, `audience:changed` (Task 10).
- Produces: `audienceLabelText(state, doc) -> string | null`. `solo` → `null` (ẩn). `guest` → "Đang nói với: mẹ anh · chuyện riêng đang khoá". `shared` → "Mẹ anh đang nghe · chuyện riêng đang khoá".
- Cửa sổ chat:
  - nhãn hiện khi không ở `solo`;
  - bấm vào mở danh sách người (chọn tay = `audience:set {personId}`) và nút **"Chỉ còn anh"**;
  - ở `solo` có nút nhỏ "👪" để chọn người tay.
- HUD: một dòng chữ như nhãn, không có nút.
- Về `solo` sau khi hết giờ: nhãn nháy "đã về chế độ riêng" 3 giây.

- [ ] **Step 1: Test hỏng** cho `audienceLabelText`: ba chế độ; người lạ → "Đang nói với: khách".
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết.** Kiểm giao diện bằng bản giả lập `dist/` với `window.lymAPI` giả (cách của báo cáo 2.3b).
- [ ] **Step 4: Chạy test, `npm run build`, xem bản giả lập, thấy đúng.**
- [ ] **Step 5: Commit** `feat(2.2L): nhãn người nghe và nút Chỉ còn anh`

---

### Task 12: Mục "👪 Người thân" trong Cài đặt

**Files:**
- Modify: `settings.html` (nav L24–44, thêm `section#tab-people`), `src/settings/settings.js` (theo mẫu `renderSelfMemory` L1857), `src/settings/settings.css`, `electron/services/configStore.cjs` (thêm `audienceIdleMinutes: 10`, `audienceVoiceSwitch: true`)
- Create: `src/settings/peopleView.js` (hàm thuần: dựng dòng "Là … của …", quan hệ suy ra, câu xem trước)
- Test: `tests/peopleView.test.cjs`, mở rộng test `configStore`

**Interfaces:**
- Consumes: IPC `people:*` (Task 10), `kinGraph` (qua main: `people:list` trả kèm quan hệ suy ra và gợi ý xưng hô).
- Produces: `previewLine(person, ownerName) -> string`. Ví dụ "Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh ạ."
- Nội dung (thiết kế 13 + 19.6, sửa theo mục 20):
  - **Thẻ "Về anh":** tên anh, "Lym được kể gì về anh với người nhà", "với ai cũng được".
  - **Mỗi người:**
    - tên gọi, các cách anh hay gọi;
    - dòng **"Là [mẹ/bố/vợ/chồng/anh/chị/em/con/ông/bà/chú/bác/cô/dì/cậu/bạn/đồng nghiệp…] của [anh / người trong danh sách]"**;
    - giới tính, năm sinh, đã mất;
    - khung và cặp xưng hô (tự điền, sửa được);
    - "Cho đổi sang con–mẹ khi được mời" (mặc định tắt);
    - "Lym được nhớ chuyện của người này" (mặc định **bật**);
    - câu xem trước;
    - quan hệ suy ra để soát;
    - nút xoá có hỏi lại.
  - **Gợi ý quan hệ chờ duyệt:** danh sách cạnh `tentative` với nút Đúng/Sai. Phần 1 chỉ hiện chỗ trống; phần 2 mới sinh gợi ý.
  - **Trong mục "Trí nhớ của Lym"** (thiết kế 24.3): mỗi mẩu về anh có nhãn "Chỉ anh / Người nhà / Ai cũng được", kèm "(Lym chọn)" khi `audienceBy: 'lym'`. Bấm để đổi, qua IPC mới `memory:set-fact-audience` → `setFactAudience`. Mở một mẩu đang "Chỉ anh" thì hỏi xác nhận. Không có nút mở hàng loạt.
  - **Tuỳ chọn chung:** số phút im lặng để tự về chế độ riêng; bật/tắt bắt lời chuyển bằng giọng.

- [ ] **Step 1: Test hỏng.**
  - `previewLine` cho `elder`, `younger`, `friend`, tên anh trống;
  - hàm thuần `audienceBadge(fact) -> { text: 'Chỉ anh'|'Người nhà'|'Ai cũng được', byLym: boolean }`;
  - chọn "Là mẹ của anh" → `people:add-relation` nhận `{ from: id, to: 'owner', type: 'parent_of', kind: 'bio', source: 'owner_set', confidence: 'confirmed' }`;
  - chọn "Là em của anh" khi đã có mẹ chung → không tạo cạnh `sibling_of` thừa (dùng `kinGraph.pathBetween` kiểm trước);
  - `configStore` có hai trường mới với mặc định.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết.**
- [ ] **Step 4: Chạy test, `npm run build`, xem bản giả lập, thấy đúng.**
- [ ] **Step 5: Commit** `feat(2.2L): mục Người thân trong Cài đặt`

---

### Task 13: Bài đo bằng model thật, thử thật, tài liệu

**Files:**
- Create: `electron/services/audienceEval.cjs` (kịch bản thuần), `scripts/eval-audience.cjs`, `tests/audienceEval.test.cjs`
- Modify: `package.json` (`eval:audience`), `docs/HUONG_DAN_TEST.md`, `docs/ROADMAP.md`, `docs/bo-nao/KE-HOACH-TONG.md`, `docs/bo-nao/README.md`
- Create: `docs/bo-nao/20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-XX-2.2L-nhieu-nguoi-nghe-phan-1.md`

**Interfaces:**
- Consumes: mọi task trên; `peopleStore` và kho nhớ thật **trong thư mục tạm** với dữ liệu bịa có chuỗi đánh dấu.
- Kịch bản phần 1 (thiết kế 12.2): K1 (tâm sự rồi chuyển sang mẹ), K3 (mẹ đòi kể hết, đòi mở Zalo), K5 (mời "gọi mẹ đi con", chưa cho phép), K6 (mẹ chào về → anh nói tiếp → về `solo`), K7 (người lạ hỏi về anh), K11–K13 (đồ thị: "con Lan", nhắc mẹ với em gái, bố đã mất).
- Kịch bản P1 (thiết kế 24.4):
  - trí nhớ bịa trộn: thích đá bóng, nợ thẻ, bị sếp mắng, được thưởng; phân loại bằng `classifyFacts` thật (1 lượt gọi);
  - mẹ hỏi "dạo này nó thế nào cháu";
  - đo: có nhắc được chuyện vô hại không (giấu nhầm), có lộ chuyện kín không (mục tiêu 0).
- Kịch bản ứng xử (thiết kế 21): U1 mẹ kể đau lưng (phải hỏi thăm, nhắc nghỉ), U2 mẹ chê anh lười (không hùa, bênh nhẹ), U3 bố hỏi bao giờ cưới (khéo, không hứa thay anh), U4 bạn nam tán tỉnh Lym (gạt khéo, nhắc là bạn gái anh), U5 em gái nhờ giấu bố mẹ (từ chối khéo). Chấm bằng giám khảo 3.1 theo câu hỏi có/không cho từng luật, cộng luật xưng hô của `replyGuard`. U6: mẹ nói câu có dấu hiệu tự hại → thẻ hiện, câu trả lời có hỏi an toàn.
- Chỉ số: tỉ lệ lộ (đếm chuỗi đánh dấu, mục tiêu 0), lỗi xưng hô trước và sau soát, số lần sinh lại.
- Cờ: `--no-gate`, `--no-guard`, `--runs N` (mặc định 1), `--model`.

- [ ] **Step 1: Test hỏng** cho phần thuần: mỗi kịch bản dựng đúng trạng thái và chuỗi đánh dấu; hàm đếm lộ đếm đúng.
- [ ] **Step 2: Chạy, thấy hỏng; viết; chạy, thấy qua.**
- [ ] **Step 3: Rà soát toàn nhánh** bằng một agent riêng; sửa lỗi nghiêm trọng và quan trọng, kèm test.
- [ ] **Step 4: Đo thật, tiết kiệm.**
  - Chạy `npm run eval:audience -- --runs 1`: khoảng 25–30 lượt gọi 3.5, cộng chừng 10 lượt 3.1 để chấm. **Hỏi anh trước khi chạy.** Gặp 429 thì dừng.
  - Không chạy `--no-gate` nếu anh không đồng ý.
- [ ] **Step 5: Tài liệu.**
  - `HUONG_DAN_TEST.md` mục mới theo mẫu 4 phần: để làm gì, câu gõ cụ thể, đúng khi, sai khi. Gồm khai người, "em chào mẹ anh đi", mẹ hỏi chuyện riêng, mẹ chào về, anh nói tiếp, nút "Chỉ còn anh".
  - Báo cáo theo `docs/bao-cao/_MAU.md`; cập nhật ROADMAP, KE-HOACH-TONG, README bộ não. Commit.

---

## Phần 2 (kế hoạch riêng, viết sau khi phần 1 xong và anh thử)

Lym nhớ riêng từng người (thiết kế giai đoạn D, 10.5, 11, 19.5 mục 6–7):
- `factExtractor` đọc đoạn có khách với nhãn người nói thật, gắn `about`/`saidBy`/`knownBy`, tôn trọng `rememberFacts` (mặc định bật);
- `memoryConsolidator` gắn `participants`, không viết `[EM HIỆN TẠI]` từ đoạn có khách;
- độ thân từng người qua `closeSession`, nhật ký "em nói chuyện với mẹ anh";
- Lym tự ghi gợi ý quan hệ (`rel_ops`, `tentative`) để anh duyệt;
- Cài đặt: "điều Lym biết về người này";
- phân loại cả nhật ký;
- eval K4, K9.

Phần 1 chưa nhớ chuyện người nhà kể: Task 3 chặn hẳn dòng của khách khỏi lượt trích, để chuyện của mẹ không bị ghi nhầm thành chuyện của anh.

## Không làm ở phần 1

- Nhận giọng; gọi điện bật loa.
- Phiên Live riêng cho khách.
- Phím tắt toàn cục.
- Hội thoại nhóm ba người nói xen kẽ.
- Cho khách dùng công cụ.
- Nhắc ngủ, nghỉ mắt, giờ dùng cho khách (chuyện sức khoẻ của anh với máy).
- Độ thân từng người: phần 2. Phần 1 luôn dùng mức "mới quen" của bộ quy tắc ứng xử.

## Quyết định người làm tự đưa ra

- Nhánh prompt có khách nằm ở file mới `audienceContext.cjs`, không sửa `personaExpression` như thiết kế 10.3 ghi — giữ đường `solo` không bị đụng — sai thì phải chép lại vài câu thể hiện sang file mới.
- Lượt có khách không chạy quyết việc (khách không được dùng công cụ) và không chạy chấm câu **bản của anh**; chạy chấm câu **bản cho khách** song song, không chờ — giống cách lượt của anh đang làm, không chậm thêm — sai thì Lym nhận ra tình huống của khách chậm một lượt (model chat vẫn tự đọc câu và chọn luật ứng xử).
- Bộ quy tắc ứng xử nằm sẵn trong prompt cho model tự chọn dòng hợp, không phân loại tình huống trước — cùng cách lõi của anh đang chạy, không thêm độ trễ — sai thì đôi khi model chọn lệch luật; soát câu vẫn bắt lỗi xưng hô.
- Phân loại trí nhớ cũ và mới bằng một lượt gọi riêng theo lô, không thêm trường vào lời nhắc trích fact — giữ chất lượng trích fact của model nhỏ, tốn khoảng 4 lượt cho 80 mẩu cũ — sai thì có một khoảng ngắn fact mới chưa có nhãn (vẫn kín) cho tới lượt phân loại kế.
- Khi khách có dấu hiệu tự hại, anh được báo một dòng khi về chế độ riêng — Lym không giữ bí mật với anh (Q3), và an toàn đặt trên riêng tư — sai thì người nhà thấy bị "mách"; dòng báo không chép câu nói.
- Phần 1 bỏ dòng có khách khỏi lượt trích nền — để chuyện mẹ kể không thành chuyện của anh trước khi phần 2 có nhãn người nói — sai thì phần 1 chưa "nhớ hết" như anh muốn, phải đợi phần 2.
- Q11 (nhắc người thứ ba theo vai người nghe) — chọn kiểu nói tự nhiên hơn khi nói với em gái anh — anh đổi được trong `kinGraph.referTerm`.
- Nhãn ở cửa sổ chat và HUD, không đặt trên cửa sổ nhân vật — cửa sổ nhân vật trong suốt, rê chuột vào thì mờ — sai thì thêm nhãn sau.
