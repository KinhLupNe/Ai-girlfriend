# Giai đoạn 2 bộ não: Lym chủ động và biết nhìn lại (kế hoạch)

> Làm theo superpowers:executing-plans (anh đã chọn làm thẳng trong phiên ở các giai đoạn trước). Mỗi bước có ô `- [ ]`.

**Mục tiêu:** Lym tự bắt chuyện lúc anh rảnh, ưu tiên nhắc chuyện cũ; Lym tự ngẫm ra nhận định về hai đứa, anh duyệt rồi mới dùng; trí nhớ không còn bỏ sót chuyện.

**Cách làm:** code kiểm điều kiện (giờ, máy rảnh, toàn màn hình, trần mỗi ngày) và gom chuyện ứng viên; model chat chọn chuyện và viết câu (hoặc im). Tự ngẫm chạy nền bằng chuỗi model trí nhớ, kết quả nằm chờ anh duyệt trong Cài đặt.

**Công nghệ:** Electron 45, CommonJS ở `electron/services`, ESM ở `src/`, `node --test`.

**Thiết kế:** [2026-12-08-chu-dong-nhin-lai-design.md](../thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md)

**Nhánh:** `feat/chu-dong-nhin-lai`, cắt từ `main`.

## Ràng buộc chung

- Không thêm thư viện.
- Test không gọi mạng, không ghi `data/` (dùng `makeTempDir` trong `tests/helpers.cjs`).
- File Windows giữ nguyên kiểu xuống dòng; sửa regex bằng công cụ Edit.
- Log chỉ ghi loại và số lượng.
- Thử bằng model thật: tối đa 3 lượt gọi cho cả giai đoạn; gặp 429 thì dừng.

## Điểm cần soi khi rà soát

1. Vòng chủ động chạy lúc anh đang gõ trong khung chat (máy không rảnh, nhưng Lym không biết anh đang gõ dở).
2. Hai cửa sổ cùng chạy vòng chủ động (cửa sổ chính và khung chat) thì nhắn đôi.
3. Model trí nhớ trả `nothing_new` cho mọi lô (lười), làm sửa lỗi trí nhớ thành vô nghĩa.
4. Nhận định trích id sự kiện đã bị xóa hay bị đẩy ra khỏi nhật ký (giới hạn 120).
5. Đổi ngày (qua 0 giờ) hay đổi múi giờ làm sai trần mỗi ngày và giờ yên lặng.

---

### Task 1: Sửa lỗi trí nhớ bỏ sót

**File:**
- Sửa: `electron/services/factExtractor.cjs` (`parseExtractionJson` dòng 48–75, lời dặn dòng 109, chỗ dời con trỏ dòng 312), `electron/services/memoryLlm.cjs` (`trimMessagesToBudget` dòng 97–126, trả thêm ts tin cuối được giữ).
- Test: `tests/factExtractor.test.cjs`, `tests/memoryLlm.test.cjs`.

**Giao diện:** `trimMessagesToBudget` trả thêm số tin bị cắt (hoặc ts tin cuối còn giữ); `runExtraction` trả `{ ok, applied, nothingNew, reason }`.

- [ ] Viết test hỏng:
  - `{"user_ops":[],"self_ops":[]}` không có `nothing_new` → lượt hỏng, con trỏ đứng yên.
  - `{"nothing_new":true}` → xong, con trỏ dời.
  - Có thao tác nhưng tất cả bị loại (id lạ, kind sai) → lượt hỏng.
  - Hỏng 3 lần liền cùng một lô → bỏ qua lô, con trỏ dời, log `skipped_batch`.
  - Bị cắt bớt tin cho vừa ngân sách → con trỏ chỉ dời tới tin cuối thực sự gửi đi.
- [ ] Chạy, xem hỏng. Sửa code, chạy lại tới khi qua; chạy `npm test`.
- [ ] Commit `fix(trí nhớ): không coi lượt trích rỗng hay sai mẫu là đã đọc`.

### Task 2: Luật chủ động (thuần, không I/O)

**File:**
- Tạo: `electron/services/proactiveService.cjs`.
- Test: `tests/proactiveService.test.cjs`.

**Giao diện:**
- `FREQUENCIES = { it: {minMin:90,maxMin:180,perDay:2}, vua: {45,90,4}, nhieu: {20,45,6} }`.
- `nextDelayMs(freq, rand)`: khoảng chờ ngẫu nhiên.
- `shouldSkip(rand)`: true với 25%.
- `canSpeak({ nowTs, cfg, state, idleSec, fullscreen, lymBusy, liveOn, watchOn, userSpokeSinceStart })` → `{ ok, reason }`.
  - `state` = `{ day, countToday, lastProactiveAt, awaitingReply, usedTopics[] }`.
  - Lý do từ chối có tên (`quiet_hours`, `cap`, `awaiting_reply`, `busy`, `away`, `fullscreen`…) để ghi log.
- `pickTopics({ selfItems, episodes, facts, usedTopics, nowTs })` → tối đa 3 `{ key, kind, text }`.
- `buildProactiveBlock(topics)` → khối prompt "[EM CHỦ ĐỘNG BẮT CHUYỆN]".

- [ ] Viết test hỏng:
  - Không đặt giờ yên lặng (mặc định) → không chặn theo giờ; đặt 23:00–07:00 (qua nửa đêm) → `quiet_hours`.
  - Đủ trần trong ngày → `cap`; sang ngày mới thì đếm lại.
  - Tin trước chưa được đáp → `awaiting_reply`.
  - Máy rảnh < 45 giây → `busy`; > 15 phút → `away`; toàn màn hình → `fullscreen`.
  - Lym bận, Live bật, nhìn màn hình bật, anh chưa nói câu nào từ lúc mở app → từ chối.
  - `pickTopics`: lời hứa tới hạn hôm nay đứng đầu; sự kiện 12–72 giờ với độ quan trọng ≥ 3; không lấy chuyện đã dùng; tối đa 3.
  - `buildProactiveBlock`: có "không nói nhớ anh", "không trách", "[SILENT]"; không có chuyện thì vẫn có dòng hỏi han nhẹ.
  - `nextDelayMs` nằm trong khoảng; `shouldSkip` đúng ngưỡng 0,25.
- [ ] Chạy, xem hỏng; làm; chạy `npm test`. Commit.

### Task 3: Lượt chủ động ở main

**File:**
- Sửa: `electron/main.cjs` (IPC `proactive:try`, trạng thái lưu `data/characters/<id>/proactive.json`), `electron/services/llmService.cjs` (payload `isProactive`: thêm khối chủ động, ghi dòng lịch sử "(Em chủ động bắt chuyện)", trả `silent` khi model trả `[SILENT]`), `electron/preload.cjs`.
- Tạo: `electron/services/busyCheck.cjs`: `systemIdleSec()` qua `powerMonitor.getSystemIdleTime()`, `foregroundFullscreen()` qua PowerShell và user32 (chạy ẩn, hết giờ 1,5 giây, lỗi → `false`).
- Test: `tests/proactiveTurn.test.cjs`.

**Giao diện:** `proactive:try` → `{ spoke:false, reason }` hoặc `{ spoke:true, turn }` với `turn` giống kết quả lượt chào. Khi anh gửi một câu thường, main đặt `awaitingReply = false`.

- [ ] Viết test hỏng (phần thuần, tách khỏi Electron):
  - Hàm dựng payload chủ động có khối chủ động, đánh dấu chuyện đã dùng sau lượt nói.
  - Model trả `[SILENT]` → không lưu lịch sử, không tăng `countToday`.
  - Lượt chủ động không đi qua `recordTurn` của thống kê sức khỏe, không tính là anh nói.
  - Câu thường của anh đặt `awaitingReply = false`.
  - `foregroundFullscreen` lỗi hay hết giờ → `false`.
- [ ] Chạy, xem hỏng; làm; `npm test`; `node --check electron/main.cjs`. Commit.

### Task 4: Vòng chờ ở giao diện và Cài đặt

**File:**
- Tạo: `src/proactive/idleLoop.js` (theo mẫu `src/vision/screenWatcher.js`): hẹn giờ, 25% bỏ qua, gọi `proactive:try` rồi `turnManager.presentProactiveTurn`. Chỉ chạy ở cửa sổ chính.
- Sửa: `src/main.js` (khởi động vòng, báo "anh đã nói" sau câu đầu), `src/chat/chat.js` (báo đang gõ: gõ trong 60 giây gần nhất thì coi là bận), `settings.html` + `src/settings/settings.js` (thẻ "Lym chủ động bắt chuyện": công tắc, Ít/Vừa/Nhiều, giờ yên lặng tùy chọn), `electron/services/configStore.cjs` (`proactiveEnabled:true`, `proactiveFrequency:'nhieu'`, `proactiveQuietStart:''`, `proactiveQuietEnd:''` (rỗng là không có giờ yên lặng), có kiểm giá trị).
- Test: `tests/idleLoop.test.cjs` (nạp ESM bằng `import()` như test bộ cắt câu), thêm vào test cấu hình.

- [ ] Viết test hỏng:
  - Vòng không gọi `proactive:try` khi `isBusy()` hay khi anh vừa gõ trong 60 giây.
  - Lần bỏ qua (25%) vẫn hẹn lần sau.
  - Đổi tần suất trong Cài đặt thì lần hẹn sau theo tần suất mới.
  - Cấu hình lạ (`proactiveFrequency:'xyz'`, giờ sai mẫu) → về mặc định.
- [ ] Chạy, xem hỏng; làm; `npm test`; `npm run build`.
- [ ] Kiểm thẻ Cài đặt bằng bản giả lập phục vụ `dist/`. Commit.

### Task 5: Tự ngẫm (thuần và chạy nền)

**File:**
- Tạo: `electron/services/reflectionService.cjs`, kho `data/characters/<id>/insights.json` (`{ items:[{id,text,because[],status:'pending'|'approved',createdAt,updatedAt}], lastRunAt, sinceTs }`).
- Sửa: `electron/main.cjs` (chạy sau `maybeRunBackgroundConsolidation`), `electron/services/contextAssembler.cjs` (khối "[EM NGẪM VỀ HAI ĐỨA]"), `electron/services/llmService.cjs` (truyền nhận định đã duyệt).
- Test: `tests/reflectionService.test.cjs`, thêm vào `tests/contextAssembler.test.cjs`.

**Giao diện:**
- `shouldReflect({ episodes, store, nowTs })`: tổng độ quan trọng ≥ 15 và ≥ 24 giờ, chờ duyệt < 6.
- `buildReflectionMessages({ episodes, approved, currentSelf })`.
- `parseInsights(text, episodeIds)` → `[{ text, because[] }]`, bỏ cái không trích id hợp lệ.
- `approvedForPrompt(store)` → tối đa 5 cái mới nhất.
- `approve`, `edit`, `reject`.

- [ ] Viết test hỏng:
  - Chưa đủ 15 điểm hay chưa đủ 24 giờ → không chạy; đủ 6 cái chờ duyệt → không chạy.
  - Nhận định trích id không có thật hay trích rỗng → bị bỏ; trích id đã bị đẩy ra khỏi nhật ký → bị bỏ.
  - Model trả JSON hỏng → không ghi gì, không dời `sinceTs`.
  - Nhận định chờ duyệt không vào prompt; đã duyệt thì vào, tối đa 5.
  - Đoạn chat tắt chia sẻ trí nhớ không góp sự kiện.
- [ ] Chạy, xem hỏng; làm; `npm test`. Commit.

### Task 6: Duyệt nhận định trong Cài đặt

**File:**
- Sửa: `settings.html` (thẻ "Lym ngẫm về hai đứa" trong panel Trí nhớ, sau "Lym hiện tại"), `src/settings/settings.js` (theo mẫu `renderSelfMemory`: Đồng ý, Sửa, Bỏ, xem sự kiện căn cứ), `electron/main.cjs` (IPC `memory:insight-approve|edit|reject`), `electron/preload.cjs`, `electron/services/memoryStore.cjs` (`loadMemory` trả thêm nhận định), `src/hud/hud.js` (một dòng khi có nhận định mới).
- Test: thêm vào `tests/reflectionService.test.cjs` (approve/edit/reject trên kho tạm).

- [ ] Viết test hỏng: duyệt đổi trạng thái; sửa giữ căn cứ; bỏ xóa hẳn; id lạ không làm gì.
- [ ] Chạy, xem hỏng; làm; `npm test`; `npm run build`.
- [ ] Kiểm thẻ bằng bản giả lập (có nhận định chờ duyệt giả). Commit.

### Task 7: Kiểm, rà soát, tài liệu

- [ ] Thử model thật, tối đa 3 lượt gọi:
  - một lượt chủ động có lời hứa tới hạn;
  - một lượt chủ động không có chuyện nào (xem model hỏi han nhẹ hay im);
  - một lượt tự ngẫm trên nhật ký giả (chuỗi model trí nhớ).
- [ ] Rà soát toàn nhánh bằng agent riêng (opus), kèm mục "Điểm cần soi" ở trên. Sửa lỗi nghiêm trọng và quan trọng, mỗi lỗi có test hỏng trước.
- [ ] Viết báo cáo `docs/bo-nao/40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md` theo `docs/bao-cao/_MAU.md`.
- [ ] Viết tóm tắt `docs/bo-nao/tom-tat/GD2-chu-dong-nhin-lai.md`.
- [ ] Viết hướng dẫn test (mục 8 trong `docs/HUONG_DAN_TEST.md`: Để làm gì / Làm / Đúng khi / Sai khi).
- [ ] Cập nhật `KE-HOACH-TONG.md`, `ROADMAP.md`, `docs/bo-nao/README.md`.
- [ ] Commit, rồi hỏi anh có merge và push không.

---

## Bổ sung 08/12/2026 (anh duyệt): chủ động hai chiều, hẹn lại, Lym có đời riêng

Thiết kế: mục "Bổ sung" cuối file thiết kế. Cùng nhánh `feat/chu-dong-nhin-lai`.

### Task 8: Nhãn AI mới

**File:** `electron/services/userAppraisal.cjs`, `electron/services/llmService.cjs` (trả `appraisal` trong kết quả lượt). Test: `tests/userAppraisal.test.cjs`.

- [ ] Test hỏng:
  - đọc `hen_sau=120`, `hen_sau=21:00`, `hen_sau` không có giờ, `dung_nhan`, `ru_noi_chuyen`, `ngoi_cung`;
  - tham số lạ thì bỏ;
  - dòng hướng dẫn có đủ tình huống mới và cách ghi giờ.
- [ ] Làm; `npm test`; commit.

### Task 9: Luật ba kiểu chủ động, hẹn lại, tự chỉnh nhịp (thuần)

**File:** `electron/services/proactiveService.cjs`. Test: `tests/proactiveService.test.cjs`.

**Giao diện:**
- `applyUserSignals(state, { appraisal, nowTs, awaitingBefore })`: hẹn lại, dừng hôm nay, bật trò chuyện, bật bầu bạn, cộng trừ điểm.
- `modeOf(state, nowTs, cfg)` → `'buddy' | 'callback' | 'followup' | 'normal'`.
- `canSpeak` nhận thêm mode.
- `nextDelayFor(state, cfg, nowTs, rand)`.
- `buildProactiveBlock(topics, mode)`.

- [ ] Test hỏng cho từng dòng trong bảng thiết kế:
  - hẹn 60 phút mặc định; hẹn theo giờ; dừng hôm nay;
  - quay lại sớm thì bỏ hẹn;
  - nối câu sau 2–10 phút, mỗi lần im chỉ một câu;
  - bầu bạn 2–10 phút, tự tắt sau 3 giờ, không cần anh đáp, không cần máy rảnh;
  - điểm nhịp tăng giảm và co giãn khoảng chờ;
  - bỏ qua quá 3 giờ;
  - khối prompt theo kiểu.
- [ ] Làm; `npm test`; commit.

### Task 10: Nối vào app

**File:** `electron/main.cjs` (sau mỗi lượt chat ghi tín hiệu, báo giao diện hẹn lại vòng chờ; `proactive:try` dùng kiểu), `electron/preload.cjs`, `src/proactive/idleLoop.js` (nhận lệnh hẹn lại), `src/main.js`, `electron/services/llmService.cjs` (dòng "anh đang muốn trò chuyện" trong prompt khi đang ở kiểu trò chuyện). Test: thêm vào `tests/idleLoop.test.cjs`, `tests/proactiveTurn.test.cjs`.

- [ ] Test hỏng:
  - vòng chờ nhận lệnh hẹn lại thì đổi giờ hỏi;
  - dòng prompt kiểu trò chuyện có khi đang trò chuyện, không có khi thường.
- [ ] Làm; `npm test`; `npm run build`; commit.

### Task 11: Lym có đời riêng

Chốt nội dung theo báo cáo `01-nghien-cuu/ca-tinh-rieng/`.

**File:** `electron/services/personaCore.cjs`, `electron/services/personaExpression.cjs`, `electron/services/proactiveService.cjs` (chuyện của em). Test: `tests/personaCore.test.cjs`, `tests/proactiveService.test.cjs`.

- [ ] Test hỏng:
  - lõi sweet có thế giới riêng bản gọn và luật cân bằng, vẫn dưới trần token;
  - preset khác có luật cân bằng chung;
  - chủ đề "chuyện của em" có trong ứng viên chủ động;
  - đoạn kể đầy đủ hiện lại khi AI thấy anh hỏi về em.
- [ ] Làm; `npm test`; commit.

### Task 12: Cài đặt

**File:** `settings.html`, `src/settings/settings.js`, `configStore.cjs`.
- Công tắc "Bầu bạn khi anh làm việc" (`proactiveBuddy`, mặc định tắt; bật bằng lời cũng được).
- "Lym tự chỉnh nhịp" (`proactiveAdaptive`, mặc định bật).

- [ ] Test cấu hình hỏng; làm; kiểm bằng bản giả lập; commit.

### Task 13: Kiểm, rà soát, tài liệu

- [ ] Thử model thật tối đa 3 lượt: câu "anh bận, 2 tiếng nữa rảnh"; câu rủ nói chuyện; một câu bầu bạn.
- [ ] Rà soát toàn nhánh bằng agent riêng.
- [ ] Cập nhật báo cáo, tóm tắt, hướng dẫn test mục 8, kế hoạch tổng (thêm phần đời riêng của Lym vào giai đoạn 4).

---

## Bổ sung 2 (anh chốt): tách chấm câu ra luồng riêng

### Task 14: Luồng chấm câu riêng

**File:**
- Tạo: `electron/services/appraisalService.cjs` (`buildAppraisalMessages`, `appraiseTurn`, `resolveAppraisalChain`).
- Sửa: `memoryLlm.cjs` (`callMemoryLlm` nhận `chain` riêng), `userAppraisal.cjs` (tách phần luật dùng chung và ví dụ "chán quá… nói chuyện đi").
- Test: `tests/appraisalService.test.cjs`.

- [ ] Test hỏng:
  - chuỗi mặc định 3.1 → Gemma, bỏ model chat;
  - lời nhờ có câu anh và vài lượt trước, có luật chấm;
  - đọc ra nhãn; model lỗi hết hay trả rác thì `null`.
- [ ] Làm; `npm test`; commit.

### Task 15: Nối vào chat và Live

**File:** `llmService.cjs` (nhận `appraisalPromise`, đợi tối đa 1,5 giây sau khi chat xong, trả `appraisalPending`), `contextAssembler.cjs` (bỏ dòng chấm khỏi prompt chat), `main.cjs` (bắt đầu chấm cùng lúc lượt chat; áp kết quả muộn), `moodService.cjs` (`noteUserState` cho kết quả muộn), `liveService.cjs` (chấm sau mỗi lượt Live, áp vào tâm trạng và chủ động).

- [ ] Test hỏng:
  - đợi kết quả chấm có giới hạn giờ;
  - prompt chat không còn dòng chấm;
  - kết quả muộn ghi được trạng thái của anh.
- [ ] Làm; `npm test`; `npm run build`; thử thật tối đa 2 câu; commit.


## Bổ sung 3: nhắn nhiều tin liên tiếp, bắt chuyện nhiều lần (09/12/2026, anh duyệt, đã làm)

**Vì sao.** Anh muốn Lym trò chuyện như người: anh rủ nói chuyện thì Lym dẫn chuyện, kể chuyện của mình, hỏi cụ thể, nhắn 2–3 tin liền một lúc, và khi anh im thì bắt chuyện tiếp nhiều lần chứ không chỉ một. Anh đưa mẫu chat với một AI khác làm tham khảo (không chép vào repo). Anh chọn **cách A**: 1 lần gọi model, model viết sẵn 2–3 tin, app tách ra thành nhiều khung.

Hiện tại:
- Mỗi lượt Lym chỉ có 1 khung, luật bắt "1–3 câu ngắn" (`contextAssembler.cjs`).
- Khi anh im lặng trong chế độ trò chuyện, Lym chỉ nhắn lại **1 lần**, sau 2–10 phút (`proactiveService.canSpeak`, `followUpAt`). Đây là chỗ thiết kế cũ chưa làm đúng ý anh.
- Luật nhịp (`personaCore.TURN_RHYTHM`) chung chung, chưa có câu "anh rủ thì dẫn luôn", chưa cấm "anh muốn nói gì".

### A. Nhắn 2–3 tin liên tiếp (một lần gọi model)

- **Prompt**: thay "1-3 câu ngắn" bằng "1–3 tin nhắn ngắn, **mỗi tin một dòng**, mỗi tin 1–2 câu. Chuyện vặt thì 1 tin; anh rủ nói chuyện hay hỏi chuyện của em thì 2–3 tin".
- **Main** (`llmService.cjs`): tách câu trả lời đã bỏ tag thành các tin theo dòng, tối đa 3 (thừa thì gộp vào tin cuối). Lưu **một** dòng trong trí nhớ, các tin nối bằng xuống dòng, nên phần ghép ngữ cảnh, tóm tắt, trí nhớ không phải đổi. Kết quả trả thêm `messages: [...]`.
- **Khung chat** (`src/chat/chat.js`): mỗi tin một khung. Tin sau hiện sau tin trước khoảng 0,7 giây + 30 ms mỗi chữ (tối đa 2,5 giây), giữa chừng hiện "đang gõ…". Lịch sử cũ cũng tách theo dòng khi vẽ lại.
- **Bong bóng trên nhân vật** (`src/main.js`, `turnManager.js`): hiện tin đang được đọc. Giọng đọc đã đọc theo từng câu, đúng thứ tự, không đổi. Tắt giọng thì bong bóng đổi tin theo cùng nhịp với khung chat.
- Tin Lym tự nhắn (chủ động) cũng được 1–2 tin.
- Live là giọng nói nên không tách khung, chỉ nhận luật nhịp mới ở phần C.

### B. Bắt chuyện nhiều lần khi anh im lặng (chế độ trò chuyện)

- Tối đa **3 lần cho mỗi lần anh im**: lần 1 sau khoảng 1 phút im lặng, lần 2 sau lần 1 khoảng 3 phút, lần 3 sau lần 2 khoảng 5 phút. Anh nói một câu là đếm lại từ đầu.
- Mỗi lần một kiểu, không lặp: lần 1 nối tiếp chuyện hoặc kể chuyện của em; lần 2 chuyện khác hoặc hỏi một điều cụ thể; lần 3 nhẹ nhàng kiểu "anh bận à, lát rảnh nói tiếp với em nhé" rồi thôi.
- Sau 3 lần anh không trả lời: thôi nhắc, về kiểu bình thường (chắc anh đi vắng).
- Giữ nguyên các chốt chặn đang có: anh đang gõ, toàn màn hình, đang Live, giờ yên lặng, máy để yên quá lâu, anh dùng máy liên tục dưới 15 giây.
- Tốn tối đa 3 lượt 3.5 cho mỗi lần anh im. Lượt chủ động không gọi chuỗi chấm câu.
- File: `proactiveService.cjs` (thay `followUpAt` bằng số lần và mốc lần cuối, hằng số thời gian), `main.cjs` (`proactive:try`).

### C. Nhịp trò chuyện (prompt)

- `TURN_RHYTHM` viết lại theo nhịp 2–3 tin: **phản ứng thật** (cảm thán, trêu nhẹ một chi tiết anh vừa nói) → **chuyện hoặc ý của em** → **một câu hỏi cụ thể** bám đúng điều anh nói (không phải lượt nào cũng hỏi).
- Thêm: anh rủ nói chuyện hay hỏi "có gì vui" thì **dẫn luôn** bằng một chuyện cụ thể của em, không xin phép. Cấm các câu "anh muốn nói chuyện gì", "anh muốn nghe em kể không", "anh cảm thấy thế nào".
- Kèm 2–3 ví dụ ngắn do mình viết (không chép mẫu của anh).
- Trong chế độ trò chuyện, mỗi lượt luôn đưa cho Lym **một mẩu chuyện của Lym** (`pickSnippet`, chưa kể trong 24 giờ) để dùng nếu hợp, kể cả khi câu của anh không khớp từ khóa.
- Không giả vờ làm được điều Lym không làm được (ví dụ "để em đọc repo của anh").
- Bỏ dòng cũ trong khối chủ động bắt ghi `[anh:binh_thuong|]`, vì model chat không còn chấm câu.

### Không làm lần này

- Sửa lớn tính cách (dỗi, cà khịa nhiều hơn): để sau, chỉ có trêu nhẹ trong luật nhịp.
- Lym tự nghĩ ra chuyện mới mỗi ngày (kho chuyện lớn dần): đã xếp ở giai đoạn 4.

### Test viết trước

- Tách tin: 3 dòng → 3 tin; 5 dòng → 3 tin (gộp cuối); dòng trống và tag bị bỏ; lưu một dòng trong trí nhớ.
- Nhắc lại: im 1 phút → lần 1; chưa đủ 3 phút sau lần 1 → chưa; đủ → lần 2; sau lần 3 → không nhắc nữa; anh nói → đếm lại.
- Prompt chat có "mỗi tin một dòng", có câu cấm "anh muốn nói chuyện gì"; khối chủ động không còn `[anh:`.
- Khung chat: tách lịch sử theo dòng (kiểm bằng bản giả lập `dist/`).

### Kiểm chứng

`npm test`, `npm run build`, xem khung chat bằng bản giả lập. Thử thật tối đa 2 câu (ví dụ "chán quá em nói chuyện với anh đi" rồi im 1 phút), rồi cập nhật `HUONG_DAN_TEST.md` và báo cáo.
