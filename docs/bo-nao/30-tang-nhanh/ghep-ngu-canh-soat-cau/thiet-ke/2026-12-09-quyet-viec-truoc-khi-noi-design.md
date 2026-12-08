# Quyết việc trước khi nói (2.2M, khối K8, ý số 8): thiết kế

> ✅ Đã làm, đã merge và push 09/12/2026 ([báo cáo](../bao-cao/2026-12-09-2.2M-quyet-viec.md)). Anh giao ngày 09/12/2026 sau các lần đo trên prompt thật.

## Vì sao

Lym hay nói một đằng làm một nẻo với công cụ:
- Anh nhờ bật nhạc thì Lym trả lời "em đổi rồi nè" nhưng không bật gì. Đây là hứa suông.
- Anh chỉ hỏi giờ thì Lym lại tự đổi bài.

Hiện tại, model chat tự quyết có dùng công cụ hay không. Model nhỏ quyết sai nhiều, nhất là khi cuộc trò chuyện đang xoay quanh nhạc.

Tài liệu kiến trúc có **ý số 8 "Làm gì rồi mới nói gì"**: dùng một bước riêng để quyết hành động, tách khỏi lời nói. Hồi đó ý này bị gạt là "không đáng", vì tính theo hạn mức 500 lượt/ngày thì mỗi câu phải gọi model 2 lần. Nay gói của anh có **Gemini Decision 1**:
- 10.000 lượt/ngày, 200 lượt/phút;
- chuyên trả lời câu hỏi đóng (có/không, chọn một);
- mỗi lần mất khoảng 0,5 giây.

## Số đo làm căn cứ (09/12/2026)

Đo trên 10 lượt chat thật, dùng đúng prompt app đã gửi:

| | Cách hiện tại | Decision chạy song song |
|---|---|---|
| Làm đúng (nhờ thì làm, không nhờ thì không làm) | 7/10 | **10/10** |
| Câu thường: trung vị tới chữ đầu | 3,8 s | 4,3 s (cùng một yêu cầu như hiện tại, chênh lệch là do Google lúc nhanh lúc chậm) |
| Câu nhờ việc | 1,2 s nhưng không làm | 1,7 s và làm thật |

Cũng đã đo việc dùng Decision để **chấm câu**, trên 22 câu mẫu có đáp án:

| | Đúng trạng thái | Đoán thừa tình huống |
|---|---|---|
| 3.1 (hiện tại) | 21/22 | 6 lần |
| Decision | 17/22 | 24 lần, có 1 lần chấm nhầm "khủng hoảng" |

Vì vậy **không** đổi phần chấm câu.

## Mục tiêu

- Mỗi lượt chat, Decision 1 trả lời hai câu: "anh có nhờ làm việc không" và "việc gì" (YouTube/nhạc, web, nhắn tin, không).
- Câu thường **không chậm hơn**: Decision chạy song song với câu trả lời, không bắt Lym đợi.
- Anh nhờ việc mà Lym chưa gọi công cụ thì **bắt gọi đúng công cụ**, không còn hứa suông.
- Anh không nhờ mà Lym định dùng công cụ thì **chặn lại**, Lym chỉ trả lời.
- Cửa sổ luồng ghi rõ Decision quyết gì, chắc bao nhiêu, mất bao lâu.

## Không làm

- Không đổi phần chấm câu (giữ 3.1).
- Không đụng Live. Live có đường riêng, để giai đoạn 5 (V11).
- Không dùng Decision để soát câu trả lời lần này.
- Không thêm thư viện. Gọi thẳng REST.

## Phản mục tiêu

- Câu thường chậm hơn hiện tại một cách đo được.
- Decision lỗi hay chậm làm hỏng hoặc treo lượt chat.
- Lym tự làm việc anh không nhờ, hoặc chặn nhầm việc anh nhờ rõ.

## Cách làm đã cân nhắc

| Cách | Ưu | Nhược | Chọn |
|---|---|---|---|
| A. Decision chạy **trước**, xong mới gọi model chat | Đơn giản | Mọi câu chậm thêm 0,5–0,8 s | |
| **B. Chạy song song**: gọi model chat ngay như hiện tại; khi Decision về thì chỉ can thiệp nếu cần | Câu thường giữ nguyên tốc độ; đo được 10/10 | Phải huỷ và gửi lại khi anh nhờ việc | ✅ |
| C. Không dùng Decision, code tự dò chữ "để em bật" | Không thêm model | Dò chữ dễ sót; không bắt được trường hợp Lym tự đổi bài | |

## Thiết kế (cách B)

1. **Bắt đầu lượt** (`main.cjs`, `ai:chat-stream`): cùng lúc với việc chấm câu, gọi `decisionService.decideAction`. Đầu vào là 4 lượt gần nhất cộng câu của anh, giống đầu vào của chấm câu. Kết quả trả về dạng `{ asks, family, confidence, ms }`, hoặc `null` nếu lỗi.
2. **Model chat chạy ngay như hiện tại**, có đủ công cụ. `streamChatTurn` nhận thêm `actionDecisionPromise`.
3. **Khi Decision về**, nếu `asks = true` (từ 0,5 trở lên) và có `family`:
   - Nếu chưa có chữ nào hiện ra và model chưa gọi công cụ: huỷ yêu cầu đang chạy, gửi lại vòng đó, chỉ kèm công cụ của `family` và `tool_choice: 'required'`.
   - Nếu chữ đã hiện ra mà vòng đó kết thúc không có lệnh công cụ: thêm một vòng, bắt gọi công cụ của `family`.
4. **Nếu `asks = false`** mà model gọi công cụ: không chạy công cụ đó. App trả lại cho model kết quả "anh không nhờ việc này, chỉ trả lời anh thôi" rồi để model trả lời. Chỉ tốn thêm 1 lượt trong trường hợp hiếm.
5. **Decision lỗi hoặc chưa về khi vòng đầu đã xong**: làm như hiện tại, không đợi.
6. **Nhóm công cụ** (`family`):

   | family | Công cụ |
   |---|---|
   | `youtube` | `youtube_action`, `media_control` |
   | `web` | `web_search`, `read_webpage`, `opera_browser` |
   | `message` | `facebook_action`, `zalo_action` |

   `run_powershell` không nằm trong nhóm nào. Model vẫn tự quyết dùng hay không, và lệnh vẫn qua hộp xác nhận như cũ.
7. **Hạn mức:** thêm `gemini-decision-1: { rpm: 200, rpd: 10000 }` vào `DEFAULT_MODEL_LIMITS` để bộ định tuyến đếm lượt.
8. **Cửa sổ luồng:** thêm khối song song "quyết việc", ví dụ "nhờ YouTube · chắc 99% · 0,6 s". Mục diễn biến của khối model chat ghi rõ "Decision: anh nhờ YouTube → huỷ, gửi lại bắt gọi YouTube" hoặc "chặn công cụ: anh không nhờ".
9. **Cài đặt:** công tắc "Quyết việc trước khi nói (Decision 1)", mặc định bật. Tắt thì app chạy như hiện tại.

## Quyết định người làm tự đưa ra (anh xem lại)

- Ngưỡng "có nhờ" là 0,5, theo số đo. Để thành hằng số, sau này chỉnh được.
- Không đưa `run_powershell` vào nhóm nào, vì lệnh máy tính cần anh xác nhận riêng, không nên bị ép gọi.
- Tài liệu đặt ở `30-tang-nhanh/ghep-ngu-canh-soat-cau/`, là thư mục của K7 và K8 trong README bộ não.

## Sửa sau rà soát (09/12/2026)

- Cử chỉ nhân vật (`vrm_action`) không tính là "đã làm việc"; anh nhờ YouTube thì chỉ coi là đã làm khi có công cụ đúng nhóm.
- Vòng bắt gọi thêm mà lỗi thì giữ câu trả lời đã hiện, không làm hỏng lượt.
- Gửi lại sau khi huỷ có đủ bảo vệ như vòng đầu: đếm lượt, cắt sớm khi model im, nhà cung cấp không nhận `required` thì gửi lại để model tự quyết.
- Model đang gửi lệnh công cụ thì không huỷ.
- Decision chỉ gọi khi dùng Gemini (không gửi key OpenRouter sang Google); mỗi lần gọi được đếm vào bộ định tuyến.
- **Quyết định người làm:** Decision chưa về khi vòng đầu đã xong thì đợi tối đa **0,6 giây** (thiết kế ban đầu ghi "không đợi"). Lý do: không đợi thì mất hẳn trường hợp Lym nói "để em bật" mà không bật; chữ đã hiện nên anh không thấy chậm, chỉ câu cuối được đọc muộn tối đa 0,6 giây.
- Chặn công cụ xong thì vòng sau không gửi công cụ; lời nhắc bắt gọi bị bỏ khi đã gọi; Lym hỏi lại (câu kết bằng "?") thì không ép.
