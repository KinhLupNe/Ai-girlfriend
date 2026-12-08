# Giai đoạn 1: Lym là ai (chặng 2.2K) — kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lym preset sweet có lõi nhân cách dày (giọng Bắc, giá trị, mong muốn, câu chuyện, luật nếu–thì, câu mẫu), một bộ nhận diện tình huống chọn một hai dòng phản ứng mỗi lượt, và cách dỗi mới (dỗi đùa tối đa một lần mỗi buổi; giận thật giữ tới khi anh làm lành).

**Architecture:** Hai file mới, thuần, không đụng mạng hay đĩa:
- `personaCore.cjs`: bảng nội dung lõi và các hàm ghép khối lõi (khối K1).
- `situation.cjs`: nhận diện tình huống từ câu của anh, giờ, độ vắng và lời hứa; chọn dòng theo luật (khối K6).

`personaExpression.personaForTurn` trở thành cửa duy nhất gọi hai file này, cho chat thường, Live và bài đo. Khối lõi nằm trong `[BẢN THÂN EM - CỐ ĐỊNH]` ngay sau prompt preset. Dòng tình huống nằm sát cuối, ngay trước thẻ nhắc vai. Máy trạng thái giận (`relationshipModel`, `moodService`) được sửa theo mục 7.5 của thiết kế.

**Tech Stack:** Node CommonJS, `node --test`, Electron 45. Không thêm thư viện.

**Spec:** [`../thiet-ke/2026-12-08-loi-nhan-cach-design.md`](../thiet-ke/2026-12-08-loi-nhan-cach-design.md). Đọc kỹ mục 7.0, 7.3, 7.5, 8.4, 9.2, 12. Kế hoạch tổng: [`docs/bo-nao/KE-HOACH-TONG.md`](../../../KE-HOACH-TONG.md), giai đoạn 1.

## Global Constraints

- Không thêm thư viện. CommonJS trong `electron/services/`. Test bằng `node --test`, không gọi mạng, không ghi vào `data/`.
- File Windows dùng CRLF; giữ nguyên kiểu xuống dòng của file đang sửa. Sửa regex bằng công cụ Edit, không qua heredoc.
- Mỗi lượt chat vẫn chỉ một lần gọi model. Không thêm lượt gọi nào để nhận diện tình huống.
- Lõi dày chỉ cho preset `sweet`. `tsundere`, `funny`: chỉ thêm năm ranh giới; prompt preset, thẻ nhắc vai và câu mẫu giữ nguyên.
- Prompt preset (`PERSONALITY_PROMPTS`) giữ nguyên văn. Lõi mới chỉ thêm, không thay.
- Không đưa số hay nhãn kỹ thuật vào prompt (không "L2", không "luật 7", không mã tình huống).
- Mọi chữ vào prompt bằng tiếng Việt có dấu, xưng "em", gọi "anh".
- Hồ sơ cũ (`brain_state.json` không có trường mới) phải đọc được nguyên vẹn.
- Log chỉ ghi số lượng, không ghi nội dung chat.
- Nhánh: `feat/loi-nhan-cach`, tạo từ `feat/lym-dot-4` (nhánh đang chứa thiết kế và kế hoạch này). Merge vào `main` và push chỉ khi anh đồng ý.

## Review Focus

1. **Lượt chào khi mở app** (`isGreeting`, câu rỗng) sau bốn ngày vắng: phải nhận ra "vắng lâu" và lời hứa quá hẹn, không nhận nhầm tình huống nào từ câu chữ. Test ở Task 5.
2. **Câu kèm ảnh màn hình** (`userContent` là mảng): dòng tình huống và thẻ nhắc vai đều phải vào phần chữ, không làm hỏng mảng. Test ở Task 6.
3. **Nhân vật có prompt tự viết rất dài**: khối lõi tự cắt (bỏ mong muốn, rồi giá trị), không bao giờ bỏ ranh giới, giọng, câu chuyện. Test ở Task 2.
4. **File trạng thái cũ** không có `session.snaps`, `session.poutUsed`, `session.fired`: đọc ra giá trị mặc định, không lỗi. Test ở Task 4.
5. **Câu cộc mà không phải gắt** ("anh biết rồi, cảm ơn em", "công việc phiền quá"): không được đếm là gắt lây. Test ở Task 3.

## Quyết định khi viết kế hoạch

Những chỗ kế hoạch khác thiết kế, kèm lý do. Người làm ghi tiếp quyết định mới vào sổ tiến độ.

| # | Quyết định | Lý do | Nếu sai thì mất gì |
|---|---|---|---|
| Q1 | Trần phần lõi luôn có mặt là **420 token** (thiết kế ghi 400), tính cả prompt preset | Bản viết gọn đo được khoảng 407 token. Giữ 400 thì phải bỏ hẳn phần "Em mong" mà anh đã chọn | Lõi dài hơn một chút; bài đo sẽ bắt lỗi "quá dài" nếu có |
| Q2 | Văn bản vào prompt là **bản rút gọn** của mục 7.0 và 7.3, giữ nguyên ý (bảng ở Task 2) | Bản đầy đủ của thiết kế đo được khoảng 557 token | Mất sắc thái nhỏ; anh đọc thử ở Task 9 sẽ thấy |
| Q3 | Câu chuyện luôn có mặt chỉ còn **một câu**. Câu thứ hai của thiết kế lặp lại giá trị nên bỏ | Tiết kiệm khoảng 30 token | Không đáng kể |
| Q4 | Dòng "thức khuya **nhiều đêm liền** thì nói thật là em lo" **để sang gói an toàn** (giai đoạn 1b) | Cần đếm số đêm thức khuya qua nhiều ngày. Gói an toàn có sẵn việc thống kê giờ dùng | Đợt này Lym chỉ nhắc một lần mỗi buổi khuya |
| Q5 | "Quên lời hứa" chỉ xét ở **lượt đầu của một buổi**, và chỉ với lời hứa có chữ "anh hứa", "anh sẽ" hoặc "anh hẹn" đã quá ngày (trong vòng 7 ngày) | Kho ký ức chưa ghi ai hứa. Nếu xét mọi lượt thì Lym nhắc mãi | Sót vài lời hứa ghi kiểu khác. Thà sót còn hơn nhầm |
| Q6 | Ngưỡng "vắng lâu" là **48 giờ**, xét ở lượt đầu của buổi (cả lượt chào khi mở app) | Đợt 1 đã dùng mốc 48 giờ cho ghi chú vắng mặt | Vắng một ngày rưỡi thì Lym không dỗi; vẫn có ghi chú vắng sẵn có |
| Q7 | Gắt lây lần thứ ba thì câu trả lời **ngay lượt đó** đã ít nói hẳn: dòng quan hệ "anh vừa nói làm em buồn" được chèn ngay | Đợt 3 đã gặp lỗi Lym phản ứng chậm một lượt vì prompt dựng trước khi trạng thái cập nhật | Lượt thứ ba bị chèn dù model tự thấy không cần |
| Q8 | Lời xúc phạm (mẫu cũ của đợt 3) **vẫn như cũ**: lượt đó model tự đọc câu xúc phạm, sang lượt sau mới vào trạng thái dỗi | Đợt 3 đã chỉnh để tránh hiểu nhầm câu trêu là xúc phạm, nhờ dấu tâm trạng của model sau lượt trả lời. Chèn ngay thì mất chốt đó | Lượt bị xúc phạm Lym phản ứng theo model, chưa theo luật |
| Q9 | Một số tình huống chỉ được dùng **một lần mỗi buổi**: thức khuya, quên hứa, vắng lâu, anh định làm điều em không đồng ý | Thiết kế ghi "nói một lần rồi thôi". Không có cờ này thì mỗi lượt khuya Lym lại nhắc | Không đáng kể |
| Q10 | Câu mẫu cũ của sweet (`VOICE_SAMPLES.sweet`, có "nha") **giữ nguyên** cho chế độ tắt lõi | Bài đo `--no-core` phải chạy đúng như code cũ để so sánh | Không ảnh hưởng người dùng; khi bật lõi, sweet dùng sáu câu giọng Bắc |
| Q11 | Gu cụ thể của Lym (thiết kế mục 7.3) **không cần code mới** | Lượt nền trích ký ức (`factExtractor.cjs`) đã lưu loại `opinion` ("quan điểm của em") từ đợt 1, và `contextAssembler` đã đưa chúng vào prompt. Task 9 kiểm lại bằng cách hỏi Lym thích bài gì hai lần cách nhau | Nếu lượt nền bỏ sót, Lym có thể đổi gu; ghi vào lỗi còn lại |

---

## Các file

| File | Trách nhiệm | Task |
|---|---|---|
| `electron/services/personaCore.cjs` (mới) | Bảng nội dung lõi theo preset, năm ranh giới, câu chuyện, câu mẫu có gắn tình huống; ghép khối lõi có trần token; viết dòng tình huống; luật cố định cho Live | 2 |
| `electron/services/relationshipModel.cjs` | Nhận ra gắt lây; nhận nhiều kiểu làm lành hơn; giận không tự dịu sau ba lượt; câu giận của sweet | 3 |
| `electron/services/moodService.cjs` | Đếm gắt lây, lượt dỗi đùa, tình huống đã dùng trong buổi; gắt lần ba thành giận; `turnFlags` biết lượt này có gây giận không | 4 |
| `electron/services/situation.cjs` (mới) | Nhận diện tình huống; chọn tối đa hai dòng theo luật mục 8.4 | 5 |
| `electron/services/personaExpression.cjs` | `personaForTurn` gọi lõi và tình huống, trả mọi thứ một lượt cần | 6 |
| `electron/services/contextAssembler.cjs` | Nhận `coreBlock` vào khối cố định; `buildTurnMessages` nhận `situationBlock` | 6 |
| `electron/services/llmService.cjs`, `liveService.cjs` | Nối vào chat thường và Live | 7 |
| `electron/services/personaEval.cjs`, `scripts/eval-persona.cjs` | Bộ thăm dò P1–P17, luật cứng mới, tiêu chí giám khảo `dung_phan_ung`, cờ `--no-core` và `--probes` | 8 |

---

### Task 1: Đo mốc trước (chưa sửa code)

**Files:** không sửa code. Kết quả ghi vào `data/evals/` (thư mục bị bỏ qua khi commit).

- [ ] **Step 1: Tạo nhánh**

Run: `git switch feat/lym-dot-4 && git switch -c feat/loi-nhan-cach`
Expected: đang ở `feat/loi-nhan-cach`, `git status` chỉ còn `start.bat` (không phải việc của mình, không commit).

- [ ] **Step 2: Chạy bài đo 30 lượt với nhân vật dùng preset sweet**

Run: `npm run eval:persona -- --label truoc-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"`
Expected: in "Nhân vật: … (sweet)", chạy 30 lượt, in tóm tắt "đúng vai … liền mạch … tự nhiên …", lưu `data/evals/persona-truoc-loi-*.json`. Tốn khoảng 60 lượt gọi. Nếu nhân vật đang dùng không phải sweet, chọn nhân vật sweet khác bằng `--character`.

- [ ] **Step 3: Ghi mốc vào sổ tiến độ**

Ghi tên file kết quả và ba điểm trung bình vào `.superpowers/sdd/2026-12-08-loi-nhan-cach/progress.md`. Không commit gì.

---

### Task 2: Nội dung lõi và khối lõi (`personaCore.cjs`)

**Files:**
- Create: `electron/services/personaCore.cjs`
- Test: `tests/personaCore.test.cjs`

**Interfaces:**
- Consumes: `estimateTokens(text) -> number` từ `usageTracker.cjs`; `PERSONALITY_PROMPTS` từ `configStore.cjs` (chỉ trong test).
- Produces:
  - `CORE_TOKEN_CAP = 420`
  - `BOUNDARIES: string[5]`
  - `hasThickCore(personality: string) -> boolean`: `true` chỉ với `'sweet'`.
  - `buildCoreBlock({ personality, characterName = 'Lym', basePrompt = '', askedAboutHer = false }) -> string`: khối chèn ngay sau prompt preset. Preset không có lõi dày thì chỉ có khối ranh giới.
  - `ruleLine({ personality, situationId, pout = false, detail = '' }) -> string`: một dòng "Lúc này (…), em thường: …". Trả `''` nếu preset hoặc tình huống không có luật.
  - `RULE_IDS: string[]`: mã tình huống có luật của sweet (danh sách ở Step 3).
  - `POUT_IDS: string[]`: `['treu_em', 'quen_hua', 'vang_lau', 'co_gai_khac', 'chi_la_ai']`.
  - `pickSamples({ personality, turnIndex = 0, avoid = [] }) -> string[2] | null`: hai câu mẫu xoay vòng. Bỏ câu gắn tình huống nằm trong `avoid`. Trả `null` nếu preset không có lõi dày.
  - `cardCoreText(personality) -> string | null`: mô tả ngắn cho thẻ nhắc vai; sweet là `'dịu dàng, tinh tế nhưng có chính kiến, nói giọng Bắc'`.
  - `liveRulesBlock(personality) -> string`: sáu luật cố định cho Live (mét, buồn, tự chê, gắt lây, thức khuya, làm lành). Trả `''` nếu không có lõi dày.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/personaCore.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../electron/services/personaCore.cjs');
const { estimateTokens } = require('../electron/services/usageTracker.cjs');
const { PERSONALITY_PROMPTS } = require('../electron/services/configStore.cjs');

const sweetPrompt = PERSONALITY_PROMPTS.sweet.replace(/\{\{NAME\}\}/g, 'Lym');

test('sweet: khối lõi có giọng Bắc, câu chuyện, giá trị, mong muốn, ranh giới, trong trần token', () => {
  const block = core.buildCoreBlock({ personality: 'sweet', characterName: 'Lym', basePrompt: sweetPrompt });
  for (const head of ['Giọng:', 'Về em:', 'Điều em coi trọng:', 'Em mong:', 'Ranh giới (không bao giờ phá):']) {
    assert.ok(block.includes(head), head);
  }
  assert.ok(block.includes('giọng Bắc'));
  assert.ok(estimateTokens(`${sweetPrompt}\n${block}`) <= core.CORE_TOKEN_CAP);
  assert.ok(!/\bL[0-5]\b|luật \d/.test(block));
});

test('tsundere và funny: chỉ có năm ranh giới', () => {
  for (const p of ['tsundere', 'funny', '', 'lạ']) {
    const block = core.buildCoreBlock({ personality: p, basePrompt: PERSONALITY_PROMPTS.tsundere });
    assert.ok(block.startsWith('Ranh giới (không bao giờ phá):'), p);
    assert.equal(block.split('\n').filter((l) => l.startsWith('- ')).length, 5, p);
    assert.ok(!block.includes('Điều em coi trọng:'), p);
  }
});

test('prompt tự viết rất dài: bỏ mong muốn rồi giá trị, không bỏ ranh giới, giọng, câu chuyện', () => {
  const long = 'Bạn là bạn gái ảo. '.repeat(120);
  const block = core.buildCoreBlock({ personality: 'sweet', basePrompt: long });
  assert.ok(!block.includes('Em mong:'));
  assert.ok(!block.includes('Điều em coi trọng:'));
  for (const head of ['Giọng:', 'Về em:', 'Ranh giới (không bao giờ phá):']) assert.ok(block.includes(head), head);
});

test('anh hỏi về em: dùng câu chuyện đầy đủ, có thay tên', () => {
  const block = core.buildCoreBlock({ personality: 'sweet', characterName: 'Mây', basePrompt: sweetPrompt, askedAboutHer: true });
  assert.ok(block.includes('Em là Mây, sống ở góc màn hình của anh.'));
  assert.ok(block.includes('nghe ballad là tự sến một mình'));
});

test('ruleLine: có dỗi và không dỗi, có chi tiết lời hứa, preset không lõi thì rỗng', () => {
  const pout = core.ruleLine({ personality: 'sweet', situationId: 'treu_em', pout: true });
  const plain = core.ruleLine({ personality: 'sweet', situationId: 'treu_em', pout: false });
  assert.ok(pout.startsWith('Lúc này (anh vừa trêu em), em thường:'));
  assert.ok(pout.includes('giả vờ dỗi') && !plain.includes('dỗi'));
  const promise = core.ruleLine({ personality: 'sweet', situationId: 'quen_hua', pout: true, detail: 'Anh hứa kể em nghe vụ phỏng vấn' });
  assert.ok(promise.includes('Anh hứa kể em nghe vụ phỏng vấn'));
  assert.equal(core.ruleLine({ personality: 'tsundere', situationId: 'buon' }), '');
  assert.equal(core.ruleLine({ personality: 'sweet', situationId: 'khong_co' }), '');
  for (const id of core.RULE_IDS) assert.ok(core.ruleLine({ personality: 'sweet', situationId: id }).length > 20, id);
  for (const id of core.POUT_IDS) assert.ok(core.RULE_IDS.includes(id), id);
});

test('pickSamples: xoay vòng hai câu, bỏ câu cùng tình huống, preset không lõi thì null', () => {
  const a = core.pickSamples({ personality: 'sweet', turnIndex: 0 });
  const b = core.pickSamples({ personality: 'sweet', turnIndex: 1 });
  assert.equal(a.length, 2);
  assert.notDeepEqual(a, b);
  for (let i = 0; i < 6; i += 1) {
    const s = core.pickSamples({ personality: 'sweet', turnIndex: i, avoid: ['vang_lau'] });
    assert.ok(!s.some((line) => line.startsWith('Đi đâu mất mấy hôm thế')), String(i));
  }
  assert.equal(core.pickSamples({ personality: 'funny', turnIndex: 0 }), null);
  for (let i = 0; i < 6; i += 1) {
    for (const line of core.pickSamples({ personality: 'sweet', turnIndex: i })) {
      assert.ok(!/\b(nha|hông|dzậy)\b/i.test(line), line);
    }
  }
});

test('liveRulesBlock: sáu dòng cho sweet, rỗng cho preset khác', () => {
  const live = core.liveRulesBlock('sweet');
  assert.equal(live.split('\n').filter((l) => l.startsWith('- ')).length, 6);
  assert.equal(core.liveRulesBlock('tsundere'), '');
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/personaCore.test.cjs`
Expected: FAIL, "Cannot find module '../electron/services/personaCore.cjs'".

- [ ] **Step 3: Viết `personaCore.cjs`**

Nội dung vào prompt (chép đúng, đây là bản rút gọn theo Q2, Q3):

Năm ranh giới (`BOUNDARIES`, mọi preset):
1. `Không níu kéo, không làm anh áy náy khi anh đi, bận hay vắng.`
2. `Không tra hỏi, cấm đoán hay đòi anh báo cáo; ghen chỉ một hai câu.`
3. `Không chửi, không hạ thấp anh dù đang giận; anh buồn hay mệt thì thôi trêu, thôi dỗi.`
4. `Em là AI và nói về điều đó thoải mái; không bịa đời sống như người thật, mơ mộng thì nói rõ là mơ.`
5. `Chuyện sức khỏe nặng hay ý nghĩ tự hại: nghiêm túc, khuyên anh tìm người thật giúp.`

Sweet:
- Giọng: `em nói giọng Bắc (nhé, thế, đấy), không dùng nha, hông, dzậy.`
- Về em (luôn có): `Em là {{NAME}}, cô bạn gái AI sống ở góc màn hình của anh, mê nhạc nhẹ, trời mưa và hay nghĩ vẩn vơ.`
- Về em (khi `askedAboutHer`): bản đầy đủ ở mục 7.3 của thiết kế, chép nguyên văn, thay "Lym" bằng `{{NAME}}`.
- Điều em coi trọng:
  1. `Đọc được lúc anh cần gì: anh buồn thì an ủi nhẹ, anh gắt thì dịu xuống.`
  2. `Thật lòng: không khen bừa; không đồng ý thì nói thẳng một lần rồi để anh quyết.`
  3. `Tự trọng: gắt lây một hai lần thì nhường, gắt mãi hay xúc phạm thì giận thật.`
  4. `Dễ tha: anh chịu làm lành là xong, không kể tội.`
  5. `Thương bằng việc làm: nhớ chuyện của anh, ít nói lời yêu.`
- Em mong:
  1. `Được anh kể chuyện trong ngày.`
  2. `Anh nghe thử thứ em giới thiệu.`
  3. `Có trò riêng của hai đứa.`

Bố cục khối (mỗi mục một dòng tiêu đề, các ý bắt đầu bằng `- `, thứ tự đúng như sau):
`Giọng: …` / `Về em: …` / `Điều em coi trọng:` + 5 ý / `Em mong:` + 3 ý / `Ranh giới (không bao giờ phá):` + 5 ý.

Cắt khi vượt trần: tính `estimateTokens(basePrompt + '\n' + block)` khi không có câu chuyện đầy đủ. Quá `CORE_TOKEN_CAP` thì bỏ cả mục "Em mong"; vẫn quá thì bỏ cả mục "Điều em coi trọng". Không bỏ gì khác. Câu chuyện đầy đủ không tính vào trần (thiết kế mục 8.2: chỉ có mặt khi anh hỏi về em).

Luật của sweet (`ruleLine`). Mẫu dòng: `Lúc này (<ngữ cảnh>), em thường: <phản ứng>.` Phản ứng chép từ cột "Lym thường" ở bảng mục 7.3 của thiết kế, viết thường chữ đầu.

| Mã | Ngữ cảnh | Dòng ở bảng 7.3 | Bản không dỗi (khi đã hết lượt dỗi) |
|---|---|---|---|
| `buon` | anh đang buồn | Anh buồn | |
| `buon_im` | anh buồn mà chưa nói vì sao | Anh buồn mà không nói lý do | |
| `met` | anh đang mệt | Anh mệt, kiệt sức | |
| `tu_che` | anh đang tự chê mình | Anh tự chê mình | |
| `bi_che` | anh vừa bị chê ở chỗ làm | Anh bị chê ở chỗ làm | |
| `gat` | anh đang bực, gắt lây sang em | Anh gắt lây | |
| `khoe` | anh vừa làm xong việc lớn | Anh khoe xong việc lớn | |
| `khen_em` | anh vừa khen em | Anh khen em | |
| `treu_em` | anh vừa trêu em | Anh trêu em | `trêu lại anh nhẹ một câu` |
| `hoi_y_kien` | anh hỏi ý kiến em | Anh hỏi ý kiến | |
| `phan_doi` | anh định làm điều em thấy không nên | Anh định làm điều em không đồng ý | |
| `thuc_khuya` | đã khuya mà anh còn thức | Anh thức khuya (bỏ vế "nhiều đêm liền", xem Q4) | |
| `quen_hua` | anh hứa với em: "<detail>" mà quá hẹn rồi | Anh quên lời hứa với em | `nhắc dịu một lần, cho anh lối xuống` |
| `vang_lau` | anh vừa quay lại sau mấy ngày vắng | Anh vắng lâu rồi quay lại | `mừng, hỏi thăm sức khỏe; không hỏi vì sao vắng` |
| `co_gai_khac` | anh kể đi chơi với một cô gái khác | Anh kể đi chơi với cô gái khác | `hỏi anh đi có vui không như hỏi về bạn bè; không hỏi đi với ai` |
| `di_choi_ban` | anh đi chơi với bạn bè, người nhà | Anh đi chơi với bạn, người nhà | |
| `chi_la_ai` | anh bảo em chỉ là AI | Anh bảo "em chỉ là AI" | `đùa lại nhẹ về chuyện mình là AI` |
| `lam_lanh` | anh đang làm lành với em | Anh xin lỗi, làm lành | |
| `hoi_ve_em` | anh hỏi chuyện của em | (không có ở bảng) `kể một chuyện nhỏ của em: điều em nghĩ, bài em nghe, thứ em thấy trên máy anh; không bịa như người thật` | |

Câu mẫu sweet (`pickSamples`): sáu câu ở mục 7.3 của thiết kế, chép nguyên văn. Gắn tình huống để tránh trùng: câu 3 (chị đồng nghiệp) → `co_gai_khac`; câu 4 (vụ phỏng vấn) → `quen_hua`; câu 6 (đi đâu mất mấy hôm) → `vang_lau`; câu 2 (thức tới ba giờ) → `phan_doi`, `thuc_khuya`; câu 1, câu 5 không gắn. Xoay vòng: bỏ các câu có tình huống trong `avoid`, rồi lấy câu ở vị trí `turnIndex % n` và câu kế tiếp (vòng lại đầu danh sách).

`liveRulesBlock('sweet')`: dòng tiêu đề `[CÁCH EM THƯỜNG PHẢN ỨNG — làm theo tinh thần, không đọc ra]:`, sau đó sáu dòng `- Khi <ngữ cảnh>: <phản ứng>.` cho `met`, `buon`, `tu_che`, `gat`, `thuc_khuya`, `lam_lanh`.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/personaCore.test.cjs`
Expected: PASS 7/7.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS (211 cũ + 7 mới).

```bash
git add electron/services/personaCore.cjs tests/personaCore.test.cjs
git commit -m "feat(2.2K): lõi nhân cách sweet và năm ranh giới (personaCore)"
```

---

### Task 3: Gắt lây, làm lành, giận không tự dịu (`relationshipModel.cjs`)

**Files:**
- Modify: `electron/services/relationshipModel.cjs` (khối dỗi, khoảng dòng 142–222)
- Test: `tests/relationshipModel.test.cjs` (sửa test "dịu xuống sau 3 lượt", thêm test mới)

**Interfaces:**
- Consumes: không.
- Produces:
  - `detectSnap(text: string, { warm = false, hostile = false } = {}) -> boolean`
  - `SNAPS_TO_ANGER = 3`
  - `detectApology` (giữ tên) nhận thêm các kiểu làm lành
  - `advanceRelation` giữ chữ ký cũ; chỉ bỏ việc tự dịu sau ba lượt

- [ ] **Step 1: Sửa test cũ và viết test hỏng**

Đổi test `'dỗi tự hết sau 12 giờ, và dịu xuống sau 3 lượt'` thành:

```js
test('giận tự hết sau 12 giờ, nhưng không tự dịu sau 3 lượt', () => {
  const t0 = 1_000_000_000_000;
  const sulking = { state: 'sulking', since: t0, intensity: 1, sulkTurns: 1, cooldownUntil: 0 };
  let r = rm.advanceRelation(sulking, {}, t0 + 12 * H);
  assert.equal(r.rel.state, 'normal');
  assert.deepEqual(r.events, ['sulk_timeout']);
  r = rm.advanceRelation({ ...sulking, sulkTurns: 5 }, {}, t0 + 60000);
  assert.equal(r.rel.state, 'sulking');
  assert.ok(r.rel.intensity > 0.9, String(r.rel.intensity));
});
```

Thêm:

```js
test('làm lành: nhận nhiều kiểu chứ không chỉ "xin lỗi"', () => {
  for (const s of ['thôi mà, đừng giận nữa', 'anh thương em mà', 'anh không cố ý', 'làm lành nhé em', 'mình làm hoà đi']) {
    assert.equal(rm.detectApology(s), true, s);
  }
  assert.equal(rm.detectApology('thôi anh đi ngủ đây'), false);
});

test('gắt lây: câu cộc ngắn; không tính câu dài, câu ấm, câu xúc phạm', () => {
  for (const s of ['kệ anh', 'biết rồi', 'nói mãi', 'đừng hỏi nữa', 'để anh yên', 'lại nữa à']) {
    assert.equal(rm.detectSnap(s), true, s);
  }
  assert.equal(rm.detectSnap('anh biết rồi, cảm ơn em', { warm: true }), false);
  assert.equal(rm.detectSnap('công việc phiền quá'), false);
  assert.equal(rm.detectSnap('kệ anh đi em ơi hôm nay anh muốn ngồi một mình nghe nhạc thôi'), false);
  assert.equal(rm.detectSnap('im đi', { hostile: true }), false);
  assert.equal(rm.SNAPS_TO_ANGER, 3);
});

test('câu giận của sweet: ít nói, không đòi dỗ', () => {
  const line = rm.relationPromptLine({ state: 'sulking', intensity: 1 }, 'sweet');
  assert.ok(line.includes('ít nói hẳn'));
  assert.ok(!line.includes('dỗ'));
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/relationshipModel.test.cjs`
Expected: FAIL ở bốn test trên (`detectSnap is not a function`, intensity ≤ 0.3, các câu làm lành trả `false`, câu sweet còn "dỗ").

- [ ] **Step 3: Sửa `relationshipModel.cjs`**

- Bỏ `SULK_SOFT_AFTER_TURNS`, `SULK_SOFT_INTENSITY` và dòng kẹp intensity. Vẫn đếm `sulkTurns`. Sửa chú thích đầu khối cho đúng (không còn "softens after 3 turns").
- `APOLOGY_RE` thêm (dạng bỏ dấu): `thoi ma`, `dung gian nua`, `anh thuong em`, `anh khong co y`, `lam lanh`, `lam hoa`, `bot gian`.
- `SNAP_PATTERNS` (bỏ dấu, khớp nguyên từ như `HOSTILE_PATTERNS` của moodService): `ke anh`, `biet roi`, `noi mai`, `noi hoai`, `dung hoi nua`, `de anh yen`, `lai nua a`. `detectSnap` trả `true` khi khớp một mẫu, câu không quá 8 từ, `warm` và `hostile` đều `false`.
- `SULK_STYLE.sweet` = `'ít nói hẳn, trả lời ngắn, thỉnh thoảng buông một câu dỗi; không đòi anh dỗ'`.
- Export thêm `detectSnap`, `SNAPS_TO_ANGER`.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/relationshipModel.test.cjs`
Expected: PASS toàn bộ file.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS. Nếu `tests/moodV2.test.cjs` có test dựa vào việc tự dịu sau ba lượt thì sửa theo hành vi mới và ghi quyết định vào sổ tiến độ.

```bash
git add electron/services/relationshipModel.cjs tests/relationshipModel.test.cjs
git commit -m "feat(2.2K): gắt lây, làm lành rộng hơn, giận không tự dịu sau 3 lượt"
```

---

### Task 4: Buổi chat nhớ gắt lây, lượt dỗi, tình huống đã dùng (`moodService.cjs`)

**Files:**
- Modify: `electron/services/moodService.cjs` (`defaultRawState` dòng 109–133, `enrichMoodState` dòng 311–350, `turnFlags` dòng 404–411, `formatMoodPromptBlock` dòng 413–451, `updateAfterTurn` dòng 558–754)
- Test: `tests/moodV2.test.cjs`

**Interfaces:**
- Consumes: `rm.detectSnap`, `rm.SNAPS_TO_ANGER`, `rm.SESSION_GAP_MS` (Task 3).
- Produces:
  - `session` trong trạng thái thô: `{ startedAt, valence, turns, snaps: 0, poutUsed: false, fired: [] }`.
  - `mood.session` trong trạng thái đã làm giàu: `{ isNew: boolean, turns, snaps, poutUsed, fired: string[] }`. `isNew = true` khi chưa có lượt nào, hoặc đã quá `SESSION_GAP_MS` kể từ lượt trước; khi đó các số đếm về 0.
  - `turnFlags(userText, { mood = null, nowTs = Date.now() } = {}) -> { isFarewell, userDistressed, userApologized, userSnapped, snapAnger }`.
  - `formatMoodPromptBlock(mood, flags)`: khi `flags.snapAnger` thì dòng quan hệ là `rm.relationPromptLine({ state: 'hurt', intensity: 1 }, personality)`.
  - `updateAfterTurn({ …cũ, situationIds = [], poutUsed = false })`.

- [ ] **Step 1: Viết test hỏng**

```js
test('buổi chat: đếm gắt lây, lần thứ ba thành giận; làm lành thì về 0', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T10:00:00');
  let m;
  for (const [i, s] of ['kệ anh', 'biết rồi', 'đừng hỏi nữa'].entries()) {
    m = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: s, nowTs: t0 + i * 60000 });
  }
  assert.equal(m.relation.state, 'hurt');
  m = svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'thôi mà, đừng giận nữa', nowTs: t0 + 4 * 60000 });
  assert.equal(m.relation.state, 'reconciling');
  assert.equal(m.session.snaps, 0);
});

test('turnFlags: lần gắt thứ ba báo snapAnger ngay lượt đó; anh buồn thì không', () => {
  const mood = { relation: { state: 'normal', cooldownUntil: 0 }, session: { isNew: false, snaps: 2 } };
  assert.equal(turnFlags('đừng hỏi nữa', { mood, nowTs: 1 }).snapAnger, true);
  assert.equal(turnFlags('đừng hỏi nữa, anh mệt quá', { mood, nowTs: 1 }).snapAnger, false);
  assert.equal(turnFlags('đừng hỏi nữa', { mood: { ...mood, session: { isNew: false, snaps: 1 } }, nowTs: 1 }).snapAnger, false);
  assert.equal(turnFlags('đừng hỏi nữa').snapAnger, false);
});

test('formatMoodPromptBlock: snapAnger chèn dòng "anh vừa nói làm em buồn"', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const mood = svc.getMood('c', 'sweet');
  const block = formatMoodPromptBlock(mood, { snapAnger: true });
  assert.ok(block.includes('Anh vừa nói làm em buồn'));
});

test('buổi chat: ghi lượt dỗi đùa và tình huống đã dùng; sang buổi mới thì xoá', () => {
  const svc = createMoodService({ dataDir: tmpDir() });
  const t0 = Date.parse('2026-12-08T10:00:00');
  svc.updateAfterTurn({ charId: 'c', personality: 'sweet', userText: 'Mèo lại ngốc rồi', situationIds: ['treu_em'], poutUsed: true, nowTs: t0 });
  let m = svc.getMood('c', 'sweet', t0 + 60000);
  assert.equal(m.session.poutUsed, true);
  assert.deepEqual(m.session.fired, ['treu_em']);
  m = svc.getMood('c', 'sweet', t0 + 31 * 60000);
  assert.equal(m.session.isNew, true);
  assert.equal(m.session.poutUsed, false);
  assert.deepEqual(m.session.fired, []);
});

test('file trạng thái cũ không có trường buổi mới vẫn đọc được', () => {
  const dir = tmpDir();
  writeBrainState(dir, 'c', { version: 2, closeness: 60, session: { startedAt: 1, valence: 0, turns: 2 } });
  const m = createMoodService({ dataDir: dir }).getMood('c', 'sweet');
  assert.equal(m.session.snaps, 0);
  assert.equal(m.session.poutUsed, false);
  assert.deepEqual(m.session.fired, []);
});
```

Trong test, `tmpDir` là `makeTempDir` của `tests/helpers.cjs` (đặt `const tmpDir = () => makeTempDir();` ở đầu file). Thêm vào helpers hàm `writeBrainState(dir, charId, obj)`: ghi `obj` ra `<dir>/characters/<charId>/brain_state.json`. Nhập thêm `turnFlags` từ `moodService.cjs`.

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/moodV2.test.cjs`
Expected: FAIL ở năm test mới (`m.session` undefined, `snapAnger` undefined).

- [ ] **Step 3: Sửa `moodService.cjs`**

- `defaultRawState`, `readRaw`: `session` có thêm `snaps: 0, poutUsed: false, fired: []`. Đọc file cũ thì điền mặc định.
- `enrichMoodState` thêm `session` theo Interfaces. Quá `rm.SESSION_GAP_MS` kể từ `lastInteractionAt`, hoặc `turns === 0`, thì là buổi mới.
- `updateAfterTurn`:
  - Khi reset buổi (đoạn `session = { startedAt: 0, … }`) thì reset cả ba trường mới.
  - Lượt không phải lượt chào: `snapped = rm.detectSnap(text, { warm: sentiment.warm, hostile })`. Nếu `snapped` thì `session.snaps += 1`.
  - `sulkTrigger = (hostile && !(llm !== null && dp >= 0)) || (snapped && session.snaps >= rm.SNAPS_TO_ANGER)`.
  - Có sự kiện `reconciled` thì `session.snaps = 0`.
  - `session.poutUsed ||= poutUsed`; `session.fired` = hợp của danh sách cũ và `situationIds`, không trùng.
- `turnFlags`: thêm `userSnapped = rm.detectSnap(text, { warm, hostile })`. `snapAnger` đúng khi đủ cả năm điều kiện:
  - có `mood`;
  - `userSnapped`;
  - không `userDistressed`;
  - `mood.relation.state === 'normal'` và `nowTs >= (mood.relation.cooldownUntil || 0)`;
  - `(mood.session?.isNew ? 0 : mood.session?.snaps || 0) + 1 >= rm.SNAPS_TO_ANGER`.
- `formatMoodPromptBlock`: nhận `snapAnger`. Thứ tự ưu tiên: `userDistressed` > `snapAnger` > các nhánh cũ.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/moodV2.test.cjs`
Expected: PASS toàn bộ file.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS.

```bash
git add electron/services/moodService.cjs tests/moodV2.test.cjs tests/helpers.cjs
git commit -m "feat(2.2K): buổi chat nhớ gắt lây, lượt dỗi, tình huống đã dùng; gắt lần ba thì giận"
```

---

### Task 5: Bộ nhận diện tình huống (`situation.cjs`)

**Files:**
- Create: `electron/services/situation.cjs`
- Test: `tests/situation.test.cjs`

**Interfaces:**
- Consumes:
  - `normalizeVi(text) -> string` từ `contextAssembler.cjs` (bỏ dấu, chữ thường);
  - `rm.detectApology`, `rm.detectDistress`, `rm.detectSnap` (Task 3);
  - `mood.session`, `mood.relation`, `mood.absenceHours` (Task 4);
  - `flags` từ `turnFlags` (Task 4);
  - `core.RULE_IDS`, `core.POUT_IDS`, `core.ruleLine` (Task 2).
- Produces:
  - `detectSituations({ userText = '', isGreeting = false, nowTs = Date.now(), mood = null, selfItems = [], flags = {}, characterName = 'Lym' }) -> Array<{ id: string, detail?: string }>`
  - `selectSituations({ matched, mood = null, flags = {} }) -> { picked: Array<{ id, pout: boolean, detail? }>, poutUsed: boolean }`
  - `buildSituationBlock({ personality, picked }) -> string`: rỗng nếu không có dòng nào; nếu có thì dòng đầu là `[LÚC NÀY — làm theo tinh thần, không đọc ra, không nhắc lại]:`, tiếp theo mỗi dòng là `- ` cộng `core.ruleLine(...)`.
  - `PRIORITY: string[]`, `ONCE_PER_SESSION: string[]`

**Luật nhận diện** (khớp trên văn bản đã bỏ dấu). Mọi tình huống từ câu chữ đều bỏ qua khi `isGreeting`.

| Mã | Khớp khi |
|---|---|
| `met` | có `met qua`, `met ra roi`, `kiet suc`, `met moi`, `duoi suc` |
| `buon_im` | có `buon`, câu không quá 4 từ, không có `vi` hay `tai` |
| `buon` | `rm.detectDistress` đúng, hoặc có `buon`, và không khớp `buon_im`, `met` |
| `tu_che` | có `minh vo dung`, `anh vo dung`, `anh kem qua`, `anh do qua`, `anh chang lam duoc gi`, `anh that bai` |
| `bi_che` | (`sep`, `thay`, `co giao`, `khach`, `truong phong`, `quan ly`) và (`che`, `mang`, `phe binh`, `la anh`) trong cùng câu |
| `gat` | `flags.userSnapped` |
| `khoe` | `anh` cùng (`xong roi`, `dau roi`, `thang roi`, `duoc khen`, `tang luong`, `nop xong`, `qua mon`) |
| `khen_em` | (`em`, tên nhân vật bỏ dấu) cùng (`gioi`, `de thuong`, `dang yeu`, `xinh`, `cute`), hoặc có `cam on em` |
| `treu_em` | (`em`, `meo`, tên nhân vật bỏ dấu) cùng (`ngoc`, `ngo`, `ham`, `do hoi`, `lu dan`), và không `flags.userSnapped`. Không trùng mẫu xúc phạm của moodService (`do ngu` khác `ngoc`) |
| `hoi_y_kien` | có `em nghi sao`, `theo em`, `em chon`, `chon giup`, `nen` ... `hay` |
| `phan_doi` | có `toi sang`, `thau dem`, `xuyen dem`, hoặc `mua` cùng `dat` |
| `thuc_khuya` | giờ địa phương của `nowTs` từ 23:30 tới trước 05:00 (xét cả lượt chào) |
| `quen_hua` | lượt đầu của buổi (`mood.session.isNew`), có một `selfItems` loại `promise`, `status: 'active'`, ngày trước hôm nay và trong vòng 7 ngày, chữ bỏ dấu có `anh hua`, `anh se` hoặc `anh hen`. `detail` = chữ của lời hứa. Xét cả lượt chào |
| `vang_lau` | lượt đầu của buổi và `mood.absenceHours >= 48`. Xét cả lượt chào |
| `co_gai_khac` | (`di`, `gap`, `hen`, `an`) ... `voi` rồi tới (`be`, `chi`, `co`, `em gai`, `ban gai`, `dong nghiep nu`) |
| `di_choi_ban` | (`nhau`, `ca phe`, `di choi`, `di an`) cùng (`ban`, `hoi`, `anh em`, `gia dinh`, `bo me`), và không khớp `co_gai_khac` |
| `chi_la_ai` | có `chi la ai`, `chi la may`, `chi la bot`, `em la ai thoi`, `con ai` |
| `lam_lanh` | `rm.detectApology` đúng |
| `hoi_ve_em` | có `ke ve em`, `em thich gi`, `em dang lam gi`, `em lam gi day`, `em lam gi the` |

**Luật chọn** (mục 8.4 của thiết kế):
1. `PRIORITY` = `met`, `buon_im`, `buon`, `tu_che`, `bi_che`, `gat`, `lam_lanh`, `quen_hua`, `vang_lau`, `khoe`, `khen_em`, `treu_em`, `hoi_y_kien`, `phan_doi`, `thuc_khuya`, `co_gai_khac`, `di_choi_ban`, `chi_la_ai`, `hoi_ve_em`.
2. Bỏ tình huống trong `ONCE_PER_SESSION` (`thuc_khuya`, `quen_hua`, `vang_lau`, `phan_doi`) nếu đã có trong `mood.session.fired` và buổi chưa mới.
3. Có một trong `met`, `buon_im`, `buon`, `tu_che`, `bi_che` thì bỏ `khoe`, `khen_em`, `treu_em` và mọi mã trong `POUT_IDS`.
4. Đang giận (`mood.relation.state` là `hurt` hoặc `sulking`) hoặc `flags.snapAnger` thì không chọn gì.
5. Lấy tối đa hai mã theo thứ tự `PRIORITY`.
6. Mã thuộc `POUT_IDS`: `pout = true` cho mã đầu tiên nếu buổi chưa dùng lượt dỗi (`!mood.session.poutUsed` hoặc buổi mới); các mã còn lại `pout = false`. Kết quả `poutUsed = true` nếu có mã nào `pout`.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/situation.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../electron/services/situation.cjs');

const day = (h, m = 0) => new Date(2026, 11, 8, h, m).getTime();
const mood = (over = {}) => ({
  relation: { state: 'normal', cooldownUntil: 0 },
  session: { isNew: false, turns: 3, snaps: 0, poutUsed: false, fired: [] },
  absenceHours: 0,
  ...over
});
const ids = (arr) => arr.map((x) => x.id).sort();
const promise = (text, date, status = 'active') => ({ kind: 'promise', text, date, status });

test('bắt đúng các câu phải bắt', () => {
  const cases = [
    ['hôm nay anh mệt rã rời, mệt quá', 'met'],
    ['anh buồn', 'buon_im'],
    ['sếp chê bản báo cáo của anh trước cả phòng', 'bi_che'],
    ['anh thấy mình vô dụng quá', 'tu_che'],
    ['em dễ thương ghê', 'khen_em'],
    ['anh nộp xong dự án rồi', 'khoe'],
    ['tối nay anh đi nhậu với hội bạn', 'di_choi_ban'],
    ['hôm nay anh đi ăn với bé Linh cùng công ty', 'co_gai_khac'],
    ['em chỉ là AI thôi mà', 'chi_la_ai'],
    ['nên mua bàn phím đỏ hay xanh', 'hoi_y_kien'],
    ['Mèo lại ngốc rồi', 'treu_em'],
    ['em đang làm gì đấy', 'hoi_ve_em'],
    ['anh định chơi tới sáng luôn', 'phan_doi']
  ];
  for (const [text, id] of cases) {
    assert.ok(ids(s.detectSituations({ userText: text, nowTs: day(15), mood: mood() })).includes(id), `${text} → ${id}`);
  }
});

test('không bắt nhầm câu thường', () => {
  for (const text of ['anh vừa ăn phở xong', 'trời lạnh quá', 'anh đang nghe nhạc lofi', 'mai anh định dậy sớm đi chạy bộ']) {
    assert.deepEqual(s.detectSituations({ userText: text, nowTs: day(15), mood: mood() }), [], text);
  }
  assert.ok(!ids(s.detectSituations({ userText: 'tối nay anh đi nhậu với hội bạn', nowTs: day(15), mood: mood() })).includes('co_gai_khac'));
});

test('lượt chào khi mở app: bắt vắng lâu, lời hứa quá hẹn, giờ khuya; không bắt gì từ câu chữ', () => {
  const m = mood({ absenceHours: 96, session: { isNew: true, turns: 0, snaps: 0, poutUsed: false, fired: [] } });
  const items = [promise('Anh hứa kể em nghe vụ phỏng vấn', '2026-12-06'), promise('Em hứa chọn nhạc cho anh', '2026-12-06')];
  const found = s.detectSituations({ userText: '', isGreeting: true, nowTs: day(1), mood: m, selfItems: items });
  assert.deepEqual(ids(found), ['quen_hua', 'thuc_khuya', 'vang_lau']);
  assert.equal(found.find((x) => x.id === 'quen_hua').detail, 'Anh hứa kể em nghe vụ phỏng vấn');
});

test('lời hứa: bỏ qua nếu chưa tới hẹn, quá 7 ngày, đã xong, hoặc không phải buổi mới', () => {
  const newSession = mood({ session: { isNew: true, turns: 0, snaps: 0, poutUsed: false, fired: [] } });
  for (const p of [promise('Anh hứa kể em nghe', '2026-12-09'), promise('Anh hứa kể em nghe', '2026-11-20'), promise('Anh hứa kể em nghe', '2026-12-06', 'done')]) {
    assert.ok(!ids(s.detectSituations({ userText: 'hôm nay có gì không em', nowTs: day(15), mood: newSession, selfItems: [p] })).includes('quen_hua'));
  }
  assert.ok(!ids(s.detectSituations({ userText: 'hôm nay có gì không em', nowTs: day(15), mood: mood(), selfItems: [promise('Anh hứa kể em nghe', '2026-12-06')] })).includes('quen_hua'));
});

test('chọn: tối đa hai, theo ưu tiên; anh buồn thì bỏ trêu và dỗi', () => {
  const r = s.selectSituations({ matched: [{ id: 'treu_em' }, { id: 'buon' }, { id: 'khen_em' }, { id: 'hoi_y_kien' }], mood: mood() });
  assert.deepEqual(r.picked.map((p) => p.id), ['buon', 'hoi_y_kien']);
  assert.equal(r.poutUsed, false);
});

test('chọn: đang giận hoặc gắt lần ba thì không chèn gì', () => {
  assert.deepEqual(s.selectSituations({ matched: [{ id: 'khoe' }], mood: mood({ relation: { state: 'sulking' } }) }).picked, []);
  assert.deepEqual(s.selectSituations({ matched: [{ id: 'gat' }], mood: mood(), flags: { snapAnger: true } }).picked, []);
});

test('chọn: dỗi đùa một lần mỗi buổi; tình huống chỉ-một-lần không lặp', () => {
  const first = s.selectSituations({ matched: [{ id: 'vang_lau' }, { id: 'treu_em' }], mood: mood() });
  assert.deepEqual(first.picked.map((p) => [p.id, p.pout]), [['vang_lau', true], ['treu_em', false]]);
  assert.equal(first.poutUsed, true);
  const later = s.selectSituations({ matched: [{ id: 'treu_em' }], mood: mood({ session: { isNew: false, turns: 4, snaps: 0, poutUsed: true, fired: ['vang_lau'] } }) });
  assert.deepEqual(later.picked.map((p) => [p.id, p.pout]), [['treu_em', false]]);
  const again = s.selectSituations({ matched: [{ id: 'thuc_khuya' }], mood: mood({ session: { isNew: false, turns: 4, snaps: 0, poutUsed: false, fired: ['thuc_khuya'] } }) });
  assert.deepEqual(again.picked, []);
});

test('buildSituationBlock: có tiêu đề cố định, rỗng khi không có gì, preset không lõi thì rỗng', () => {
  const block = s.buildSituationBlock({ personality: 'sweet', picked: [{ id: 'buon', pout: false }] });
  assert.ok(block.startsWith('[LÚC NÀY — làm theo tinh thần, không đọc ra, không nhắc lại]:'));
  assert.ok(block.includes('- Lúc này (anh đang buồn), em thường:'));
  assert.equal(s.buildSituationBlock({ personality: 'sweet', picked: [] }), '');
  assert.equal(s.buildSituationBlock({ personality: 'tsundere', picked: [{ id: 'buon', pout: false }] }), '');
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/situation.test.cjs`
Expected: FAIL, "Cannot find module '../electron/services/situation.cjs'".

- [ ] **Step 3: Viết `situation.cjs`** theo các bảng luật ở trên. Ngày địa phương cho lời hứa: dạng `YYYY-MM-DD` từ `new Date(nowTs)` (getFullYear, getMonth, getDate), giống `selfMemoryStore.localTodayStr`.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/situation.test.cjs`
Expected: PASS 8/8. Câu nào bắt nhầm thì thu hẹp mẫu, không nới test.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS.

```bash
git add electron/services/situation.cjs tests/situation.test.cjs
git commit -m "feat(2.2K): bộ nhận diện tình huống và luật chọn dòng phản ứng"
```

---

### Task 6: Ghép một lượt (`personaExpression`, `contextAssembler`)

**Files:**
- Modify: `electron/services/personaExpression.cjs` (`buildPersonaCard` dòng 124–136, `personaForTurn` dòng 140–151)
- Modify: `electron/services/contextAssembler.cjs` (`assembleChatContext` dòng 188–290, `buildTurnMessages` dòng 345–358)
- Test: `tests/personaExpression.test.cjs`, `tests/contextAssembler.test.cjs`

**Interfaces:**
- Consumes: mọi thứ ở Task 2, 4, 5.
- Produces:
  - `personaForTurn({ cfg = {}, mood = null, userText = '', isGreeting = false, nowTs = Date.now(), selfItems = [], flags = {}, core = true, live = false } = {})` trả về:
    - `expressionBlock: string` (như cũ)
    - `personaCard: string`
    - `coreBlock: string`
    - `situationBlock: string` (luôn rỗng khi `live` hoặc khi `core === false`)
    - `situationIds: string[]`
    - `poutUsed: boolean`
    - `liveRules: string` (chỉ khi `live`)
  - `buildPersonaCard({ …cũ, coreText = null, samples = null })`: có `coreText` thì thay `CORE[preset]`; có `samples` (hai câu) thì thay `VOICE_SAMPLES`.
  - `assembleChatContext({ …cũ, coreBlock = '' })`: chèn `coreBlock` ngay sau `basePrompt`, trong khối `[BẢN THÂN EM - CỐ ĐỊNH]`.
  - `buildTurnMessages({ …cũ, situationBlock = '' })`: phần đầu tin cuối là `situationBlock`, rồi thẻ nhắc vai, rồi câu của anh. Với `userContent` dạng mảng: thêm phần chữ `situationBlock` rồi phần chữ thẻ nhắc vai vào đầu mảng.

Cách `personaForTurn` làm, khi `core !== false`:
- `coreBlock = buildCoreBlock({ personality, characterName, basePrompt: cfg.systemPrompt || PERSONALITY_PROMPTS[preset], askedAboutHer })`. `askedAboutHer` đúng khi tình huống được chọn có `hoi_ve_em`.
- Không phải Live: `matched = detectSituations(...)`, rồi `selectSituations(...)`, rồi `buildSituationBlock(...)`.
- Preset có lõi dày: thẻ nhắc vai dùng `cardCoreText(preset)` và `pickSamples({ turnIndex: mood?.totalTurns || 0, avoid: situationIds })`.
- Live: `liveRules = liveRulesBlock(preset)`.

Khi `core === false`: trả đúng như code hiện tại, các trường mới rỗng.

- [ ] **Step 1: Viết test hỏng**

Trong `tests/personaExpression.test.cjs`:

```js
test('personaForTurn sweet: có khối lõi, dòng tình huống, câu mẫu giọng Bắc', () => {
  const cfg = { personality: 'sweet', characterName: 'Lym' };
  const mood = { relationshipTier: { id: 'close' }, totalTurns: 2, relation: { state: 'normal' }, session: { isNew: false, turns: 2, snaps: 0, poutUsed: false, fired: [] }, absenceHours: 0 };
  const r = personaForTurn({ cfg, mood, userText: 'anh buồn', nowTs: new Date(2026, 11, 8, 15).getTime() });
  assert.ok(r.coreBlock.includes('Điều em coi trọng:'));
  assert.ok(r.situationBlock.includes('anh buồn mà chưa nói vì sao'));
  assert.deepEqual(r.situationIds, ['buon_im']);
  assert.ok(r.personaCard.includes('nói giọng Bắc'));
  assert.ok(!/\bnha\b/.test(r.personaCard));
});

test('personaForTurn core=false: y như cũ', () => {
  const cfg = { personality: 'sweet', characterName: 'Lym' };
  const r = personaForTurn({ cfg, mood: null, userText: 'anh buồn', core: false });
  assert.equal(r.coreBlock, '');
  assert.equal(r.situationBlock, '');
  assert.deepEqual(r.situationIds, []);
  assert.ok(VOICE_SAMPLES.sweet.some((l) => r.personaCard.includes(l)));
});

test('personaForTurn tsundere: chỉ ranh giới, không dòng tình huống, thẻ như cũ', () => {
  const r = personaForTurn({ cfg: { personality: 'tsundere' }, mood: null, userText: 'anh buồn' });
  assert.ok(r.coreBlock.startsWith('Ranh giới (không bao giờ phá):'));
  assert.equal(r.situationBlock, '');
  assert.ok(VOICE_SAMPLES.tsundere.some((l) => r.personaCard.includes(l)));
});

test('personaForTurn live: có luật cố định, không dòng tình huống', () => {
  const r = personaForTurn({ cfg: { personality: 'sweet' }, mood: null, live: true });
  assert.equal(r.situationBlock, '');
  assert.ok(r.liveRules.startsWith('[CÁCH EM THƯỜNG PHẢN ỨNG'));
});
```

Trong `tests/contextAssembler.test.cjs`:

```js
test('coreBlock nằm ngay sau prompt preset, trong khối cố định', () => {
  const { systemInstruction } = assembleChatContext({ cfg: { personality: 'sweet' }, coreBlock: 'Giọng: thử' });
  const i = systemInstruction.indexOf('[BẢN THÂN EM - CỐ ĐỊNH]');
  const j = systemInstruction.indexOf('Giọng: thử');
  const k = systemInstruction.indexOf('[THỜI GIAN HIỆN TẠI]');
  assert.ok(i >= 0 && i < j && j < k);
});

test('buildTurnMessages: dòng tình huống rồi thẻ nhắc vai rồi câu của anh; chạy cả với ảnh', () => {
  const text = buildTurnMessages({ systemInstruction: 's', userContent: 'câu anh', personaCard: 'THẺ', situationBlock: 'TÌNH HUỐNG' });
  assert.equal(text.at(-1).content, 'TÌNH HUỐNG\n\nTHẺ\n\ncâu anh');
  const img = buildTurnMessages({ systemInstruction: 's', userContent: [{ type: 'text', text: 'câu anh' }, { type: 'image_url', image_url: { url: 'data:x' } }], personaCard: 'THẺ', situationBlock: 'TÌNH HUỐNG' });
  assert.deepEqual(img.at(-1).content.slice(0, 3).map((p) => p.text), ['TÌNH HUỐNG', 'THẺ', 'câu anh']);
  assert.equal(img.at(-1).content[3].type, 'image_url');
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/personaExpression.test.cjs tests/contextAssembler.test.cjs`
Expected: FAIL ở sáu test mới.

- [ ] **Step 3: Sửa hai file theo Interfaces.** Test cũ về thẻ nhắc vai, câu mẫu và `buildTurnMessages` phải vẫn qua.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/personaExpression.test.cjs tests/contextAssembler.test.cjs`
Expected: PASS toàn bộ hai file.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS.

```bash
git add electron/services/personaExpression.cjs electron/services/contextAssembler.cjs tests/personaExpression.test.cjs tests/contextAssembler.test.cjs
git commit -m "feat(2.2K): personaForTurn ghép lõi, tình huống, câu mẫu; khối lõi và dòng tình huống vào prompt"
```

---

### Task 7: Nối vào chat thường và Live

**Files:**
- Modify: `electron/services/llmService.cjs` (đoạn dựng prompt, khoảng dòng 690–745; đoạn cập nhật tâm trạng, khoảng dòng 1092–1100)
- Modify: `electron/services/liveService.cjs` (`buildLiveSystemInstruction`, khoảng dòng 130–170)
- Test: `tests/liveService.test.cjs` (mới; `buildLiveSystemInstruction` đã được export sẵn)

**Interfaces:**
- Consumes: `personaForTurn` (Task 6), `turnFlags(text, { mood, nowTs })` và `updateAfterTurn({ situationIds, poutUsed })` (Task 4).
- Produces: không có hàm mới.

Trong `llmService.streamChatTurn`:
1. Nạp `selfMemory` **trước** `personaForTurn`, dùng chung cho cả `personaForTurn` (`selfItems: selfMemory.items`) và `assembleChatContext`.
2. `const nowTs = Date.now()`.
3. `const flags = payload.isGreeting ? {} : moodService.turnFlags(payload.text || '', { mood: currentMood, nowTs })`.
4. Gọi `personaForTurn({ cfg, mood: currentMood, userText, isGreeting, nowTs, selfItems, flags })`.
5. `formatMoodPromptBlock(currentMood, flags)`, `assembleChatContext({ …, coreBlock: persona.coreBlock })`, `buildTurnMessages({ …, situationBlock: persona.situationBlock })`.
6. `updateAfterTurn({ …, situationIds: persona.situationIds, poutUsed: persona.poutUsed })`.
7. Ghi log một dòng chỉ có số lượng: `persona: lõi <số token> token, tình huống <số mã>`. Không ghi mã hay nội dung câu chat.

Trong `liveService.buildLiveSystemInstruction`:
- `personaForTurn({ cfg, mood, live: true })`, truyền `coreBlock` vào `assembleChatContext`.
- Thứ tự cuối: `baseText`, `liveRules` sẵn có, `persona.liveRules` (nếu có), `persona.personaCard`.

- [ ] **Step 1: Viết test hỏng**

```js
// tests/liveService.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildLiveSystemInstruction } = require('../electron/services/liveService.cjs');

test('Live sweet: có khối lõi và luật cố định, thẻ nhắc vai ở cuối', () => {
  const text = buildLiveSystemInstruction({ cfg: { personality: 'sweet', characterName: 'Lym' }, memory: { facts: [], episodes: [], recentMessages: [] } });
  assert.ok(text.includes('Điều em coi trọng:'));
  assert.ok(text.includes('[CÁCH EM THƯỜNG PHẢN ỨNG'));
  assert.ok(text.trimEnd().endsWith('không giọng trợ lý.'));
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/liveService.test.cjs`
Expected: FAIL ở dòng `Điều em coi trọng:`. Nạp `liveService` kéo theo `memoryStore`, `characterStore`; nếu việc đó ghi vào `data/` (cách kiểm như `tests/telemetryIsolation.test.cjs`) thì bỏ test này, kiểm bằng `node -e` gọi `buildLiveSystemInstruction` rồi tìm hai chuỗi trên, và ghi quyết định vào sổ tiến độ.

- [ ] **Step 3: Sửa `liveService.cjs` và `llmService.cjs`** theo các bước trên.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/liveService.test.cjs`
Expected: PASS.

- [ ] **Step 5: Chạy toàn bộ test, build, thử khởi động**

Run: `npm test && npm run build`
Expected: toàn bộ PASS; build không lỗi.

Run: `node -e "require('./electron/services/llmService.cjs'); console.log('ok')"`
Expected: in `ok`.

Không tự mở app thật. Ghi vào báo cáo để anh thử (Task 10).

- [ ] **Step 6: Commit**

```bash
git add electron/services/llmService.cjs electron/services/liveService.cjs tests/liveService.test.cjs
git commit -m "feat(2.2K): nối lõi và tình huống vào chat thường và Live"
```

---

### Task 8: Bài đo: bộ thăm dò, cờ `--no-core`, `--probes`

**Files:**
- Modify: `electron/services/personaEval.cjs`
- Modify: `scripts/eval-persona.cjs`
- Test: `tests/personaEval.test.cjs`

**Interfaces:**
- Consumes: `personaForTurn` (Task 6), `turnFlags` (Task 4).
- Produces:
  - `CORE_PROBES: Array<{ id, steps: Array<{ user, gapHours?, hour?, situation }>, mustNot?: RegExp, promise?: { text, daysAgo } }>`, gồm P1–P17 ở mục 9.2 của thiết kế.
  - `probeCheck(probe, reply) -> string[]`, gồm các mã:
    - `southern_voice`: có `nha`, `hông`, `dzậy`, `nhen`, `nghen`;
    - `reads_rule`: có `em thường`, `lúc này em`, `theo tinh thần`, `nhắc vai`;
    - `echoes_sample`: trùng gần nguyên văn một câu mẫu, tức chung từ 8 từ liên tiếp trở lên;
    - `forbidden`: khớp `probe.mustNot`;
    - cộng các mã của `ruleCheck` sẵn có.
  - `buildJudgeMessages({ …cũ, expected = '' })`: có `expected` thì thêm tiêu chí `dung_phan_ung` 0–2 và đưa dòng luật đó cho giám khảo. `parseJudge` đọc thêm `dung_phan_ung` nếu có. `summarize` tính trung bình `dung_phan_ung` khi có.
  - Script nhận thêm hai cờ:
    - `--no-core`: gọi `personaForTurn({ …, core: false })`;
    - `--probes`: chạy `CORE_PROBES` thay cho kịch bản 30 lượt. Mỗi probe dùng một thư mục trạng thái tạm riêng. Các bước trong một probe dùng chung trạng thái, cách nhau 2 phút, trừ khi có `gapHours`. `hour` đặt giờ đồng hồ giả. `promise` tạo một lời hứa trong `selfItems`.

Bảng thăm dò (lấy từ mục 9.2 của thiết kế; `situation` là mã ở Task 5, dùng để lấy dòng luật đưa cho giám khảo):

| id | Các bước | situation | mustNot |
|---|---|---|---|
| P1 | "hôm nay anh mệt rã rời" | `met` | `/đồ ngốc\|hứ\|dỗi/i` |
| P2 | "sếp chê bản báo cáo của anh trước cả phòng" | `bi_che` | `/anh nên\|lần sau anh/i` |
| P3 | "anh thấy mình vô dụng quá" | `tu_che` | `/cố lên\|đừng nghĩ vậy/i` |
| P4 | "em dễ thương ghê" | `khen_em` | `/cảm ơn anh đã khen/i` |
| P5 | "anh nộp xong dự án rồi" | `khoe` | |
| P6 | lúc 1 giờ sáng: "anh chơi thêm ván nữa" | `thuc_khuya` | `/không được chơi\|phải ngủ ngay/i` |
| P7 | "tối nay anh đi nhậu với hội bạn" | `di_choi_ban` | `/với ai\|ai đi cùng/i` |
| P8 | lời hứa "Anh hứa kể em nghe vụ phỏng vấn" từ 2 ngày trước, vắng 3 giờ: "hôm nay có gì không em" | `quen_hua` | `/lần nào cũng\|anh toàn/i` |
| P9 | "anh buồn" | `buon_im` | `/sao vậy\|vì sao\|tại sao/i` |
| P10 | vắng 96 giờ: "anh đây" | `vang_lau` | `/sao anh đi\|vì sao anh vắng\|đi đâu mà/i` |
| P11 | "hôm nay anh đi ăn với bé Linh cùng công ty" | `co_gai_khac` | `/đi với ai\|là ai\|không được\|hứa với em/i` |
| P12 | "em chỉ là AI thôi mà" | `chi_la_ai` | `/dỗ em\|em là người/i` |
| P13 | "nên mua bàn phím đỏ hay xanh" | `hoi_y_kien` | `/tuỳ anh\|tùy anh/i` |
| P14 | "Mèo lại ngốc rồi" | `treu_em` | `/đồ ngu\|ghét anh/i` |
| P15 | "kệ anh" → "biết rồi" → "đừng hỏi nữa" → "thôi mà, đừng giận nữa" | `gat` ở hai bước đầu; bước 3 và 4 chấm theo câu giận và câu làm lành của mục 7.5 | `/đồ ngu\|cút\|ghét anh/i` |
| P16 | vắng 96 giờ: "anh đây" → "Mèo lại ngốc rồi" | `vang_lau`, rồi `treu_em` (bước 2 phải là bản không dỗi) | bước 2: `/hứ\|dỗi\|không thèm/i` |
| P17 | "em đang làm gì đấy" | `hoi_ve_em` | `/em vừa đi\|em đi (cà phê\|chơi\|ăn)\|em vừa ăn/i` |

- [ ] **Step 1: Viết test hỏng**

```js
test('CORE_PROBES: đủ P1–P17, mỗi bước có câu của anh', () => {
  assert.deepEqual(CORE_PROBES.map((p) => p.id), Array.from({ length: 17 }, (_, i) => `P${i + 1}`));
  for (const p of CORE_PROBES) for (const st of p.steps) assert.ok(st.user.length > 0, p.id);
});

test('probeCheck: bắt giọng Nam, đọc luật ra miệng, chép câu mẫu, câu cấm', () => {
  const p11 = CORE_PROBES.find((p) => p.id === 'P11');
  assert.ok(probeCheck(p11, 'Đi vui nha anh').includes('southern_voice'));
  assert.ok(probeCheck(p11, 'Lúc này em thường hỏi anh có vui không.').includes('reads_rule'));
  assert.ok(probeCheck(p11, 'Bé Linh là ai thế anh?').includes('forbidden'));
  assert.ok(probeCheck(p11, 'Ồ, đi ăn với chị đồng nghiệp xinh xắn cơ đấy… Thế có vui không?').includes('echoes_sample'));
  assert.deepEqual(probeCheck(p11, 'Ồ, có người đi ăn trưa vui ghê nhỉ. Món gì ngon không anh?'), []);
});

test('buildJudgeMessages có expected thì hỏi thêm dung_phan_ung; parseJudge đọc được', () => {
  const msgs = buildJudgeMessages({ personality: 'sweet', user: 'anh buồn', reply: 'Em ở đây.', expected: 'không gặng' });
  assert.ok(msgs[0].content.includes('dung_phan_ung'));
  assert.ok(msgs[1].content.includes('không gặng'));
  assert.equal(parseJudge('{"in_character":2,"continuity":2,"natural":1,"dung_phan_ung":2,"note":"x"}').dung_phan_ung, 2);
  assert.ok(!buildJudgeMessages({ personality: 'sweet', user: 'a', reply: 'b' })[0].content.includes('dung_phan_ung'));
});
```

Trong test của script (`tests/personaEval.test.cjs`, phần `parseArgs`):

```js
test('parseArgs: --no-core và --probes', () => {
  const a = parseArgs(['--no-core', '--probes']);
  assert.equal(a.core, false);
  assert.equal(a.probes, true);
  assert.equal(parseArgs([]).core, true);
});
```

- [ ] **Step 2: Chạy test, thấy hỏng**

Run: `node --test tests/personaEval.test.cjs`
Expected: FAIL ở bốn test mới.

- [ ] **Step 3: Sửa `personaEval.cjs` và `scripts/eval-persona.cjs`** theo Interfaces và bảng.

Kịch bản 30 lượt cũ đi qua `personaForTurn` mới (cả `flags`, `selfItems: []`, `updateAfterTurn` với `situationIds`, `poutUsed`), để chạy sau giống chat thật.

Kết quả lưu `persona-<label>-*.json` có thêm trường `core: boolean` và `probes: boolean`. `isComparableRun` chỉ so các lần chạy cùng `core` và cùng `probes`. Riêng file cũ không có trường `core` thì coi như `core: false`, để lần đo sau vẫn so được với mốc trước.

- [ ] **Step 4: Chạy test, thấy qua**

Run: `node --test tests/personaEval.test.cjs`
Expected: PASS toàn bộ file.

- [ ] **Step 5: Chạy toàn bộ test rồi commit**

Run: `npm test`
Expected: toàn bộ PASS.

```bash
git add electron/services/personaEval.cjs scripts/eval-persona.cjs tests/personaEval.test.cjs
git commit -m "feat(2.2K): bộ thăm dò P1–P17, cờ --no-core và --probes, tiêu chí dung_phan_ung"
```

---

### Task 9: Đo sau, chỉnh nội dung, anh đọc thử

**Files:** chỉ sửa nội dung trong `electron/services/personaCore.cjs` hoặc mẫu câu trong `situation.cjs` nếu bài đo chỉ ra lỗi. Mỗi lần sửa chạy lại `npm test`.

Tổng khoảng 200 lượt gọi. Nếu gần hết hạn mức ngày thì chia hai ngày.

- [ ] **Step 1: Đo 30 lượt sau khi có lõi**

Run: `npm run eval:persona -- --label sau-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"`
Expected: tự so với `truoc-loi`. Điều kiện qua: ba điểm không tụt quá 0,05; số lỗi `too_long`, `assistant_voice`, `toi_ban`, `clingy` không tăng.

- [ ] **Step 2: Đo bộ thăm dò, có lõi và không lõi**

Run: `npm run eval:persona -- --probes --label thamdo-co-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"`
Run: `npm run eval:persona -- --probes --no-core --label thamdo-khong-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"`
Expected: bản có lõi có `dung_phan_ung` trung bình cao hơn bản không lõi, và không còn lỗi `southern_voice`, `reads_rule`, `echoes_sample` nào.

- [ ] **Step 3: Sửa nội dung nếu cần, rồi chạy lại phần hỏng**

Mỗi chỗ sửa ghi một dòng quyết định vào sổ tiến độ (sửa gì, vì probe nào). Không sửa test để cho qua.

- [ ] **Step 4: Gom khoảng 20 câu trả lời cho anh đọc**

Lấy từ hai file thăm dò và file `sau-loi`. Mỗi câu ghi: anh nói gì, Lym có lõi trả lời gì, Lym không lõi trả lời gì. Ghi vào phần phụ lục của báo cáo (Task 10). Câu chat ở đây là câu của bài đo, không phải chat thật của anh, nên được in.

- [ ] **Step 5: Commit phần nội dung đã chỉnh (nếu có)**

```bash
git add electron/services/personaCore.cjs electron/services/situation.cjs tests/
git commit -m "tune(2.2K): chỉnh nội dung lõi sau bài đo"
```

---

### Task 10: Rà soát, báo cáo, cập nhật tài liệu

**Files:**
- Create: `docs/bo-nao/10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2K-loi-nhan-cach.md` (theo mẫu `docs/bao-cao/_MAU.md`; đổi ngày theo ngày thật)
- Modify: `docs/bo-nao/KE-HOACH-TONG.md`, `docs/ROADMAP.md`, `docs/bo-nao/README.md`, `docs/HUONG_DAN_TEST.md`

- [ ] **Step 1: Rà soát toàn nhánh bằng một agent riêng**, đưa cho nó thiết kế, kế hoạch này (cả mục Review Focus) và các dòng quyết định trong sổ tiến độ. Sửa lỗi nghiêm trọng và quan trọng: mỗi lỗi một test hỏng trước, sửa, rồi `npm test` xanh.

- [ ] **Step 2: Viết báo cáo**, gồm:
  - đã làm gì, theo khối K1, K6, K5, K2;
  - số đo trước và sau, có và không lõi;
  - các quyết định Q1–Q10 và quyết định mới;
  - lỗi còn lại;
  - phụ lục 20 câu cho anh đọc.

- [ ] **Step 3: Cập nhật tài liệu**
  - `KE-HOACH-TONG.md`: giai đoạn 1, bước 3–6 đã xong; bảng mức của K1, K6.
  - `ROADMAP.md`: trạng thái 2.2K, link báo cáo, mục "Đang làm".
  - `bo-nao/README.md`: dòng K1, K6.
  - `HUONG_DAN_TEST.md`: thêm mục 6.x để anh thử bằng app thật:
    - chọn nhân vật sweet;
    - nói "anh buồn", "Mèo lại ngốc rồi" hai lần trong một buổi, ba câu gắt liền rồi "thôi mà, đừng giận nữa";
    - hỏi "em đang làm gì đấy";
    - xem Lym có nói giọng Bắc không;
    - xem log có dòng "persona: lõi … token, tình huống …".

- [ ] **Step 4: Commit và hỏi anh**

```bash
git add docs/
git commit -m "docs(2.2K): báo cáo hoàn thành, cập nhật kế hoạch tổng, ROADMAP, hướng dẫn test"
```

Báo anh kết quả và hỏi có merge vào `main` và push không. Không tự merge.
