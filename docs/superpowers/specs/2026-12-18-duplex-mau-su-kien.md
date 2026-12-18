# 2.3h Task 1: kết quả đo Gemini Live Duplex 1 thật

Ngày 18/12/2026. Script: `scripts/probe-live-duplex.cjs`. SDK `@google/genai` 3.7.0, WebSocket ở Node, key gửi bằng header (không in, không ghi ra file).

Đã dùng **3 phiên** (2 lần tạo phiên khác bị từ chối ngay vì sai tham số, không mở phiên).

## Ba phiên đã chạy

| Phiên | Gửi gì | Kết quả |
|---|---|---|
| 1 | Tiếng câm liên tục + ảnh thử (chữ "MÃ SỐ 4729", hình tròn đỏ, dòng "Bài viết: Cách nấu phở bò ngon") 1 khung/giây | Tiếng đầu sau **3,9 s**. Lym chào rồi tả đúng cả ba thứ trên ảnh, bằng tiếng Việt |
| 2 | Không hình, công cụ giả `xem_gio`, lịch sử im lặng | Lym chào, nói "để em xem mấy giờ rồi nha", **không gọi công cụ**. Không có hình vẫn chạy bình thường |
| 3 | Như phiên 2, thêm câu hỏi thật bằng giọng (VieNeu đọc "Em ơi, bây giờ là mấy giờ rồi? Với lại em có nhớ anh thích ăn món gì không?", gửi như mic) | Google ghi đúng từng chữ câu hỏi. Lym **nhớ "phở bò" từ lịch sử im lặng**. Lym **không gọi công cụ, tự bịa giờ** ("bốn giờ mười tám phút chiều", giờ thật 14:31) |

## Đã chắc

**Tạo phiên:** `ai.interactions.create(params, { api_version: 'v1beta' })`:

```js
{
  model: 'gemini-live-duplex-1',
  store: false,
  system_instruction: '…',
  generation_config: {
    thinking_level: 'low',
    speech_config: [{ voice: 'vi-vn-assistant-8', language: 'vi-VN' }]
  },
  tools: [{ type: 'function', name, description, parameters }],
  // lịch sử im lặng, dạng bước (step_list):
  input: [
    { type: 'user_input', content: [{ type: 'text', text: '…' }] },
    { type: 'model_output', content: [{ type: 'text', text: '…' }] }
  ],
  input_mode: 'silent'
}
```

- `speech_config: { voice, language }` (dạng phẳng như tài liệu ghi) bị **từ chối** (400 "Unknown parameter 'voice'"). Phải là mảng, hoặc `{ speakers: [...] }`. Server trả lại dạng `{ speakers: [...] }`.
- Lịch sử dạng lượt (`role: user/model`) bị **từ chối** ("use step_list input format instead of turn_list").

**Nối:** `ai.interactions.connect(id, { transport: 'websocket', api_version: 'v1beta' })` → sự kiện `interaction.connected` sau khoảng 0,5 s.

**Giọng:** có **40 giọng tiếng Việt** (`language_code: "vi-VN"`, lấy bằng `GET /v1beta/voices?type=prebuilt`, tổng 2.150 giọng). Giọng nữ trẻ:
- `vi-vn-assistant-8` (24 tuổi, giọng trò chuyện) — đã dùng, nghe tự nhiên;
- `vi-vn-csagent-4` (24 tuổi);
- `vi-vn-tutor-5`, `vi-vn-tutor-8` (22 tuổi).

Giọng `fola` (tài liệu ghi mặc định) không có trong danh sách. Có `aoede`, `zephyr`, `puck`.

**Mẫu sự kiện nhận về** (dữ liệu dài đã bỏ):

| Sự kiện | Hình |
|---|---|
| `interaction.connected` | `{}` |
| `output.audio.start` | `{ stream_id: "out_0", mime_type: "audio/pcm;rate=24000" }` |
| `output.audio.append` | `{ stream_id, data }`, mỗi gói 1.920 byte = 40 ms |
| `output.audio.stop` | `{ stream_id }` |
| `output.transcript.start` | `{ transcript_id: "tr_1", source: "model" \| "user", stream_id? }` |
| `output.transcript.delta` | `{ transcript_id, text: " Chào", transcription_type: "final" }` (**không có `source`**: phải nhớ theo `transcript_id` từ `start`) |
| `output.transcript.stop` | `{ transcript_id }` |
| `interaction.status_update` | `{ interaction_id, status: "in_progress" \| "idle", usage? }`. `in_progress` khi Lym bắt đầu nói, `idle` khi nói xong; khoảng 15 s một lần có `usage: { total_audio_seconds, total_audio_video_seconds }` |
| `interaction.completed` | `{ usage }`, sau `session.complete()` khoảng 0,5–2 s |
| `step.start` / `step.delta` / `step.stop` | Google báo lại ảnh đã nhận (`delta: { type: "image", mime_type, data }`). Bỏ qua |

**Lưu ý khi gom lượt:** phiên 1 không có tiếng nói thật mà vẫn có một mẩu chữ `source: "user"` là "Chào". Đây là nhận nhầm tiếng câm, phải lọc (luật Q5: câu của anh dưới 3 từ mà Lym không đáp thì bỏ).

**Hình là tuỳ chọn:** phiên 2 và 3 không gửi hình vẫn chạy bình thường, `usage` chỉ có `total_audio_seconds`.

## Chưa chắc

- **Gọi công cụ:** trong 2 phiên có công cụ, model không gọi lần nào, và không có sự kiện `function_call` hay `step.start` kiểu `function_call` nào. Có thể do `thinking_level: low` (model nền chạy công cụ có thể cần `medium`, là mức mặc định), hoặc do cách khai báo. Cần **1 phiên nữa** với `medium` để biết.
- Nối lại (`interaction.requires_reconnection`): chưa gặp trong phiên ngắn.
- Lỗi 429 trông thế nào.

## Ảnh hưởng tới thiết kế

- **Q3 đổi:** lịch sử 8 tin gần nhất nạp bằng `input` dạng bước + `input_mode: "silent"` (đã chạy), không nhét vào `system_instruction`.
- **Q8 chốt:** giọng mặc định `vi-vn-assistant-8`, ngôn ngữ `vi-VN`. Cài đặt có danh sách 40 giọng tiếng Việt lấy từ API.
- **Q9:** chờ phiên đo công cụ. Nếu công cụ chỉ chạy ở `medium` thì mặc định `medium`, chấp nhận chậm hơn một chút.
- **Công cụ (Q11):** chưa chắc chạy được. Nếu phiên đo tiếp vẫn không gọi, thì bản đầu Duplex **không có công cụ** (nhạc, web, tin nhắn), báo anh trước.
