# Cửa sổ luồng xử lý (2.3c): thiết kế

> ✅ Đã làm, đã merge và push 09/12/2026 ([báo cáo](../../bao-cao/2026-12-09-2.3c-cua-so-luong-xu-ly.md)). Việc anh giao từ phiên phụ ngày 09/12/2026, sau Bổ sung 3 của 2.2I.

## Vì sao

Mỗi lần Lym trả lời lạ, im, hay báo lỗi, anh phải nhờ Claude đọc `data/logs/app.log` mới biết hỏng ở bước nào. Anh mệt vì việc đó. Anh muốn tự nhìn thấy mỗi lượt đi qua những bước nào, bước nào đang chờ, model nào thật sự trả lời, bước nào lỗi và vì sao.

## Mục tiêu

- Một **cửa sổ Electron riêng**, kiểu terminal: nền tối, chữ đơn cách, khung kẻ bằng ký tự, màu theo trạng thái. Giống sơ đồ subagent của Claude Code mà anh gửi.
- Mỗi lượt (anh gửi tin, hoặc Lym tự nhắn) hiện thành một sơ đồ khối. Có chấm sáng chạy qua các khối theo thời gian thật.
  - Luồng chính: **tin của anh → ghép ngữ cảnh → model chat → tách tin → giọng đọc → màn hình**.
  - Nhánh song song: **chấm câu (3.1 → Gemma → 3.5) → tâm trạng và chủ động**.
  - Lượt Lym tự nhắn có khối **chủ động**, ghi "lần 1/3", "lần 2/3"…
- Mỗi khối có một trong bốn trạng thái:

  | Trạng thái | Cách hiện |
  |---|---|
  | Chưa tới | xám |
  | Đang chờ | xanh dương nhấp nháy, có bộ đếm giây |
  | Xong | xanh lá, kèm thời gian |
  | Lỗi | đỏ, kèm lý do ngắn (503, hết giờ, hết lượt…) |

  Khối model ghi **model thật đã trả lời**, ví dụ "3.1 lỗi 503 → Gemma 26B".
- **Bấm vào khối** mở ô chi tiết, cho biết khối đó nhận vào gì và trả ra gì:
  - **Ghép ngữ cảnh**: prompt đã gửi, chia theo phần, kèm số token từng phần.
  - **Model chat**: câu trả lời thô, còn nguyên tag.
  - **Chấm câu**: nhãn, model nào lỗi và vì sao.
  - **Tách tin**: các tin đã tách.
  - **Giọng đọc**: nguồn giọng (MiniMax/Edge), thời gian tới tiếng đầu.
  - **Chủ động**: vì sao được phép nhắn, hoặc bị chặn vì lý do gì.
- Hai nút: **Sao chép** (chép chi tiết khối hoặc cả lượt) và **Ẩn nội dung**. Khi ẩn nội dung, chỉ còn bước, model, thời gian và lỗi, để anh chụp màn hình gửi Claude cho an toàn.
- **Nhật ký** vài chục lượt gần nhất ở phía dưới. Bấm một dòng để xem lại lượt đó.

## Không làm

- Không gọi thêm model nào. Cửa sổ chỉ ghi lại những gì đang chạy sẵn.
- Không thêm thư viện. Dùng HTML, CSS, JS thuần như các cửa sổ khác.
- Lần này chưa làm Live *(Live đã thêm 09/12, xem báo cáo)*. Live chạy liên tục theo luồng âm thanh, khác hẳn một lượt chat; để làm sau nếu anh cần.
- Không sửa hay xoá `app.log`. Cửa sổ chỉ là một cách nhìn khác.
- Không gửi gì ra ngoài máy.

## Phản mục tiêu (làm xong mà dính những điều này là hỏng)

- Ghi luồng làm chậm câu trả lời, hoặc lỗi trong phần ghi làm hỏng lượt chat.
- Ảnh chụp ở chế độ "Ẩn nội dung" vẫn lộ chữ anh gõ, prompt, câu trả lời, hay key.
- Nhật ký phình to mãi hoặc lọt vào gói chẩn đoán xuất ra.
- Cửa sổ mở ra thì phải có thao tác gì đó mới thấy lượt đang chạy.

## Ràng buộc

- Electron 45; main là CommonJS, giao diện là ESM qua Vite (thêm một trang `trace.html`, giống `hud.html`).
- File Windows dùng CRLF.
- `npm test` không gọi mạng, không ghi vào `data/`.
- Nội dung chat thật chỉ nằm trên máy anh, trong `data/` (đã bị loại khỏi git).

## Các cách đã cân nhắc

| Cách | Ưu | Nhược | Chọn |
|---|---|---|---|
| **A. Main tự ghi từng bước vào một kho nhật ký trong bộ nhớ, đẩy sang cửa sổ qua IPC** | Có đủ nội dung (prompt, câu trả lời thô, lỗi từng model), chạy theo thời gian thật | Phải cắm điểm ghi vào vài file | ✅ |
| B. Cửa sổ đọc lại `app.log` | Không đụng luồng chat | Log không có prompt và câu trả lời thô, ghép lượt khó, chậm | |
| C. Gắn một ô gỡ lỗi vào khung chat | Ít cửa sổ hơn | Anh muốn cửa sổ riêng; khung chat chật | |

## Thiết kế

### 1. Kho nhật ký lượt: `electron/services/turnTrace.cjs` (mới)

- Mỗi lượt là một bản ghi: `{ id, kind: 'chat'|'proactive', turnId, startedAt, endedAt, title, stages: { [stageId]: Stage } }`.
- Mỗi bước (`Stage`): `{ state: 'pending'|'running'|'done'|'error', startedAt, endedAt, model, summary, error, detail }`.
  - `summary`: một dòng ngắn không chứa nội dung, ví dụ "3 tin", "Gemma 26B · buon|ru_noi_chuyen".
  - `detail`: phần nội dung (prompt, câu trả lời…), bị ẩn khi bật "Ẩn nội dung".
- Các bước, theo thứ tự:

  | Mã | Tên hiện ra |
  |---|---|
  | `user_text` | tin của anh |
  | `proactive` | chủ động (chỉ có ở lượt Lym tự nhắn) |
  | `context` | ghép ngữ cảnh |
  | `chat_model` | model chat |
  | `split` | tách tin |
  | `voice` | giọng đọc |
  | `screen` | màn hình |
  | `appraisal` | chấm câu (nhánh song song) |
  | `mood_proactive` | tâm trạng và chủ động (nhánh song song) |

- Giữ tối đa **30 lượt**. Mỗi trường nội dung bị cắt ở 20.000 ký tự.
- Lưu ra `data/logs/turn-traces.json` (ghi gộp, chậm nhất 1 lần/giây) để mở lại app vẫn xem được. File này không nằm trong gói chẩn đoán.
- Có thêm một dòng **"chủ động: lần kiểm gần nhất"**: giờ kiểm, được nhắn hay không, lý do bị chặn (`chat_wait`, `typing`…). Vòng chủ động kiểm mỗi phút; mỗi lần kiểm chỉ cập nhật dòng này, không tạo lượt mới.
- Mọi hàm ghi đều bọc `try/catch` và không bao giờ làm hỏng lượt chat.

### 2. Điểm ghi trong code sẵn có

| Bước | Ghi ở đâu | Lấy gì |
|---|---|---|
| `user_text` | `main.cjs`, đầu `ai:chat-stream` | chữ anh gõ, có kèm ảnh màn hình không |
| `context` | `llmService.streamChatTurn`, sau `buildTurnMessages` | prompt từng phần (hệ thống, lịch sử, tình huống, thẻ vai, an toàn, câu của anh) và token từng phần, tính bằng `estimateTokens` |
| `chat_model` | `llmService`, quanh `runWithRetryAndFallback` (dùng `onEvent` retry/fallback sẵn có) | model chính, lỗi từng lần thử, model dự phòng, thời gian tới chữ đầu, câu trả lời thô |
| `split` | `llmService`, sau `splitReplyMessages` | các tin, có im (`[SILENT]`) không |
| `appraisal` | `appraisalService.appraiseTurn` có thêm `onTrace` | model nào thử, lỗi từng model (lấy từ `errors` của `callMemoryLlm`), nhãn, có về muộn không |
| `mood_proactive` | `main.cjs`, `applyProactiveSignals` | kiểu chủ động sau lượt (chat/buddy/…), hẹn giờ lần sau |
| `voice` | `main.cjs`, `tts:synthesize` (đã có `turnId`) và `telemetry:record-latency` | nguồn giọng, có phải giọng dự phòng không, lỗi, thời gian tới tiếng đầu |
| `screen` | `main.cjs`, `telemetry:record-latency` khi giao diện báo xong lượt | số tin, tổng thời gian |
| `proactive` | `main.cjs`, `proactive:try` | kiểu (followup/buddy…), lần mấy trên 3, các chuyện ứng viên, lý do được nhắn |

Lượt bị lỗi hẳn (cả hai model chat hỏng) vẫn được ghi: khối `chat_model` đỏ, kèm câu lỗi dễ hiểu và mã kỹ thuật.

### 3. Cửa sổ: `trace.html`, `src/trace/trace.js`, `src/trace/trace.css`

```
┌─ LUỒNG XỬ LÝ ───────────────────────────── [Ẩn nội dung ✓] [Sao chép] ┐
│ Lượt #12 · 15:03:21 · anh gõ                                  4,8 s    │
│                                                                        │
│  [✔ tin của anh 0s]──▶[✔ ghép ngữ cảnh 12ms ~3.9k tok]──▶[● model chat 2.1s…] │
│        │                     ──▶[ tách tin ]──▶[ giọng đọc ]──▶[ màn hình ] │
│        └──▶[✘ 3.1 503 → ✔ Gemma 26B 6.1s buon|ru_noi_chuyen]──▶[✔ kiểu: chat] │
│                                                                        │
│ ▸ chi tiết khối đang chọn (nhận vào / trả ra)                           │
├─ chủ động: 15:04 bị chặn (chat_wait, còn 41s) ──────────────────────────┤
│ NHẬT KÝ  15:03 anh gõ   ✔ 4,8s  3.5 · 3 tin                             │
│          15:01 Lym nhắn ✔ 2,2s  followup lần 1/3                         │
│          14:58 anh gõ   ✘ model chat: 503 quá tải                       │
└────────────────────────────────────────────────────────────────────────┘
```

- Khối đang chạy có chấm sáng nhấp nháy và bộ đếm giây tăng dần, chạy ở giao diện, không cần main đẩy từng giây.
- Main đẩy `trace:updated` mỗi khi một bước đổi. Cửa sổ vẽ lại lượt đó.
- **Ẩn nội dung** chỉ vẽ `summary`, model, thời gian và lỗi; `detail` không được đưa vào DOM. **Sao chép** chép đúng những gì đang hiện, nên đang ẩn thì bản chép cũng ẩn.
- Mở cửa sổ bằng nút "Xem luồng xử lý" trong Cài đặt, mục "Thống kê và nhật ký", và nút `⧉` trên đầu khung chat. Mở lần hai thì đưa cửa sổ cũ lên trước.

### 4. Quyết định người làm tự đưa ra (anh xem lại)

- **"Ẩn nội dung" bật sẵn.** Lý do: việc chính là chụp gửi Claude. Anh bấm tắt khi tự xem; app nhớ lựa chọn.
- **Lưu 30 lượt ra file trong `data/logs/`** để mở lại app vẫn xem được lượt lỗi lúc trước.
- **Mã chặng 2.3c**, tài liệu ở `docs/superpowers/` vì đây là công cụ cho nhà phát triển, không phải một phần bộ não.
- **Làm trên nhánh mới `feat/cua-so-luong`**, cắt từ `feat/chu-dong-nhin-lai`, vì cần luồng chấm câu và tách tin của 2.2I. Merge 2.2I trước rồi mới tới nhánh này.
- Bước "màn hình" xong khi giao diện báo xong lượt (đã có sẵn), không đo từng khung.
