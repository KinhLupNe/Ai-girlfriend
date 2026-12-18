# Nghiên cứu: Gemini Live Duplex 1 (song công, vừa nghe vừa xem vừa nói)

Ngày 18/12/2026. Chỉ là ghi chú nghiên cứu, **chưa có kế hoạch, chưa code**. Nguồn: tài liệu chính thức của Google (trang Duplex, trang model, Live Interactions API, blog ra mắt 16/12/2026). Những gì chưa kiểm chứng được ghi rõ ở cuối.

## Nó khác Live hiện tại ở đâu

| | Live hiện tại (3.8 Live, Live 1) | Live Duplex 1 (`gemini-live-duplex-1`) |
|---|---|---|
| Kiểu nói chuyện | Theo lượt: anh nói → im → Lym nói; anh nói chen thì Lym bị cắt (`interrupted`) | Song công: ba luồng chạy cùng lúc trên một dòng thời gian: **hình của anh, tiếng của anh, tiếng của Lym** |
| Chen ngang | App nhận sự kiện bị cắt, xoá hàng đợi tiếng | Model tự nhường giữa câu khi anh sửa thật; "ừ", "ờ" (đệm) thì không cắt. **Không có** sự kiện `interrupted` |
| Hình ảnh | App tự chụp từng ảnh, gửi khi cần (2.3e/2.3g) | Luồng hình liên tục, tối đa **1 khung/giây**; model tự để ý, có thể tự lên tiếng khi thấy gì đó |
| Đường kết nối | `BidiGenerateContent` (SDK `ai.live.connect`) | **Chỉ** Live Interactions API (WebRTC hoặc WebSocket mới). Không chạy trên đường cũ |
| Gõ chữ giữa phiên | Được | **Không** (chỉ tiếng và hình) |
| Ngôn ngữ | Live 1: hơn 70 ngôn ngữ | "Tối ưu cho tiếng Anh", ngôn ngữ khác "có thể kém hơn". Tiếng Việt không được nhắc |
| Suy nghĩ | Live 1: `minimal` mặc định | `low`, `medium` (mặc định), `high`; `minimal` bị từ chối. Một model nền chạy công cụ, tìm Google song song để giọng không bị im |

## Cách gửi và nhận

### Tạo phiên (ở tiến trình chính, giữ key)

1. `POST https://generativelanguage.googleapis.com/v1beta/interactions` với `model: "gemini-live-duplex-1"`, `store: false` (bắt buộc), `system_instruction`, `tools`, `generation_config` (`thinking_level`, `speech_config: { voice, language }`). Trả về `id`.
2. Xin token riêng cho phiên: `POST .../interactions/{id}/auth_tokens` → `auth_token` (mặc định sống 30 phút, tối đa 20 giờ).
3. Chỉ đưa `{ interactionId, authToken }` sang giao diện. Key không rời tiến trình chính.

SDK: `@google/genai` **≥ 3.11.0** (app đang dùng **3.7.0**, phải nâng cấp, tức là đổi thư viện, cần anh đồng ý). Hàm: `ai.interactions.create`, `ai.interactions.authTokens.create`, `ai.interactions.connect(id, { transport })`.

### Cách A: WebSocket `wss://generativelanguage.googleapis.com/v1beta/interactions/live`

- **Tiếng vào:** `{ "event_type": "input.audio.append", "data": "<base64>" }`, PCM 16 kHz, 16-bit, mono, mỗi gói khoảng 100 ms (3.200 byte).
  - **Phải gửi liên tục, không được ngắt.** Lúc im, tắt mic hay đang chạy công cụ thì vẫn gửi gói toàn số 0 mỗi 100–500 ms. Dừng gửi thì model đứng; im 60 giây thì phiên tự đóng (`session_idle_timeout`).
- **Hình vào:** `{ "event_type": "input.video.append", "mime_type": "image/jpeg", "data": "<base64>" }`, tối đa 1 khung/giây (nhanh hơn thì bị bỏ âm thầm). Chia sẻ màn hình: cạnh dài tối đa 1280 px, JPEG chất lượng 0,8.
- **Nhận về:**
  - `output.audio.append`: tiếng Lym, PCM 24 kHz.
  - `output.transcript.delta`: chữ ghi lại, có `source` là `"user"` hay `"model"`, có bản nháp (`interim`) và bản chốt (`final`).
  - `function_call`: model gọi công cụ, app trả lời bằng `function_result`.
  - `interaction.status_update`: trạng thái, kèm số giây đã dùng khoảng 15 giây một lần.
  - `interaction.requires_reconnection`: phải nối lại cùng `id`. Kết nối tự ngắt định kỳ, tối đa khoảng 60 phút một chặng.

### Cách B: WebRTC (Google khuyên dùng)

- Giao diện mở mic bằng `getUserMedia` (bật khử vọng `echoCancellation`), mở màn hình bằng `getDisplayMedia`. SDK (`InteractionWebRTCTransport`) tự trao đổi SDP với `POST .../interactions/{id}:webrtc`.
- Tiếng đi bằng track Opus; **màn hình gắn thẳng thành track video** (Google khuyên vậy thay vì gửi JPEG). Kênh dữ liệu `"events"` chỉ dùng cho JSON: kết quả công cụ, kết thúc phiên.
- Muốn ngừng gửi màn hình thì **dừng** track, không chỉ tắt: tắt thì vẫn gửi khung đen 1 khung/giây và vẫn tính tiền phần hình.
- Electron: `getDisplayMedia` cần `setDisplayMediaRequestHandler` ở tiến trình chính (cần kiểm lại theo tài liệu Electron).

## Lưu ý khi đưa vào app

- **Khử vọng là bắt buộc** khi dùng loa ngoài. Nếu không, tiếng Lym lọt vào mic và bị coi là anh nói.
- **Hàng đợi phát tiếng phải nông (khoảng 250 ms).** Tiếng ra nhanh hơn thời gian thực 2–3 giây; đệm sâu thì anh chen ngang xong vẫn nghe Lym nói tiếp vài giây.
- **Không tự cắt tiếng theo VAD của app.** Để model tự nhường.
- Có thể chỉnh độ hay "ừ à" và độ hay chen bằng dòng trong `system_instruction`: "Model backchannel frequency: LOW/HIGH", "Model interruption frequency: LOW/HIGH" (chỉ là gợi ý mềm).
- Không gõ chữ giữa phiên được, nên câu gõ trong Live và "nhắc ngữ cảnh" kiểu 2.3e (đưa ảnh vào ngữ cảnh bằng chữ) không dùng được.
- Đổi `system_instruction` giữa phiên bị từ chối. Khi nối lại cũng phải dùng cùng phiên.
- Công cụ: tự định nghĩa hàm và Google Search; nên chạy dưới 15–20 giây. Anh chen ngang thì công cụ vẫn chạy tiếp, nên app phải tự bỏ kết quả đã cũ.

## Hạn mức và giá

- **Gói miễn phí:** 1 phiên cùng lúc, **5 phiên/ngày**, 5 phiên/phút. Rất ít để dùng hằng ngày.
- **Trả phí:** 0,09 USD/phút chỉ tiếng; **0,105 USD/phút có hình 1 khung/giây** (tính theo giây; lúc im vẫn tính). Thêm tiền token suy nghĩ.
- Google ghi rõ: không dành cho kiểu bật suốt ngày (chế độ chờ 0,02 USD/phút "sắp có").

## Đánh giá cho Lym

- **Hợp ý tưởng "Lym ngồi cạnh xem cùng anh":** hình màn hình chạy liên tục, Lym tự để ý và tự lên tiếng, nghe "ừ, ờ" không bị ngắt.
- **Rào cản lớn:**
  1. Tiếng Việt chưa được hứa hỗ trợ tốt.
  2. Gói miễn phí chỉ 5 phiên/ngày.
  3. Phải nâng `@google/genai` từ 3.7.0 lên ≥ 3.11.0 và viết đường kết nối mới (Live Interactions), không dùng lại được `liveService` hiện có.
  4. Không gõ chữ giữa phiên, không có sự kiện bị cắt, nên các phần 2.3e, 2.3f, 2.3g cho Live phải làm lại riêng.
- **Gợi ý:** thử một bản nhỏ tách riêng (script, không đụng app) nói tiếng Việt vài câu với màn hình, xem chất lượng tiếng Việt trước khi quyết có làm hay không. Tốn 1 trong 5 phiên/ngày.

## Chưa kiểm chứng được

- JSON đầy đủ của tin thiết lập và của các sự kiện trả về (tài liệu chỉ có tên trường).
- Tên trường trả về của lệnh WebRTC (tóm tắt ghi `answer_sdp`).
- Độ phân giải, tốc độ khung cho track màn hình qua WebRTC.
- Cỡ ngữ cảnh tính bằng token.
- Tiếng Việt chạy thế nào.

## Nguồn

- [Full-duplex audio and video with Gemini Live Duplex 1](https://aistudio.google.com/docs/live-api/duplex)
- [Gemini Live Duplex 1 (trang model)](https://aistudio.google.com/docs/models/gemini-live-duplex-1)
- [Live Interactions API](https://aistudio.google.com/docs/live-api/live-interactions)
- [Blog ra mắt Gemini Live 1 và Live Duplex 1](https://blog.google/innovation-and-ai/models-and-research/gemini-models/gemini-live-duplex-1/)
- [Gemini Live 1 (trang model)](https://aistudio.google.com/docs/models/gemini-live-1)
