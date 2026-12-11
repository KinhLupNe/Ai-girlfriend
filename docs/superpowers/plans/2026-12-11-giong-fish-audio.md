# 2.1f: Giọng Fish Audio: kế hoạch

Thiết kế: [2026-12-11-giong-fish-audio-design.md](../specs/2026-12-11-giong-fish-audio-design.md) · Nhánh: `feat/fish-tts` · Trạng thái: **chờ anh duyệt**

**Dựa vào:**
- Code sẵn có:
  - `ttsService.cjs`: `synthesizeMiniMax`, `planTtsChain`, `synthesizeHedged`, `fetchMinimaxVoices`, cách tạm nghỉ MiniMax.
  - `settings.html` và `settings.js`: khối MiniMax (`createSearchableCombo`, lưu tên, nghe thử).
  - `main.cjs`: IPC `tts:fetch-minimax-voices`, `tts:preview-voice`, `tts:save-voice-alias`.
  - `characterStore.cjs`.
  - `src/main.js`: giọng lai của Live.
  - `usageTracker.cjs`.
- Tài liệu Fish (tra 11/12): `POST /v1/tts`, `GET /model`, bảng giá và giới hạn.
- Báo cáo 2.1c: chuỗi dự phòng và chạy đua MiniMax/VieNeu.

**Lưu ý nhánh:** `main` đang có thay đổi chưa commit của việc khác (2.2N, `sttService`, `llmService`, `start.bat`…). Mỗi commit chỉ `git add` đúng file của task, không đụng tới các thay đổi đó.

Mỗi task: viết test trước → chạy thấy hỏng → code → `npm test` qua hết → commit.

---

### Task 1: Gọi Fish đọc một câu
- **Test** (`tests/ttsFish.test.cjs`, giả `fetch`):
  - Gửi đúng URL, `Authorization: Bearer`, header `model`, body có `text`, `reference_id`, `format:"mp3"`, `latency:"balanced"`, `prosody.speed`.
  - Trả về `{ok, mime:'audio/mpeg', base64, provider:'fish'}`.
  - Thiếu key thì báo lỗi. Hết giờ chờ (8 giây) thì huỷ. Mã 402, 401, 429 ra lỗi có kèm mã HTTP.
  - Không có key trong thông báo lỗi.
- **Code:** `synthesizeFish(text, cfg, signal, {timeoutMs})` trong `ttsService.cjs`, cùng kiểu với `synthesizeMiniMax`. Cách tạm nghỉ: 402/401/403 nghỉ 30 phút, 429/503/hết giờ nghỉ 1 phút.

### Task 2: Chuỗi ba nguồn Fish → MiniMax → VieNeu
- **Test** (thêm vào `ttsFish.test.cjs`, cập nhật `ttsMinimaxMain.test.cjs` nếu cần):
  - `planTtsChain`:
    - Chính là Fish, bật dự phòng → `['fish','minimax','vieneu']`.
    - Chưa có key Fish → bỏ Fish.
    - Fish đang nghỉ → bỏ Fish.
    - Tắt dự phòng → `['fish']`.
    - Chính là MiniMax → `['minimax','fish','vieneu']`: nguồn chính lên đầu, các nguồn còn lại theo thứ tự cố định Fish → MiniMax → VieNeu.
    - Chính là VieNeu như cũ.
    - Các test 2.1c cũ vẫn qua.
  - `synthesizeSpeech`: Fish lỗi thì gọi tiếp MiniMax hoặc đoạn chạy đua với VieNeu, đánh dấu `fallbackFrom: 'Fish Audio'`. Fish thành công thì không gọi MiniMax.
  - `normalizeTtsProvider('fish')` → `'fish'`.
- **Code:** viết lại `planTtsChain` và `normalizeTtsProvider`, thêm `fish` vào `SYNTHESIZERS` và `PROVIDER_NAMES`. Trong `synthesizeSpeech`: nếu nguồn đầu là Fish thì thử Fish trước, lỗi thì chạy phần còn lại bằng đúng nhánh cũ (chạy đua hoặc lần lượt).

### Task 3: Thẻ Fish không làm hỏng nguồn khác
- **Test** (`tests/fishTags.test.cjs`):
  - `stripFishTags('[sigh] Em <whisper>nhớ anh</whisper> lắm')` → `'Em nhớ anh lắm'`.
  - `normalizeForTts` giữ nguyên `[...]` và `<whisper>`.
  - Khi chuyển sang MiniMax hoặc VieNeu thì chữ gửi đi không còn thẻ. Gửi Fish thì còn thẻ.
- **Code:** `stripFishTags` trong `ttsNormalizer.cjs`. Trong `synthesizeSpeech`, nguồn khác Fish nhận chữ đã xoá thẻ.

### Task 4: Cấu hình và nhân vật
- **Test:**
  - `normalizeConfig` có các giá trị mặc định: `fishApiKey:''`, `fishModel:'s3-pro-free'`, `fishVoiceId:''`, `fishVoiceAliases:{}`, `fishSpeed:1.0` (kẹp trong khoảng 0,5–2).
  - `ttsProvider:'fish'` hợp lệ.
  - `liveOutputVoiceMode:'fish'` hợp lệ.
  - `characterStore` nhận `ttsProvider:'fish'` và `fishVoiceId`.
- **Code:** `configStore.cjs`, `characterStore.cjs`.

### Task 5: Tải giọng Fish, nghe thử, lưu tên (phía main)
- **Test** (giả `fetch`):
  - `fetchFishVoices` gọi `GET /model?self=true…` và `GET /model?language=vi…`.
  - Giọng của anh đứng đầu, nhãn "Của bạn". Giọng chưa huấn luyện xong (`state ≠ trained`) có ghi chú.
  - Bỏ giọng trùng. Áp tên gợi nhớ. Lỗi 401 báo dễ hiểu.
- **Code:**
  - `fetchFishVoices` trong `ttsService.cjs`.
  - IPC `tts:fetch-fish-voices`.
  - `tts:preview-voice` và `tts:save-voice-alias` nhận thêm `provider:'fish'`, lưu tên vào `fishVoiceAliases`.
  - Mở các lệnh này qua `preload.cjs`.

### Task 6: Cài đặt: khối Fish giống MiniMax
- `settings.html`:
  - Thêm `Fish Audio` vào ô chọn nguồn giọng (đứng đầu) và ô giọng nhân vật.
  - Khối `fish-section`: ô tìm hoặc dán mã giọng, ▶ nghe thử, ô đặt tên và 💾 Lưu tên, **↻ Tải giọng Fish**, ô chọn model kèm giá, tốc độ.
  - Thẻ "Tài khoản Fish Audio": ô key ẩn hoặc hiện, **⚡ Test kết nối Fish**.
  - Câu chữ ô dự phòng ghi rõ "Fish → MiniMax → VieNeu".
  - Live: thêm lựa chọn giọng Fish.
- `settings.js`: dùng lại `createSearchableCombo`. Thêm `FISH_MODELS` và đọc, ghi các ô. Bảng trạng thái nguồn ghi "sẵn sàng" khi có key Fish.
- **Kiểm:** bản giả lập phục vụ `dist/`, giả `window.lymAPI` (như báo cáo 2.3b). Chụp màn hình khối Fish, bấm thử Tải giọng, Lưu tên, đổi model.

### Task 7: Live và bộ đếm chi phí
- **Test:**
  - `usageTracker.recordTtsUsage({provider:'fish', chars, bytes, model})` cộng `ttsFishBytes` và tiền theo bảng giá (free = 0).
  - Giọng lai Live bật cả khi chọn `fish`.
- **Code:**
  - `src/main.js`: `isLiveHybridVoice()` thành `mode !== 'native'`, câu thông báo theo nguồn.
  - `liveService.cjs`: dòng ghi trong cửa sổ luồng.
  - `usageTracker.cjs`, mục chi phí trong Cài đặt.

### Task 8: Rà soát, báo cáo, hướng dẫn test
- Một agent riêng rà soát cả nhánh. Sửa lỗi nghiêm trọng và lỗi quan trọng, kèm test.
- Báo cáo `docs/bao-cao/2026-12-xx-2.1f-giong-fish-audio.md`.
- `HUONG_DAN_TEST.md` thêm mục Fish: dán key → Tải giọng → chọn giọng clone, đặt tên → nghe thử → chat một câu. Thử cả trường hợp key sai, xem có tự chuyển sang MiniMax không.
- Cập nhật ROADMAP.
- **Chỉ thử với Fish thật 1–2 câu, dùng `s3-pro-free`. Chưa hỏi anh thì không chạy thêm.**

---

**Ước lượng:** 8 task, chủ yếu sửa `ttsService.cjs`, `settings.*`, `configStore.cjs`. Không thêm thư viện. Lúc làm không tốn lượt Gemini. Fish thật chỉ gọi 1–2 câu ở Task 8.
