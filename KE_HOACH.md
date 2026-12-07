# Kế hoạch tổng thể — Lym Companion (bạn gái ảo VRM)

> Cập nhật: 07/12/2026 — đối chiếu trực tiếp với mã nguồn trong `lym-companion/` và lịch sử làm việc với Antigravity (Gemini).
> Ký hiệu: ✅ Đã xong · 🟡 Làm một phần / có lỗi cần sửa · ⬜ Chưa làm

---

## 0. Tổng quan nhanh

| Mốc | Nội dung chính | Trạng thái |
| :--- | :--- | :--- |
| `v1.0.0` | Nền tảng: voice pipeline, xem màn hình, 4 cửa sổ | ✅ Đã push GitHub (`25d554c`) |
| `v1.1.0` | Sửa barge-in, chuẩn hóa phát âm, nhìn theo chuột | ✅ Đã push GitHub (`266733a`) |
| Chặng 2.1 (`v1.2.0`) | Log, chi phí, retry & fallback | ✅ Xong ở máy — **chưa commit** |
| Chặng 2.2A–D (`v1.3.0`) | Đa nhân vật, trí nhớ 4 tầng, tâm trạng, function tools, Opera Extension | ✅ Xong ở máy — **chưa commit** |
| Chặng 2.2E | Silero VAD offline, chống âm thanh hệ thống, phím tắt mic | ✅ Xong ở máy — **chưa commit** |
| Chặng 2.3 (`v1.4.0`) | Live Mode (`gemini-3.8-live`) | ✅ Xong ở máy — **chưa commit** |
| Chặng 2.4 (`v2.0.0`) | Camera, cảm nhạc, phiên dịch, Discord, chơi game, gói `.lympack` | ⬜ Chưa làm |

**Việc gấp nhất:** toàn bộ code từ 2.1 → 2.3 (26 file sửa + ~20 file mới, khoảng +6.500 dòng) **chưa được commit**. Nên sửa các lỗi ở mục 7 rồi commit / gắn tag `v1.4.0`.

---

## 1. CƠ BẢN

### 1.1 Trò chuyện ổn định (STT → LLM → TTS, VAD ngắt lời)
- ✅ Thu âm 3 chế độ: tắt mic / VAD tự nghe / Push-to-Talk. Mặc định **tắt mic** khi mở app.
- ✅ VAD:
  - ✅ Lọc highpass 85Hz (thay bandpass cũ), ngưỡng thích nghi theo tiếng ồn nền.
  - ✅ **Silero VAD ONNX offline** (`sileroVadEngine.js`, model `public/vad/silero_vad_v5.onnx`), tự lùi về RMS nếu không tải được.
  - ✅ Giữ 2 frame mới bắt đầu câu (chống click 1-frame), giới hạn câu tối đa 20s.
  - ✅ Khóa VAD trong lúc đang chuyển giọng nói thành chữ (`TRANSCRIBING`).
  - ✅ Barge-in (ngắt lời khi nhân vật đang nói): bộ tích lũy 160ms, ngưỡng 1.15x, có thêm điều kiện Silero.
  - ✅ Chống bắt nhầm âm thanh hệ thống (nhạc/YouTube/game): 3 chế độ `adaptive` / `pause` / `off`, đọc loopback qua `getDisplayMedia`.
  - 🟡 Lỗi nhỏ: `silero.reset()` có thể bị lần suy luận đang chạy ghi đè state cũ (mục 7).
- ✅ STT nhiều nguồn: Groq Whisper, OpenAI, Gemini, Local Whisper; lọc câu "ảo" khi im lặng; timeout 10s, `temperature=0`.
- ✅ LLM streaming: tách câu theo thời gian thực (`sentenceChunker.js`), giữ số thập phân, bóc thẻ `[emotion]`, `[memory]`, `[mood]`.
- ✅ TTS:
  - ✅ MiniMax (giọng clone) + Edge TTS miễn phí, tự chuyển sang Edge khi MiniMax lỗi.
  - ✅ Prefetch + giải mã trước câu kế tiếp để nói liền mạch.
  - ✅ Chuẩn hóa phát âm tiếng Việt (`ttsNormalizer.cjs`) + từ điển phát âm riêng.
  - ✅ Giọng riêng cho từng nhân vật (`voiceOverride`).
  - ✅ Lip-sync theo âm lượng.
- ✅ Câu đệm khi gọi tool chậm ("Đợi em tra xíu nha…").

### 1.2 Xem màn hình
- ✅ Chọn màn hình / cửa sổ, có ảnh xem trước.
- ✅ Lọc 2 tầng: frame-diff tại máy (tỉ lệ pixel thay đổi) + gatekeeper LLM có cooldown.
- ✅ 3 chế độ: `smart` (khi cần mới nói), `active` (cổ vũ liên tục), `ondemand` (chỉ khi hỏi / bấm nút mắt).
- ✅ Tự đính kèm ảnh khi câu hỏi liên quan đến màn hình.
- ✅ Gửi khung hình vào phiên Live (`live:send-video`).

### 1.3 Cài đặt & giao diện
- ✅ Overlay VRM trong suốt, luôn trên cùng, click-through, Fade-on-Hover kiểu AIRI.
- ✅ Chỉnh vị trí / xoay / zoom VRM; nạp file `.VRM` và hoạt họa `.VRMA`.
- ✅ Nháy mắt, mắt & đầu nhìn theo chuột (25Hz), 5 cử chỉ (`wave`, `tilt`, `bounce`, `sassy_shake`, `nod`).
- ✅ Cửa sổ Chat nổi: kéo / co giãn, thanh avatar nhân vật bên phải, danh sách đoạn chat, tìm kiếm không dấu, Context Gauge.
- ✅ HUD đáy màn hình: sóng âm theo giọng, hiện câu vừa nói ~1.2s, chỉ hiện khi dùng voice, trễ ~350ms chống nháy.
- ✅ Cửa sổ Settings: Providers (API key) tách khỏi Modules (model / giọng / mic / vision…), nút Test cho từng provider.
- ✅ Phím tắt toàn cục bật/tắt mic (mặc định `Alt+V`).
- ✅ Xuất / nhập cấu hình (`config:export` / `config:import`).

---

## 2. BỘ NÃO

### 2.1 Trí nhớ ngắn hạn / dài hạn & nén ngữ cảnh
- ✅ Đa nhân vật (`characterStore.cjs`): tạo / sửa / nhân bản / xóa, avatar, VRM, tính cách, prompt, giọng riêng.
- ✅ Nhiều đoạn chat cho mỗi nhân vật; tự đặt tiêu đề; bật/tắt chia sẻ trí nhớ dài hạn cho từng đoạn chat.
- ✅ Tự chuyển dữ liệu cũ (`config.json` + `memory.json`) sang cấu trúc `data/characters/<id>/`.
- ✅ Trí nhớ 4 tầng:
  1. ✅ Working memory: 10–14 lượt gần nhất.
  2. ✅ Local summary: tóm tắt cuộn của từng đoạn chat.
  3. ✅ Core facts: ghim / sửa / xóa, phân loại, cập nhật kiểu ADD / UPDATE / DELETE; không động vào fact đã ghim.
  4. ✅ Episodic memory: nhật ký sự kiện kèm keywords, moodTag, importance.
- ✅ Nén ngầm sau mỗi lượt (`memoryConsolidator.cjs`), cho phép dùng model nén riêng để tiết kiệm, có ngân sách context.
- ✅ Chọn ký ức liên quan bằng từ khóa tiếng Việt không dấu (`contextAssembler.cjs`).
- 🟡 Lỗi: index của fact_ops bị lệch khi nén song song; `summarizedCount` lệch khi đoạn chat vượt 200 tin (mục 7).
- ⬜ Tìm ký ức bằng Embedding (khi kho ký ức lớn) — mới có so khớp từ khóa.

### 2.2 Cảm xúc & tính cách
- ✅ 3 preset tính cách: `tsundere` / `sweet` / `funny`, cộng với prompt tùy chỉnh.
- ✅ Tâm trạng bền vững 3 trục (`moodService.cjs`): `pleasure`, `energy`, `affection`, cùng chuỗi ngày trò chuyện (`streakDays`).
- ✅ Tâm trạng suy giảm theo thời gian vắng mặt, có quán tính cảm xúc (dỗi kéo dài vài lượt).
- ✅ LLM cập nhật tâm trạng qua thẻ `[mood:...]` kèm lý do; biểu cảm nền VRM đổi theo; chỉnh tay / reset trong Settings.
- ⬜ Nghiên cứu sâu hơn: sự kiện quan hệ (giận lâu, làm lành, kỷ niệm), cá tính thay đổi theo độ thân thiết.

### 2.3 Function tools
- ✅ Hệ thống tool (`toolRegistry.cjs`): tối đa 2–10 vòng mỗi lượt; giữ `thought_signature` cho Gemini 3.x/4; tự chuyển sang chat không tool nếu model từ chối.
- ✅ `vrm_action`: đổi biểu cảm / cử chỉ.
- ✅ `media_control`: play/pause, next/prev, âm lượng, mute.
- 🟡 `run_powershell`: chạy ngầm, có Safe Guard bằng regex — **lỗ hổng bảo mật, cần thêm bước xác nhận** (mục 7).
- ✅ `web_search` (DuckDuckGo, không cần key) và `read_webpage`.
- ✅ Opera Extension v2 (thay CDP):
  - ✅ Manifest V3, icon chibi, WebSocket `127.0.0.1` có token, chặn Origin lạ.
  - ✅ `chrome.debugger` cho click/gõ "thật" (`isTrusted`).
  - ✅ `snapshot_page` đánh số `[e1..eN]`, 13 hành động; chặn tên miền nhạy cảm; popup 2 tab.
  - ✅ Ưu tiên dùng lại tab đang mở, tự rút gọn snapshot cũ (tiết kiệm token).
- ✅ Adapter chuyên biệt:
  - ✅ YouTube: home, browse (nổi bật/chủ đề), search, play, pick, control, now_playing.
  - ✅ Facebook / Messenger: bấm icon Messenger → tìm tên gần giống trong danh sách → mới dùng search; nhắn tin, gọi, đọc tin, lướt feed, thông báo.
  - ✅ Zalo Web: quét danh sách chat trước theo tên gần đúng (bỏ dì/cô/chú…), rồi mới tìm kiếm; nhắn, gọi, đọc tin chưa đọc.
  - ✅ Quy tắc an toàn: chưa nói nội dung thì chỉ `open_chat`, không tự gửi; có tùy chọn hỏi xác nhận trước khi gửi / gọi.
- ✅ 3 chế độ phản hồi sau khi sai việc: `normal` / `brief` / `silent`.
- ⬜ Cắm MCP server làm nguồn tool ngoài.

---

## 3. MODEL LIVE (Chặng 2.3)
- ✅ Dual-mode: Standard Mode giữ nguyên, Live Mode chạy song song (`liveService.cjs`, `liveAudioClient.js`), nút `LIVE` trên thanh nổi.
- ✅ WebSocket 2 chiều: 16kHz PCM vào, 24kHz PCM ra, lip-sync, ngắt lời (interrupted).
- ✅ Bơm bộ não vào phiên Live: system prompt có core facts + tóm tắt + mood; gửi 8 tin gần nhất khi mới kết nối.
- ✅ Lưu transcript Live vào đoạn chat, cập nhật mood và nén ký ức như Standard Mode.
- ✅ Context window compression, session resumption, tự nối lại khi gặp `goAway`.
- ✅ Function calling `NON_BLOCKING` dùng chung `toolRegistry`.
- ✅ Silero VAD làm cổng mic: không gửi âm thanh khi im lặng để đỡ tốn tiền.
- ✅ Chọn model `gemini-3.8-live` hoặc bản extended-thinking (mức low / medium / high).
- ✅ Giọng phát ra: giọng gốc Gemini Live, hoặc giọng clone MiniMax (tự fallback Edge).
- ✅ Đã gỡ clone giọng bằng Gemini (cần Paid Tier 1) theo yêu cầu.
- 🟡 Lỗi: kết quả tool bị mất nếu phiên nối lại đúng lúc tool đang chạy (mục 7).

---

## 4. TÍNH NĂNG LỚN (Chặng 2.4 — chưa làm)
| # | Tính năng | Trạng thái | Hướng triển khai dự kiến |
| :-: | :--- | :-: | :--- |
| 1 | Camera / webcam | ⬜ | `src/vision/cameraWatcher.js`, tái dùng frame-diff + gatekeeper + cooldown của screen watch; gửi khung hình vào Live Mode |
| 2 | Cảm nhạc (feel theo nhạc) | ⬜ | Lấy loopback hệ thống (đã có ở VAD) → phân tích năng lượng / beat / BPM → VRM nhún, gật đầu, đổi biểu cảm |
| 3 | Live Discord | ⬜ | Bot vào voice channel, dùng chung bộ não + memory + giọng |
| 4 | Chơi game | ⬜ | Bắt đầu với Minecraft qua Mineflayer; dùng chung tính cách / ký ức / mood |
| 5 | Phiên dịch viên realtime | ⬜ | Song ngữ Anh/Nhật/Trung ↔ Việt, phụ đề trên HUD (Live Mode hợp nhất) |

---

## 5. VẬN HÀNH (Chặng 2.1)
- ✅ Log lỗi: `data/logs/app.log`, xoay vòng 2MB × 3 bản, tự che API key, nút mở thư mục log.
- ✅ Log chi phí: đếm token LLM, giây STT, ký tự TTS, số ảnh Vision theo ngày/tháng; quy đổi USD theo bảng giá tự chỉnh (`usageTracker.cjs`).
- ✅ Đo độ trễ từng khâu VAD → STT → LLM → TTS (`metrics.jsonl`), xuất báo cáo chẩn đoán.
- ✅ Tự thử lại & dự phòng (`resilience.cjs`):
  - ✅ Retry khi lỗi mạng / 408 / 429 / 5xx; không retry khi đã nhả chữ hoặc đã chạy tool.
  - ✅ LLM dự phòng, STT dự phòng (Groq → Gemini), TTS MiniMax → Edge; hiện nhãn "· dự phòng".
- ⬜ Chuẩn đóng gói model để lưu cloud (`.lympack`): xuất/nhập VRM + avatar + profile + prompt + từ điển phát âm, tách sạch API key.
  - Hiện mới có xuất/nhập file cấu hình chung.

---

## 6. QUẢN LÝ MÃ NGUỒN
- ⬜ Commit toàn bộ thay đổi 2.1 → 2.3, gắn tag (`v1.4.0`), push lên `KinhLupNe/Ai-girlfriend`.
  - Trước khi push nhớ kiểm `git ls-files data/` và `git diff --cached`, để không lọt API key hay lịch sử chat.
- ⬜ Cập nhật `version` trong `package.json` (đang là `1.0.0`) và README (đang mô tả giai đoạn cơ bản).
- ⬜ Chưa có test tự động trong repo (các bài test trước đây chạy tạm trong thư mục tmp).

---

## 7. LỖI ĐÃ TÌM THẤY KHI REVIEW (nên sửa trước khi commit)
| Mức | File | Vấn đề |
| :-: | :--- | :--- |
| 🔴 | `electron/services/toolRegistry.cjs:408` | `run_powershell` chạy ngay lệnh do LLM chọn. Nội dung web / tin nhắn / màn hình có thể "dụ" model chạy lệnh độc. Safe Guard regex dễ vượt. → Cần hỏi xác nhận trên UI trước mỗi lệnh. |
| 🟠 | `electron/services/characterStore.cjs:930` | Nén ký ức dùng index fact cũ sau khi chờ LLM (tới 30s) → có thể sửa/xóa nhầm fact. → Dùng `id` thay vì index. |
| 🟠 | `electron/services/characterStore.cjs:887` | Đoạn chat ≥200 tin: `summarizedCount` lệch → vài tin bị bỏ khỏi tóm tắt vĩnh viễn. |
| 🟠 | `electron/main.cjs:323` | Đang sửa Settings mà đổi nhân vật ở cửa sổ Chat → bấm Lưu sẽ ghi đè tên/prompt/VRM của nhân vật cũ lên nhân vật mới. |
| 🟠 | `electron/services/liveService.cjs:563` | Live Mode: phiên nối lại đúng lúc tool đang chạy → kết quả tool bị bỏ, nhân vật bỏ dở việc. |
| 🟡 | `src/voice/sileroVadEngine.js:110` | `reset()` bị lần suy luận cũ ghi đè → dễ bắt nhầm câu kế tiếp. |

---

## 8. THỨ TỰ ĐỀ XUẤT LÀM TIẾP
1. Sửa 6 lỗi ở mục 7; ưu tiên xác nhận lệnh PowerShell.
2. Chạy thử app toàn bộ (Standard + Live + Opera), rồi commit và gắn tag `v1.4.0`.
3. Gói `.lympack`: nhỏ, độc lập, giúp backup nhân vật trước khi làm tính năng lớn.
4. Camera / webcam: tái dùng gần hết code screen watch.
5. Cảm nhạc: loopback âm thanh đã có sẵn từ phần VAD.
6. Phiên dịch realtime, rồi Discord, rồi chơi game Minecraft (khó nhất, để cuối).
