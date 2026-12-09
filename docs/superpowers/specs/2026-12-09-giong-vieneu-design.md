# Thiết kế ngắn: giọng VieNeu-TTS (Trúc Ly) thay Edge TTS (chặng 2.1c)

Ngày: 09/12/2026 · Nhánh: `feat/vieneu-tts` · Anh đã chốt hướng, bước nhỏ nên không viết kế hoạch riêng.

## Vì sao
- MiniMax hết credit nên app đọc bằng Edge TTS. Edge mất khoảng 5 giây mới ra tiếng, hay treo khi chỉnh giọng (ROADMAP 2.1c). Anh gọi chung phần giọng chậm này là "XTTS"; trong code không có XTTS, chỉ có MiniMax và Edge.
- VieNeu-TTS đã cài sẵn ở `D:\My gf\VieNeu-TTS` (phiên 08/12). Đo trên GTX 1650: câu 35 từ ra trong 2–3 giây, giọng Trúc Ly 2,1 giây. Anh chọn giọng **Trúc Ly**.

## Mục tiêu
- Nguồn giọng mặc định là **VieNeu, giọng Trúc Ly**. Cấu hình cũ (đang để `minimax` hay `edge`) tự chuyển sang `vieneu` một lần.
- MiniMax vẫn chọn được trong Cài đặt. Dự phòng hai chiều: VieNeu lỗi → MiniMax (nếu có key, chưa bị tạm bỏ vì hết tiền); MiniMax lỗi → VieNeu.
- Bỏ hẳn Edge khỏi đường đọc và khỏi Cài đặt (anh: "không dùng của Edge nữa").
- Giữ nguyên giao diện kết quả `{ ok, mime, base64, provider }` mà `audioQueue`, nhép miệng và tách câu theo tin đang dùng.

## Không làm
- Không đóng VieNeu vào bộ cài (để sau: bộ cài hỏi người dùng có cài thêm không).
- Không dùng server streaming có sẵn của VieNeu (`apps/openai_speech.py`): trên GTX 1650 nó mất 20 giây cho câu 35 từ, còn `infer` cả câu chỉ 2–3 giây.
- Không thêm gói npm hay gói Python. Server dùng thư viện chuẩn Python và môi trường `.venv` có sẵn của VieNeu.
- Chưa gỡ gói `msedge-tts` khỏi `package.json` (sửa lockfile để sau).

## Quyết định
- **Server nhỏ riêng** `tools/vieneu/server.py`: nạp model một lần, chỉ nghe `127.0.0.1`, `POST /tts {text, voice}` trả WAV 16-bit, `GET /health`. Khoá một lượt tạo một lúc (GPU).
- **App tự bật server** khi mở (nếu đang dùng VieNeu hoặc bật dự phòng) và tắt khi thoát. Nếu server đã chạy sẵn ở cổng đó thì dùng luôn. Câu đầu tiên chờ server nạp xong (khoảng 20 giây), không bỏ câu.
- Chạy bằng `<VieNeu>/.venv/Scripts/python.exe` trực tiếp (tắt được gọn, không qua `uv`). Không có `.venv` thì dùng `uv run`.
- Cấu hình mới: `vieneuDir` (mặc định `../VieNeu-TTS` cạnh thư mục app), `vieneuVoice` (`Trúc Ly`), `vieneuPort` (`8765`).
- Phần thuần có test viết trước: chọn thứ tự nguồn giọng, dựng lệnh chạy server, chuẩn hoá và chuyển cấu hình cũ.

## Rủi ro
- Máy không có thư mục VieNeu: VieNeu báo lỗi, dự phòng sang MiniMax nếu có key; không có thì im lặng như khi Edge hỏng.
- Server và nhận giọng nói cùng dùng GPU 4 GB: nếu thiếu bộ nhớ, server báo lỗi trong log `vieneu`.
