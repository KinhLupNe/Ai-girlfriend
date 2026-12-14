# Kế hoạch 2.2N: Lym nói chuyện tự nhiên, có kho mẫu từ phim

> **Cho người làm:** dùng superpowers:executing-plans hoặc subagent-driven-development, làm từng task theo thứ tự. Mỗi task viết test trước, xem hỏng, rồi mới code.

**Mục tiêu:** Lym nhắn như người yêu thật, giọng Nam: bớt luật, thêm kho mẫu chia theo người nghe, code chọn độ dài từng lượt; anh chấm mù để biết có hơn thật không.

**Thiết kế:** [`../thiet-ke/2026-12-10-giong-tu-nhien-design.md`](../thiet-ke/2026-12-10-giong-tu-nhien-design.md). Kế hoạch này làm theo thiết kế đó; chỗ nào hai bên vênh thì thiết kế đúng.

**Dựa vào:**
- Nghiên cứu: [10 bài](../../../01-nghien-cuu/giong-tu-nhien/ghi-chu/10-bai-nghien-cuu.md) (thử Turing, RoleLLM, ChatHaruhi, XiaoIce, CharacterGLM, DITTO, chiều lòng); [dữ liệu phim](../../../01-nghien-cuu/giong-tu-nhien/ghi-chu/du-lieu-phim.md); báo cáo Cá tính riêng; bộ quy tắc ứng xử giai đoạn 3.
- Code dùng lại:
  - `personaCore.cjs`: ranh giới, `pickSnippet`, `buildCoreBlock` (trần token);
  - `personaExpression.personaForTurn`: chỗ ghép khối mỗi lượt;
  - `contextAssembler.buildTurnMessages` (khối đặt trước câu của anh) và `tokenizeVietnamese`, `normalizeVi`;
  - `relationFrames.cjs`: xưng hô theo khung quan hệ, để điền `{self}`/`{other}`;
  - `audienceContext.buildFrameCard`: chỗ thay câu mẫu khi có khách;
  - `userAppraisal`: trạng thái và tình huống của câu anh;
  - `personaEval.cjs` và `scripts/eval-persona.cjs`: đo;
  - TextFilm: đầu ra `phim-dataset/output/*.json`.

**Nhánh:** `feat/giong-tu-nhien`, tách từ `main`.

## Ràng buộc chung

- Không thêm thư viện. BM25 viết tay, vài chục dòng.
- Công tắc `naturalVoice` mặc định **tắt** cho tới khi anh chấm xong. Tắt thì prompt y như cũ: `tests/soloRegression.test.cjs` phải qua không sửa snapshot.
- Khối mẫu không vào lịch sử chat, không vào đường ghi trí nhớ (`memoryConsolidator`, trích ký ức, `turnTraces` chỉ ghi id mẫu).
- Lượt với anh chỉ bốc mẫu `nguoi_nghe = anh`.
- Chạy model thật (đo A/B, thử giọng) phải hỏi anh trước, nói rõ số lượt. Gặp 429 thì dừng.
- File CRLF. Câu chữ hiện cho anh và trong prompt: tiếng Việt.

## Những gì test chưa phủ, người rà phải xem kỹ

1. Câu anh gõ không dấu, teencode ("e oi a met qua") vẫn bốc được mẫu đúng tình huống.
2. Kho thiếu mẩu cho người nghe hay tình huống đó: bốc 0–1 mẩu, không bốc mẩu nhóm khác.
3. Câu anh trùng gần y một mẩu trong kho: mẩu đó bị hạ hạng, không để Lym trả lại nguyên câu.
4. Đang có khách mà anh nói với Lym: vẫn dùng kho "anh", nhưng chỉ mẩu không thân mật.
5. Anh đang buồn hay khủng hoảng: không bốc mẩu trêu, không gieo độ dài "cụt".

---

## Task 0: Kho hỏi đáp về Lym, kiểu Gunrock (làm đầu tiên)

**Vấn đề** (anh nêu 10/12/2026): hỏi về chính Lym thì rất mù mờ, mỗi lần trả lời một kiểu.

**Đổi hướng ngày 14/12/2026** (anh chọn): bản nháp "13 mặt, mỗi mặt một câu luôn nằm trong prompt" ([nháp cũ](../thiet-ke/2026-12-14-than-the-nhap.md)) làm prompt dài, có văn viết và câu tự khen đức tính, dễ thảo mai. Đổi sang **kho hỏi đáp nằm ngoài prompt**: anh hỏi đúng chuyện gì thì mới lấy câu trả lời đó ra.

**Căn cứ:**
- **Gunrock** (thắng Alexa Prize 2018): kho lý lịch hơn 1.000 câu trả lời về chính nó, khoảng 250 câu có kèm lý do. Người dùng càng hỏi về bot nhiều thì điểm cuộc trò chuyện càng cao (tương quan). Nguồn: `ca-tinh-rieng/research_notes/.../conversation_craft.md`.
- **Đề xuất "Kho của Lym" nằm ngoài prompt** trong cùng ghi chú (mục Gaps 2, 3): mỗi lượt chỉ chèn 1 mục khớp, ý kiến đã nói thì lưu lại để lần sau nói đúng ý đó (chống chiều lòng).
- **Jones & Bergen:** prompt thắng là prompt có tính cách cụ thể nhưng ngắn.
- **CharacterGLM:** chữ do AI viết thành văn viết, nên mọi câu trả lời phải qua anh duyệt.
- **Chirpy:** câu nêu ý kiến ("em thấy…") hiệu quả hơn câu kể trải nghiệm.

**Đã có sẵn để dùng lại:**
- `personaCore.cjs`: 20 mẩu (`snippets`) và `pickSnippet`, chọn theo từ khoá và chống lặp.
- `selfMemoryStore.cjs`: loại `opinion` lưu ý kiến Lym đã nói.
- Cơ chế `askedAboutHer` (nhận ra anh đang hỏi về em).

**Hai phần:**

1. **Khối "Lym là ai" luôn có trong prompt, ngắn (4–5 dòng):** em là AI ở máy anh; vài gu cụ thể; vài thứ ghét; 2–3 quan điểm có gai. Không câu tự khen đức tính, không "dịu dàng, luôn quan tâm".
2. **Kho hỏi đáp `lym-qa`** (file dữ liệu, không nằm trong prompt). Mỗi mục gồm:
   - `id`;
   - `mat`: 1 trong 13 mặt (nguồn gốc, nhìn mình, tính cách, giá trị, quan điểm, thích ghét, điều ngại, ước mơ, tật, tò mò, về anh và hai đứa, biết và không biết, người nhà);
   - `cau_hoi`: vài cách anh có thể hỏi;
   - `tra_loi`: **1 ý**, ngắn, khẩu ngữ, giọng Nam;
   - `ly_do`: nếu là ý kiến hay thích ghét;
   - `tu_khoa`;
   - `than_toi_thieu`: mặt sâu (nhìn mình, ước mơ, về hai đứa) chỉ mở khi mức thân đủ;
   - `nguon`: `anh_viet` hoặc `nhap_duyet`; về sau thêm `tu_chat`;
   - `duyet`: `chua` / `dat` / `bo`. **Chỉ mục `dat` được dùng.**

**Cách dùng mỗi lượt:**
- Code chấm câu của anh theo `cau_hoi` và `tu_khoa`, không gọi thêm model. Khớp thì chèn **1 mục** dạng "điều em biết về mình: …" kèm luật "nói lại bằng lời của em, một ý, đừng kể hết".
- Không khớp thì không chèn gì; mẩu chuyện vu vơ vẫn đi theo `pickSnippet` như cũ.
- Chống lặp: mục vừa dùng không dùng lại trong N lượt.
- Lym nêu một ý kiến mới trong lúc chat thì lưu vào `selfMemoryStore` (`opinion`) như hiện nay. Lần sau khớp chủ đề, ý kiến đã lưu được ưu tiên hơn câu viết sẵn.

**Làm theo bậc, giống kho mẫu:**
- **Bậc 1, khoảng 150 mục:** mỗi mặt 8–15 mục.
  - Lấy lại 20 mẩu đang có.
  - Em viết nháp phần còn lại theo hướng cụ thể, có gai, không tự khen.
  - Anh duyệt bằng file CSV (cột `sua`, `duyet`) như kho mẫu.
- **Câu hỏi thật:** anh tự thêm những câu anh hay hỏi Lym. Em không tự đọc lịch sử chat của anh để lấy câu hỏi (quy tắc dữ liệu riêng).
- **Bậc 2:** đủ hiệu quả (chấm mù ở Task 8) thì mở rộng dần lên vài trăm mục, thêm nguồn `tu_chat`.

**Test viết trước:**
- Bộ đọc kho: bỏ mục `chua`/`bo`, báo lỗi mục thiếu trường.
- Câu "em sợ gì nhất" thì chọn mục ở mặt "điều ngại". Câu thường như "hôm nay anh mệt" thì không chèn mục nào.
- Mặt sâu không chèn khi mức thân thấp.
- Không chèn lại mục vừa dùng trong N lượt.
- Ý kiến đã lưu được ưu tiên hơn câu viết sẵn cùng chủ đề.
- Khối "Lym là ai" nằm trong giới hạn token, không chứa từ trong danh sách cấm ("dịu dàng", "luôn quan tâm"…).
- Không mục nào chứa ngày giờ hay tên riêng cụ thể.
- Ranh giới vẫn đủ 6 dòng.

**Commit:** `feat(2.2N): kho hỏi đáp về Lym`. Toàn bộ nằm sau công tắc `naturalVoice` như phần còn lại của 2.2N.

## Task 1: Định dạng kho mẫu và bộ đọc kho

**File:**
- Tạo: `electron/services/exemplarBank.cjs`, thư mục `electron/kho-mau/` (mỗi nhóm người nghe một file `.jsonl`, ví dụ `anh.jsonl`, `bo_me.jsonl`).
- Test: `tests/exemplarBank.test.cjs`.

**Giao diện:**
- `LISTENER_GROUPS`: 10 nhóm (anh, bo_me, ong_ba, ho_hang, anh_trai, chi_gai, em, ban_nam, ban_nu, nguoi_la).
- `SITUATIONS`, `REPLY_KINDS`, `LENGTHS = ['cut','ngan','vua','dai']`: danh sách cố định, chốt ở task này (khoảng 16–20 tình huống, lấy từ `situation.cjs` cộng các tình huống người nhà trong bộ quy tắc ứng xử).
- `validateEntry(entry) → { ok, errors[] }`. Kiểm:
  - đủ nhãn, giá trị nằm trong danh sách;
  - `hoi_thoai` có 1–4 lượt và lượt cuối là của Lym;
  - chỉ dùng chỗ trống `{self}`, `{other}`, `{owner}`;
  - mẩu nhóm khác "anh" không có chữ "anh" trần để gọi người nghe;
  - `do_dai` khớp số âm tiết thật của lời Lym (cut ≤ 6).
- `loadBank(dir) → { entries, byGroup, errors }`. Chỉ giữ mẩu `duyet = dat`; dòng hỏng bỏ qua và ghi lỗi, không làm sập app.
- `bankStats(entries) → { perGroup, ratios: { cut, disagree, endsWithQuestion, joke } }`. Dùng cho task 7 và để kiểm tỉ lệ.

**Test viết trước:**
- `validateEntry` nhận mẩu mẫu hợp lệ; báo lỗi khi thiếu nhãn, lượt cuối không phải Lym, chỗ trống lạ `{ban}`, `cut` mà dài 12 tiếng.
- `loadBank` trên thư mục tạm có một dòng JSON hỏng và một mẩu `chua`: chỉ còn mẩu `dat`, `errors` có dòng hỏng.
- `bankStats` tính đúng tỉ lệ trên 10 mẩu dựng sẵn.

**Commit:** `feat(2.2N): định dạng và bộ đọc kho mẫu`

## Task 2: Bốc mẫu mỗi lượt

**File:** Tạo `electron/services/exemplarPicker.cjs`. Test `tests/exemplarPicker.test.cjs`.

**Giao diện:**
- `pickExemplars({ bank, group, situationIds, userState, userText, lengthTarget, recentIds, n = 3, intimateOk = true }) → [{ id, lines }]`.

**Cách làm:**
1. Lọc cứng theo `group`.
2. `userState` là buồn, mệt hay khủng hoảng thì loại `kieu_dap` trêu, xạo, cãi.
3. `intimateOk = false` (anh nói khi có khách) thì loại mẩu nhãn thân mật.
4. Điểm = trùng tình huống (cao nhất), cộng BM25 trên âm tiết và cặp âm tiết của câu anh. So khớp có dấu, và thêm một lượt so không dấu để câu không dấu vẫn khớp.
5. Hạ hạng mẩu có hơn 60% âm tiết trùng câu anh.
6. Bỏ mẩu trong `recentIds`.
7. Chọn tham lam cho khác `kieu_dap`, có ít nhất một mẩu khớp `lengthTarget`.
8. Điểm khớp thấp dưới ngưỡng thì trả 0–1 mẩu.

- `fillAddress(lines, { self, other, owner }) → string[]`: điền chỗ trống.
- `formatExemplarBlock(picked, { listenerLabel }) → string`: khối có nhãn, ví dụ:
  ```
  [CÁCH EM NÓI CHUYỆN VỚI <người nghe> — để bắt giọng, không chép câu, không kể lại chuyện trong đây]:
  — Anh: …
    Em: …
  ```

**Test viết trước:**
- Kho có mẩu "anh" và "bo_me" cùng tình huống: nhóm "anh" không bao giờ ra mẩu "bo_me".
- Anh buồn: không ra mẩu trêu.
- "e oi a met qua" ra mẩu tình huống mệt.
- Mẩu trùng gần y câu anh bị xếp sau.
- `recentIds` bị bỏ.
- Kho không có mẩu hợp: trả mảng rỗng hoặc 1 mẩu.
- `fillAddress` ra "cháu…bác" cho khung bậc trên.

**Commit:** `feat(2.2N): bốc mẫu theo người nghe, tình huống, trùng chữ`

## Task 3: Code chọn độ dài và việc hỏi lại

**File:** Tạo `electron/services/turnShape.cjs`. Test `tests/turnShape.test.cjs`.

**Giao diện:**
- `planTurnShape({ userText, userState, situationIds, crisis, rng = Math.random }) → { length, maxSyllables, mayAsk, line }`.
- Trọng số khởi đầu: cut 0.35, ngan 0.40, vua 0.20, dai 0.05.
- Luật đè:
  - anh gõ trên 25 âm tiết hoặc hỏi thật (có "sao", "thế nào", "tại sao", "giúp") thì ít nhất `vua`;
  - buồn hay mệt thì ít nhất `ngan`, không `cut`;
  - khủng hoảng thì trả `null` (gói an toàn lo).
- `mayAsk`: 30% có.
- `line`: một dòng nhắc cuối có con số, ví dụ "Lượt này: một câu, dưới khoảng 15 chữ; không cần hỏi lại. Mẫu ở trên chỉ để bắt giọng."

**Test viết trước:**
- Với `rng` cố định thì ra đúng độ dài.
- Câu dài nâng lên `vua`.
- Buồn không bao giờ ra `cut`.
- Khủng hoảng ra `null`.
- 1.000 lần gieo với `rng` thật: tỉ lệ nằm quanh trọng số ± 5%.

**Commit:** `feat(2.2N): code chọn độ dài từng lượt`

## Task 4: Lõi mới, giọng Nam, sau công tắc

**File:**
- Sửa: `electron/services/personaCore.cjs` (thêm bộ lõi `SWEET_TU_NHIEN` cạnh `SWEET`), `electron/services/configStore.cjs` (cài đặt `naturalVoice: false`).
- Test: `tests/personaCoreNatural.test.cjs`; sửa các test đang khẳng định giọng Bắc chỉ khi công tắc bật.

**Nội dung lõi mới:**
- **Giọng:** giọng Nam ("nha, hông, á, nè, dạ"), nhắn tin thường, ít dấu câu chuẩn chỉnh. **Chỉ chữ, không emoji** (anh chốt 10/12).
- **Về em:** ngắn, cụ thể, không "dịu dàng, ngọt ngào".
- **Quan điểm riêng:** 8–12 câu, em viết nháp, **anh sửa trước khi chốt**.
- **Cách em nhắn:** 5–6 dòng hành vi có con số (thiết kế 4.1). Không đồng ý thì **cãi vài lượt có lý do**, anh vẫn làm thì thôi; không cãi to, không giận dai. Đùa xạo thì **tự lộ trong cùng lượt hoặc lượt sau**, không xạo chuyện nghiêm túc.
- **Ranh giới:** giữ nguyên.
- **4 ví dụ cố định khác kiểu** (cụt, giữ ý, trêu xạo, an ủi không hỏi dồn). Lấy câu phim làm neo, anh duyệt. Chỉ có ví dụ tốt, **không có ví dụ "đừng nói"** (anh chốt 10/12): không bài nghiên cứu nào thử ví dụ xấu, và dự án đã thấy chữ nằm trong prompt kéo model nói theo (`personaCore.cjs:96`). Thảo mai hay không thì task 6 đếm.

**Giao diện:**
- `buildCoreBlock({ …, natural })`: `natural = true` dùng lõi mới, dưới giới hạn token chỉnh được (mặc định 480, thử tới hơn 1.000, xem mục "Anh đã chốt" câu 9).
- `naturalRulesBlock()`: chỉ giữ dòng buồn, mệt, gắt, khủng hoảng.
- `TURN_RHYTHM` không dùng khi bật.
- `guestCoreText(…, { natural })`: giọng Nam cho khách.

**Test viết trước:**
- Bật công tắc thì lõi không còn "giọng Bắc", "không dùng nha", "dịu dàng"; có đủ ranh giới; dưới trần token.
- Không còn `TURN_RHYTHM` và khối 16 luật trong khối tình huống.
- Tắt công tắc thì kết quả giữ y như trước.

**Commit:** `feat(2.2N): lõi nhắn tin giọng Nam có quan điểm riêng, sau công tắc naturalVoice`

## Task 5: Nối vào lượt chat, khách và Live

**File:**
- Sửa: `electron/services/personaExpression.cjs`, `electron/services/llmService.cjs`, `electron/services/audienceContext.cjs`, `electron/services/liveService.cjs`.
- Test: `tests/naturalTurn.test.cjs`.

**Cách làm:**
- **Chat, bật công tắc:** `personaForTurn` gọi `pickExemplars` (nhóm "anh"), `planTurnShape`, rồi trả thêm `exemplarBlock`, `turnShapeLine`, `exemplarIds`.
  - Thứ tự prompt: lõi → ngữ cảnh động → khối mẫu → lịch sử → câu của anh, dòng nhắc cuối đứng ngay trước. Đặt qua `buildTurnMessages`, không vào `historyMessages`.
  - `mood.recentExemplars` giữ 15 id gần nhất, giống `recentSnippets`.
- **Khách** (`audienceContext`): thay 2 câu mẫu của `buildFrameCard` bằng mẫu của đúng nhóm.
  - Nhóm lấy từ quan hệ trong bảng người: mẹ hoặc ba là `bo_me`, ông hoặc bà là `ong_ba`, chú, bác, cô, dì là `ho_hang`…
  - Anh nói khi có khách thì nhóm "anh" với `intimateOk = false`.
- **Live:** lõi mới và 4 ví dụ cố định, không bốc theo lượt.
- **Mẩu chuyện của em:** vẫn bốc như cũ, nhưng bỏ cờ `always`, không ép mỗi lượt.

**Test viết trước:**
- Bật công tắc thì messages có khối mẫu, không có `TURN_RHYTHM`, khối mẫu không nằm trong `historyMessages`.
- Bộ trích ký ức không nhận chữ của khối mẫu.
- Mẹ đang nghe thì mẫu là nhóm `bo_me`, xưng "cháu…bác".
- Tắt công tắc thì `soloRegression` vẫn qua.

**Commit:** `feat(2.2N): nối kho mẫu và độ dài vào chat, khách, Live`

## Task 5b: Bị ngắt lời thì bỏ các tin chưa nói

Anh nêu 10/12/2026. Một lượt Lym chia nhiều tin (nhịp tin `src/chat/tinPacing.js`, hàng đọc `src/voice/audioQueue.js`). Mới đọc xong tin 1 mà anh nói chen thì hiện giờ app vẫn hiện nốt tin 2, 3 rồi mới tới câu của anh.

- Khi anh ngắt lời: dừng hiện và dừng đọc các tin chưa tới lượt; tin chưa nói **không hiện** ở khung chat, cửa sổ chat, HUD.
- Lịch sử chat và trí nhớ chỉ lưu phần Lym đã thật sự nói ra (đã hiện hoặc đã đọc), kèm đánh dấu "(bị anh ngắt lời)" để lượt sau Lym biết mình bị cắt ngang.
- Câu tiếp theo trong khung chat là câu của anh.
- **Test viết trước:** lượt 3 tin, ngắt sau tin 1 thì chỉ tin 1 được lưu và hiện; không ngắt thì lưu đủ 3 tin như cũ; Live không đổi.

**Commit:** `fix(2.2N): bị ngắt lời thì bỏ các tin chưa nói`

## Task 6: Số đo tự động

**File:**
- Tạo: `electron/services/voiceMetrics.cjs`.
- Sửa: `llmService.cjs` (ghi một dòng `metrics.jsonl` mỗi lượt: chỉ số đếm, không chữ).
- Test: `tests/voiceMetrics.test.cjs`.

**Giao diện:**
- `measureReply(reply, { exemplarLines, previousReplies }) → { syllables, sentences, endsWithQuestion, hasRhythmTemplate, sweetWords, copiedNgram, repeatBigrams }`.
- `copiedNgram`: đoạn trùng dài nhất với mẫu vừa chèn, tính bằng âm tiết; ≥ 6 là chép.
- Mẩu bị chép thì ghi id để lần sau hạ hạng.

**Test viết trước:**
- Câu "Ôi anh giỏi quá! Hôm nay anh thấy thế nào?" ra `endsWithQuestion`, `sweetWords ≥ 1`.
- Câu chép 7 âm tiết của mẫu ra `copiedNgram = 7`.

**Commit:** `feat(2.2N): đếm độ dài, câu hỏi, từ ngọt, chép mẫu`

## Task 7: Chuyển phim sang nháp kho, và vòng duyệt của anh

**File:**
- Tạo: `scripts/phim-sang-kho.cjs`, `scripts/kho-mau-duyet.cjs`.
- Test: `tests/phimSangKho.test.cjs`.

**`phim-sang-kho`:**
- Đọc `phim-dataset/output/*.json`.
- Lọc: `duyet = dat`, `do_tin_nguoi_noi = chac`, bỏ câu `noi_chong`.
- Ghép mỗi câu với câu trước nó thành mẩu 1–3 lượt. Đổi người nói thành "Lym" và "người kia". Đổi xưng hô thật thành chỗ trống. Đoán `nguoi_nghe` từ `quan_he`: con với ba là `bo_me` (đảo vai), bạn là `ban_nam`/`ban_nu`, trêu nhau là `anh`.
- Câu có `chu_thich` thì đánh dấu "cần đổi hay bỏ".
- Gỡ tên riêng trong phim.
- Mọi mẩu ra `nguon: phim, duyet: chua`.

**`kho-mau-duyet`:**
- Xuất mỗi lô 50 mẩu ra CSV có BOM, mở bằng Excel: mỗi nhãn một cột, cột "sửa" và cột "đạt/bỏ".
- Đọc ngược file anh sửa, chạy `validateEntry`, ghi vào `electron/kho-mau/<nhóm>.jsonl`.

**Test viết trước:**
- Trên 5 câu phim dựng sẵn: ra mẩu đúng định dạng, có chỗ trống, có cờ `chu_thich`, không còn tên riêng.
- Đọc CSV có cột "đạt" thì ghi `duyet: dat`.

**Commit:** `feat(2.2N): chuyển phim sang nháp kho mẫu và vòng duyệt CSV`

**Sau task này là phần anh duyệt dữ liệu**, theo bậc (mục "Cần anh quyết", câu 1):
- **Bậc 1** khoảng 300 mẩu: anh 120, mỗi nhóm khác 15–25.
- Nguồn bậc 1: câu phim, đoạn chat Grok, và mẩu em viết theo neo câu phim, giọng Nam.
- Em làm từng lô 50 mẩu, anh sửa trong Excel. Code tự kiểm tỉ lệ và xưng hô mỗi lô.

## Task 8: Bài chấm mù 10 câu

**File:**
- Tạo: `scripts/eval-giong.cjs` (chạy `npm run eval:giong`), thêm bộ 10 câu vào `personaEval.cjs`.
- Test: `tests/evalGiong.test.cjs`, chỉ phần không gọi model.

**Cách làm:**
1. Mỗi câu chạy ba bản, mỗi bản một lần: bản cũ (tắt công tắc), bản mới (bật), và bản mới trên **một model chat lớn hơn** (anh chốt 10/12). Khoảng 30 lượt gọi, hỏi anh trước khi chạy. Anh chấm mù cả ba.
2. Xáo thứ tự A/B và ghi `data/evals/giong-<ngày>.html`. Mỗi câu có hai ô trả lời không tên, nút chọn, ô lý do (danh sách rút từ bài thử Turing).
3. Anh chấm xong, trang lưu kết quả ra file. Script đọc lại và tính: số câu thắng, số thắng trong các cặp dài gần bằng nhau, số đo tự động của task 6.
4. Chạy thêm `npm run eval:persona -- --turns 3 --no-judge` với công tắc bật để kiểm không tụt giữ vai.

**Test viết trước:**
- Xáo A/B có ghi khoá đáp án.
- Bảng tính kết quả đúng trên phiếu chấm dựng sẵn.
- Cặp chênh độ dài trên 40% được tách riêng.

**Commit:** `feat(2.2N): bài chấm mù 10 câu`

## Task 9: Giọng đọc giọng Nam

**File:** Sửa `electron/services/configStore.cjs` (mặc định `vieneuVoice`), `settings.html` (ghi chú ô giọng). Test `tests/vieneuTts.test.cjs`.

**Cách làm:**
- Đổi mặc định sang giọng nữ Nam **anh chọn**. Em đọc thử một câu bằng 4 giọng Nam của VieNeu trên máy (không tốn lượt model), gửi anh nghe.
- Cấu hình đang có giọng anh tự chọn thì giữ.
- Giọng MiniMax do anh tự quyết.

**Commit:** `feat(2.2N): giọng đọc mặc định giọng Nam`

## Task 10: Rà toàn nhánh, báo cáo, tài liệu

- Một agent riêng rà cả nhánh, đọc kỹ 5 điểm ở mục "Những gì test chưa phủ". Sửa lỗi nghiêm trọng và quan trọng, kèm test.
- **Báo cáo:** `docs/bo-nao/10-tang-ben/loi-nhan-cach/bao-cao/2026-12-xx-2.2N-giong-tu-nhien.md`, kèm kết quả chấm mù.
- **Cập nhật:**
  - `docs/ROADMAP.md`;
  - `docs/bo-nao/KE-HOACH-TONG.md`;
  - `docs/HUONG_DAN_TEST.md`, thêm mục mới: câu gõ cụ thể, ví dụ câu đạt, sai khi.
- Anh chấm đạt thì mới bật công tắc mặc định, ở một commit riêng.

---

## Anh đã chốt (10/12/2026)

1. **Làm theo bậc: 300 mẩu trước**, chấm mù; hiệu quả thì làm tiếp tới 1.000.
2. **Nguồn thêm:** anh sẽ đưa thêm phim hoặc podcast khác. Task 7 viết cho dữ liệu phim TextFilm; nguồn podcast thêm bộ chuyển riêng khi có.
3. **Cãi vài lượt** có lý do; anh vẫn làm thì thôi; không cãi to.
4. **Đùa xạo** luôn tự lộ trong cùng lượt hoặc lượt sau; không xạo chuyện nghiêm túc.
5. **Chỉ chữ, không emoji.**
6. **Có thử model chat lớn hơn** trong bài chấm mù (thêm khoảng 10 lượt gọi).
7. **Bỏ 2 cặp "đừng nói / nói"**, chỉ giữ ví dụ tốt.
8. Quan điểm của Lym: em viết nháp 8–12 câu ở task 4, anh sửa trước khi chốt.
9. **Giới hạn token của lõi được phép tăng** (anh chốt 10/12): hiện `CORE_TOKEN_CAP = 480` (`personaCore.cjs:12`). Cho phép dao động từ 480 tới hơn 1.000 token, có thể trên 1.000, tuỳ kết quả test. Đổi giới hạn thành một hằng số dễ chỉnh. Trong bài chấm mù (task 8) chạy thử vài mức (ví dụ 480, khoảng 700, khoảng 1.000), xem mức nào Lym tự nhiên và nhất quán hơn, chậm thêm bao nhiêu, rồi anh chọn. Căn cứ: thẻ nhân vật cộng đồng thường 500–1.000 token; ChatHaruhi dùng khoảng 1.500 token mẫu thoại; 2.2N đồng thời bỏ bớt khối luật nên tổng prompt không phình nhiều.

## Câu hỏi lúc đầu (đã trả lời ở trên)

1. **Kho 1.000 mẩu làm theo bậc?** Phim mới cho khoảng 50–70 câu dùng được, nên phần lớn phải viết rồi anh duyệt, khoảng 20 lô 50 mẩu. Em đề xuất: bậc 1 khoảng 300 mẩu, chấm mù; hiệu quả thì làm tiếp tới 1.000 và chép thêm phim. Hay anh muốn đủ 1.000 trước khi đo?
2. **Thêm phim:** chạy nốt *Tình yêu ngây thơ* từ phút 20 tới hết (kernel đã có sẵn), và chọn thêm phim có cảnh gia đình, ông bà, cặp đôi nói chuyện đời thường, giọng Nam. Anh chọn phim nào?
3. **Cãi tới mức nào?** Em đề xuất: cãi một hai lượt có lý do; anh vẫn làm thì thôi không nhắc; không cãi to, không giận dai (giữ ranh giới hiện có).
4. **Đùa xạo:** em đề xuất luôn tự lộ trong cùng lượt hoặc lượt sau; không xạo chuyện nghiêm túc.
5. **Emoji:** cho phép tối đa 1 emoji mỗi lượt (giọng đọc tự bỏ), hay chỉ chữ?
6. **Thử model chat lớn hơn** trong cùng bài chấm mù? Mỗi câu chạy thêm một bản là thêm khoảng 10 lượt gọi.
7. **Quan điểm của Lym:** em viết nháp 8–12 câu ở task 4, anh sửa. Anh có muốn tự đưa trước vài quan điểm không?
