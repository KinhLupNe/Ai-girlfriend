# Yuiism: hướng dẫn cho Claude

Dự án **Yuiism** (đổi tên từ "Lym Companion" ngày 18/12/2026, lấy cảm hứng từ Yui của Sword Art Online): hành trình biến một cô gái ảo thành hiện thực. App bạn gái ảo trên desktop (Electron 45). Nhân vật mặc định vẫn tên **Lym**. Nhân vật VRM, giọng nói hai chiều, trí nhớ, tâm trạng, công cụ điều khiển máy. Người dùng nói tiếng Việt.

## Đọc trước tiên

1. **`docs/ROADMAP.md`**: kế hoạch tổng. Mục "Đang làm" cho biết tính năng nào đang dở, ở nhánh nào, còn task nào.
2. **`docs/bo-nao/KE-HOACH-TONG.md`**: kế hoạch tổng của bộ não, trọng tâm dự án. Cho biết đang ở giai đoạn nào, bước kế là gì.
3. Thiết kế và kế hoạch của tính năng đang làm, theo link trong hai file trên.
4. Sổ tiến độ ở `.superpowers/sdd/<tên kế hoạch>/progress.md`, nếu có. Task có dòng `Task N: complete` là đã xong, đừng làm lại. Kiểm tra thêm bằng `git log`.

## Quy trình mỗi tính năng

1. **Thiết kế** → `docs/superpowers/specs/YYYY-MM-DD-<tên>-design.md`. Gồm: vì sao, mục tiêu, không làm gì, phản mục tiêu, ràng buộc, quyết định.
2. **Kế hoạch** → `docs/superpowers/plans/YYYY-MM-DD-<tên>.md`. Chia task, mỗi task có test viết trước.
3. **Làm** trên nhánh riêng `feat/<tên>`, không làm thẳng trên `main`. Viết test trước, xem nó hỏng, rồi mới code. Commit sau mỗi task.
4. **Rà soát toàn nhánh** bằng một agent riêng. Sửa lỗi nghiêm trọng và quan trọng, kèm test.
5. **Báo cáo hoàn thành** → `docs/bao-cao/YYYY-MM-DD-<mã chặng>-<tên>.md` (mã chặng theo ROADMAP, ví dụ `2.2H`), theo mẫu `docs/bao-cao/_MAU.md`.
6. **Cập nhật** `docs/ROADMAP.md` (trạng thái, link báo cáo, mục "Đang làm") và `docs/HUONG_DAN_TEST.md`.
7. **Merge vào `main` và push chỉ khi anh đồng ý rõ ràng.**

**Trước khi bắt đầu một giai đoạn mới: luôn viết kế hoạch trước, anh duyệt rồi mới làm** (anh chốt 08/12/2026). Kế hoạch phải dựa trên tài liệu nghiên cứu trong dự án (`docs/bo-nao/00-kien-truc/`, `docs/bo-nao/01-nghien-cuu/`) và code sẵn có: đọc code liên quan trước khi viết, ghi rõ dựa vào bài nào, dùng lại phần nào, sửa file nào. Chưa được duyệt thì không viết code.

**Riêng bộ não Lym** (trọng tâm dự án): thiết kế, kế hoạch, báo cáo đặt trong `docs/bo-nao/<khối>/thiet-ke|ke-hoach|bao-cao/` thay cho các thư mục ở bước 1, 2, 5. Mỗi khi xong hoặc đổi một bước, cập nhật cả `docs/bo-nao/KE-HOACH-TONG.md`. **Xong mỗi giai đoạn bộ não thì viết thêm bản tóm tắt dễ đọc cho anh** ở `docs/bo-nao/tom-tat/GD<số>-<tên>.md`, bằng lời thường: Lym giờ làm được gì, ví dụ cụ thể, còn thiếu gì. Mẫu: `tom-tat/GD1-lym-la-ai.md`.

Khi bắt đầu, xong hoặc đổi hướng một tính năng thì cập nhật ROADMAP ngay. Đừng đợi tới cuối.

## Quy tắc

- **Luôn trả lời anh bằng tiếng Việt.** Xưng hô trong app: Lym xưng "em", gọi người dùng là "anh".
- **Không in API key** hay bí mật nào. `data/config.json` chứa key thật, không in nội dung file này.
- **Dữ liệu chat và trí nhớ thật của anh** (`data/characters/…`): chỉ in số lượng, độ dài, cấu trúc. Không in nội dung.
- **Không gửi email** hay thông tin cá nhân của anh ra dịch vụ ngoài.
- **Không thêm thư viện** khi chưa hỏi.
- **Tiết kiệm lượt gọi model.** Anh dùng gói Gemini miễn phí, và chính hạn mức đó anh dùng để chat với Lym mỗi ngày. Bài đo bằng model thật chỉ chạy vài câu để kiểm (ví dụ `--turns 3 --no-judge`), thấy ổn thì dừng. Không tự chạy cả bài 30 lượt hay cả bộ thăm dò; muốn chạy lớn thì hỏi anh trước và nói rõ tốn bao nhiêu lượt. Gặp lỗi 429 (hết hạn mức) thì dừng ngay.

## Kỹ thuật

| Việc | Lệnh / chỗ |
|---|---|
| Chạy app | `start.bat` (chạy Electron từ source) |
| Test | `npm test` (`node --test tests/`). Không gọi mạng, không ghi vào `data/` |
| Build giao diện | `npm run build` (Vite) |
| Đánh giá bằng model thật (tốn lượt gọi, xem quy tắc tiết kiệm ở trên) | `npm run eval:goodbye`, `npm run eval:persona -- --model gemini-3.1-flash-lite` |
| Log | `data/logs/app.log` (giờ UTC), `data/logs/metrics.jsonl` |

- **Mã nguồn:**
  - `electron/services/*.cjs`: dịch vụ, CommonJS.
  - `electron/main.cjs`: IPC.
  - `src/`: giao diện, ESM, build bằng Vite.
  - `settings.html`: cửa sổ Cài đặt.
- **Gói Gemini miễn phí:**
  - `gemini-3.5-flash-lite` (chat chính) và `gemini-3.1-flash-lite` (dự phòng và trí nhớ): mỗi model 15 lượt/phút, 500 lượt/ngày, reset lúc 0h giờ Mỹ.
  - Gemma 4 nhiều lượt hơn nhưng hay báo 503.
  - 3.1 Flash Lite phải gửi `reasoning_effort: 'none'`, nếu không sẽ treo.
- **Kiểm tra giao diện không cần mở app:** dùng bản giả lập phục vụ `dist/`, giả `window.yuiismAPI` (xem báo cáo 2.3b).
- **File Windows dùng CRLF.** Script vá file phải giữ nguyên kiểu xuống dòng. Sửa regex thì dùng công cụ Edit, vì heredoc làm lệch dấu `\`.
