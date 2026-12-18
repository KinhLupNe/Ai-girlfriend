# 2.3h: Live Duplex, Lym vừa nghe vừa xem vừa nói

Ngày 18/12/2026. Anh muốn thêm Gemini Live Duplex 1 và báo đã thử tiếng Việt chạy ổn. **Anh duyệt 18/12** (trả lời 3 câu hỏi mở, xem cuối file).

Nghiên cứu nền: [`2026-12-18-nghien-cuu-gemini-live-duplex.md`](2026-12-18-nghien-cuu-gemini-live-duplex.md).

## Vì sao

Live hiện tại (3.8 Live, Live 1) chạy theo lượt:
- anh nói xong, im, Lym mới nói;
- anh chen thì Lym bị cắt ngang;
- Lym chỉ thấy màn hình khi app chụp một ảnh gửi kèm câu (2.3e/2.3g).

`gemini-live-duplex-1` chạy song công. Ba luồng đi liền trên một dòng thời gian: hình màn hình của anh, tiếng của anh, tiếng của Lym. Nhờ vậy:
- Lym nghe "ừ, ờ" mà không bị ngắt; anh sửa thật thì Lym tự dừng giữa câu;
- Lym nhìn màn hình liên tục và có thể tự lên tiếng khi thấy gì đó.

Đúng ý "Lym ngồi cạnh xem cùng anh".

## Mục tiêu

1. **Nút riêng** (anh chốt 18/12): thanh nổi có nút **DUPLEX** cạnh nút LIVE. Bấm là mở phiên song công, bấm lại là tắt. Nút LIVE và ô "Model Live" giữ nguyên. Hai nút không bật cùng lúc: bật cái này thì tắt cái kia.
2. **Tiếng hai chiều liên tục:**
   - mic gửi liên tục, kể cả lúc im (gửi tiếng câm);
   - tiếng Lym phát ra ngay, hàng đợi nông nên anh chen vào thì Lym dừng nhanh.
3. **Màn hình liên tục khi bật con mắt:** gửi 1 khung/giây; tắt con mắt thì ngừng hẳn luồng hình.
4. **Giữ những gì Live đang có:**
   - lời thoại lưu vào đoạn chat;
   - trí nhớ, tâm trạng, chấm câu;
   - công cụ (nhạc, web, tin nhắn): **chưa có ở bản đầu**, xem Q11;
   - thẻ hỗ trợ khi có dấu hiệu tự hại;
   - cửa sổ luồng xử lý;
   - nhép miệng nhân vật;
   - phụ đề trên HUD.
5. **Tự nối lại** khi Google báo cần nối lại (`interaction.requires_reconnection`), không mất mạch chuyện.
6. **Không đổi thư viện.** `@google/genai` 3.7.0 đang dùng đã có `ai.interactions.create/connect` qua WebSocket ở Node (đã đọc code SDK).

## Không làm

- Không dùng WebRTC. Chạy WebSocket ở **tiến trình chính** (Node), gửi key bằng header `x-goog-api-key`: key không ra khỏi tiến trình chính và dùng lại được đường âm thanh, IPC sẵn có.
- Không dùng giọng lai (Fish, MiniMax, VieNeu đọc lại chữ của Live). Song công cần giọng gốc của model.
- Không dùng lớp tự quyết 2.3g cho Duplex: model tự nhìn luồng hình.
- Không gõ chữ giữa phiên (Duplex không nhận).
- Không làm camera.
- Không đổi Live 3.8 / Live 1.

## Phản mục tiêu (dấu hiệu làm sai)

- Lym im hoặc phiên tự đóng sau khoảng 60 giây vì app ngừng gửi tiếng lúc anh im.
- Anh chen vào mà Lym vẫn nói tiếp vài giây (hàng đợi phát quá sâu).
- Tiếng Lym lọt vào mic thành "anh nói" (không khử vọng).
- Câu "ừ", "ờ" bị lưu thành từng lượt riêng làm rác lịch sử, hoặc mỗi câu đệm tốn một lượt chấm câu của 3.1 Flash Lite.
- Bật Duplex làm hỏng Live 3.8 / Live 1 hay chế độ thường.
- Key lộ ra giao diện hay log.

## Ràng buộc

**Hạn mức và giá:**
- Gói miễn phí: **1 phiên cùng lúc, 5 phiên/ngày**, 5 phiên/phút. Chưa rõ nối lại có tính thêm phiên không; tài liệu GitHub còn ghi cần gói trả phí.
- Có hình thì 0,105 USD/phút, tính cả lúc im.

**Âm thanh:**
- Tiếng vào: PCM 16 kHz, 16-bit, mono, gói khoảng 100 ms (`input.audio.append`), **không được ngắt**.
- Tiếng ra: PCM 24 kHz (`output.audio.append`).

**Hình:** `input.video.append`, JPEG, tối đa 1 khung/giây (nhanh hơn bị bỏ), cạnh dài ≤ 1280 px, chất lượng 0,8.

**Không có:**
- sự kiện `output.interrupted`;
- gõ chữ giữa phiên;
- đổi `system_instruction` giữa phiên;
- `thinking_level: minimal` (chỉ `low` / `medium` / `high`).

**Phiên:**
- Tạo phiên: `store: false` bắt buộc.
- Nối lại bằng `interaction.connect` với cùng `id`, không gửi lại cấu hình.
- Im 60 giây (ngừng gửi tiếng) thì phiên đóng.

**Có khách (2.2L):** Live đã bị chặn khi có khách (`audienceState.liveConnectBlock`). Giữ nguyên.

**Chưa chắc**, phải đo ở Task 1 trước khi code:
- JSON đầy đủ của các sự kiện;
- `input` với `input_mode: "silent"` để nạp lịch sử;
- cách đặt giọng, ngôn ngữ (`speech_config: { voice, language }`);
- tên giọng tiếng Việt hợp;
- gói miễn phí có mở phiên được không.

## Quyết định

| # | Quyết định | Lý do |
|---|---|---|
| Q1 | Dịch vụ mới `electron/services/liveDuplexService.cjs`, **cùng giao diện** với `liveService` (connect, disconnect, sendAudio, getStatus, configureCallbacks, cùng loại sự kiện phát ra giao diện). IPC riêng `duplex:*`; nút DUPLEX riêng trên thanh nổi | Giao diện, HUD, nhép miệng, lưu lời thoại dùng lại gần như nguyên |
| Q2 | Giao thức thuần (tạo tham số phiên, đổi công cụ, đọc sự kiện, gom lời thoại thành lượt) tách ra `electron/services/duplexProtocol.cjs` | Test không cần mạng |
| Q3 | Lịch sử 8 tin gần nhất nạp lúc tạo phiên bằng `input` dạng bước (`user_input` / `model_output`) + `input_mode: "silent"` | Task 1 đã xác nhận chạy (Lym nhớ "phở bò") |
| Q4 | **Giữ tiếng liên tục ở tiến trình chính:** quá 200 ms không có gói mic thì tự gửi gói câm 100 ms. Giao diện tắt cổng VAD (`vadGateEnabled: false`) khi ở Duplex | Mic tắt, tạm dừng hay giao diện khựng vẫn không làm phiên đứng |
| Q5 | **Gom lời thoại thành lượt để lưu:** chỉ dùng bản chốt (`final`). Lời của anh, rồi lời của Lym tới khi anh nói tiếp, gộp thành một cặp. Câu của anh dưới 3 từ mà Lym không đáp (câu đệm) thì không lưu riêng, nối vào lượt kế. Chấm câu (3.1 Flash Lite) chỉ chạy với câu của anh từ 4 từ, tối đa 1 lần mỗi 20 giây | Không rác lịch sử, không đốt hạn mức chat |
| Q6 | **Hàng đợi phát nông:** giữ tối đa khoảng 300 ms tiếng chờ phát, dư thì dồn khoảng trống, không đệm sâu. Không cắt tiếng theo VAD của app | Theo hướng dẫn Google; model tự nhường |
| Q7 | **Màn hình** (luồng hình là tuỳ chọn, tiếng mới bắt buộc): con mắt bật thì tiến trình chính chụp theo nhịp chỉnh được trong Cài đặt (1 khung/giây mặc định, hoặc 1 khung/2 giây), cạnh dài 1280 px, JPEG chất lượng 80, gửi `input.video.append`. Con mắt tắt hay Live tắt thì dừng ngay. Có khách thì dừng | "Ngồi cạnh xem cùng"; tắt mắt thì không tính tiền hình |
| Q8 | **Giọng:** Cài đặt có thẻ "Live Duplex" với ô "Giọng Duplex": danh sách 40 giọng tiếng Việt lấy từ API (`GET /v1beta/voices?type=prebuilt`, lọc `vi-VN`), có ô gõ tay. Mặc định `vi-vn-assistant-8`, ngôn ngữ `vi-VN`. `speech_config` gửi dạng mảng `[{ voice, language }]` | Task 1: giọng này nghe tự nhiên; dạng phẳng bị từ chối |
| Q9 | Suy nghĩ: mặc định `low` (nhanh), Cài đặt chọn được `low` / `medium` / `high` | `minimal` bị từ chối; `low` ít trễ nhất; `medium` không giúp gọi công cụ (Task 1) |
| Q10 | **Câu gõ khi đang Duplex:** ô chat báo "Live Duplex chỉ nghe giọng nói" và không gửi | Duplex không nhận chữ; trả lời bằng chế độ thường sẽ chồng tiếng |
| Q11 | **Công cụ: bản đầu không có.** Task 1 (3 phiên) cho thấy Duplex qua WebSocket không gọi công cụ lần nào: Lym bịa kết quả hoặc hứa "chờ em" rồi im. Không khai báo công cụ; `system_instruction` dặn Lym ở chế độ này chỉ trò chuyện, xem cùng, việc trên máy thì bảo anh dùng LIVE. Đường đổi công cụ (`toDuplexTools`) vẫn viết sẵn, có test, tắt bằng cờ, để bật khi Google sửa | Không để Lym hứa rồi im |
| Q12 | **Lỗi hạn mức (429) hay gói miễn phí không mở được:** báo bằng lời dễ hiểu, gợi ý chuyển về Live 1. Không tự thử lại nhiều lần | Chỉ có 5 phiên/ngày |

## Anh đã chốt (18/12/2026)

1. Đồng ý chạy Task 1 (đo giao thức thật, 2–3 trong 5 phiên/ngày).
2. Câu gõ khi đang Duplex: chặn và báo (Q10).
3. Nhịp gửi màn hình: cho chỉnh trong Cài đặt (1 khung/giây hoặc 1 khung/2 giây), mặc định 1 khung/giây.
4. Hỏi thêm: tắt con mắt thì Duplex vẫn chạy song công bằng tiếng (luồng hình là tuỳ chọn). Task 1 đo cả phiên có hình lẫn không hình.
