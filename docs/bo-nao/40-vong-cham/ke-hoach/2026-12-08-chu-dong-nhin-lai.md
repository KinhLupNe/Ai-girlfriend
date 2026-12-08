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
