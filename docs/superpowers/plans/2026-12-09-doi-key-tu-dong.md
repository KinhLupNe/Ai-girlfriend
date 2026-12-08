# Đổi key tự động (2.3d): thiết kế ngắn và kế hoạch

> ✅ Đã làm, đã merge và push 09/12/2026 ([báo cáo](../../bao-cao/2026-12-09-2.3d-doi-key-tu-dong.md)). Anh yêu cầu ngày 09/12/2026.

## Anh muốn gì

Có một **danh sách nhiều key Gemini**. App luôn dùng một key, gọi là key đang dùng. Khi key đó lỗi, app **chuyển sang key kế tiếp** trong danh sách và **ghi cứng key mới** vào cài đặt. Từ đó app dùng luôn key mới, tới khi key này lại lỗi thì đổi tiếp. Hết danh sách thì quay về key đầu.

## Điều anh cần biết trước

Hạn mức miễn phí của Google **tính theo dự án (project)**, không tính theo key. Nếu nhiều key cùng nằm trong một dự án, chúng dùng **chung** 500 lượt/ngày, nên đổi key không thêm được lượt nào. Muốn đổi key có ích, mỗi key phải thuộc một dự án khác nhau, hoặc một tài khoản Google khác nhau.

## Khi nào đổi key

| Lỗi | Đổi key? | Vì sao |
|---|---|---|
| 429 hết lượt trong ngày, hoặc 429 quá nhiều lượt trong phút | **Có** | Là giới hạn của key/dự án đó; key khác còn lượt |
| 401 hoặc 403: key sai, key bị khoá | **Có** | Key đó không dùng được nữa |
| 503 quá tải, model im lâu, mất mạng | **Không** | Lỗi phía Google hoặc mạng, đổi key không giúp gì |

## Thiết kế

- **Cài đặt:**
  - `llmApiKeys`: danh sách key. Ô nhập trong Cài đặt, mỗi dòng một key, hiển thị che, chỉ thấy 4 ký tự cuối.
  - `llmApiKey` vẫn là **key đang dùng**. Mọi chỗ trong app vẫn đọc trường này như cũ, nên không phải sửa 14 chỗ dùng key.
- **Dịch vụ `keyRotation.cjs`:**
  - `shouldRotate(errorMessage)`: trả có hoặc không, theo bảng trên.
  - `nextKey(list, current)`: key kế tiếp, quay vòng.
  - `rotate({ cfg, failedKey, reason })`:
    - chỉ đổi nếu key lỗi đúng là key đang dùng, để hai yêu cầu cùng lỗi không đổi hai lần;
    - ghi key mới vào `data/config.json`;
    - xoá trạng thái tạm nghỉ của các model trong bộ định tuyến, vì trạng thái đó gắn với key cũ;
    - ghi log "đổi sang key số 2 (…ab12)", không bao giờ ghi cả key;
    - hiện thông báo nhỏ giữa màn hình.
  - Mỗi key bị đổi đi được ghi giờ đổi. Nếu cả danh sách đều lỗi trong vòng 10 phút thì dừng đổi, báo "tất cả key đều lỗi", tránh đổi vòng vòng mãi.
- **Chỗ gọi `rotate`:** nơi phân loại lỗi model chat (`llmService`), lỗi trí nhớ, chấm câu và Decision (`memoryLlm`, `decisionService`).
- **Thử lại sau khi đổi key:** lượt chat đang hỏng vì 429 hoặc key sai được thử lại **một lần** bằng key mới, nếu chưa có chữ nào hiện ra. Dùng lại cơ chế `withOneRetry`, thêm loại lỗi `key`.
- **Live:** nếu anh không đặt key riêng cho Live thì Live dùng key đang dùng, tự hưởng việc đổi key.
- **Cửa sổ luồng:** mục diễn biến ghi "key số 1 hết lượt (429) → đổi sang key số 2".

## Các task (mỗi task viết test trước)

1. **`keyRotation.cjs`.** Test:
   - phân loại lỗi đúng bảng trên;
   - quay vòng danh sách;
   - không đổi khi key lỗi không phải key đang dùng;
   - dừng khi cả danh sách lỗi trong 10 phút;
   - log chỉ có 4 ký tự cuối của key.
2. **Cấu hình và Cài đặt.**
   - `normalizeConfig` giữ `llmApiKeys`, bỏ dòng trống và key trùng, và cho key đang dùng vào danh sách nếu chưa có.
   - Ô nhập và dòng "Đang dùng key số N" trong Cài đặt.
3. **Nối vào chỗ gọi model**, thử lại một lần sau khi đổi, ghi vào cửa sổ luồng.
4. **Kiểm.** Test, build. Thử thật bằng một key giả hỏng đứng đầu danh sách: app phải đổi sang key thật và trả lời được, tốn 1–2 lượt gọi. Sau đó viết báo cáo, hướng dẫn test, cập nhật ROADMAP.

**Nhánh:** làm trên `feat/quyet-viec`, sau 2.2M.
