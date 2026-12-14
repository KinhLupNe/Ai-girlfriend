# 2.1f: Giọng Fish Audio làm nguồn chính: thiết kế

Ngày: 11/12/2026 · Trạng thái: **chờ anh duyệt** · Kế hoạch: [2026-12-11-giong-fish-audio.md](../plans/2026-12-11-giong-fish-audio.md)

## Vì sao

- Anh đã có tài khoản Fish Audio, trong đó có sẵn giọng clone. Anh nghe thử và thấy hay.
- Fish nhận lời chỉ đạo cách đọc viết tự do trong ngoặc vuông, ví dụ `[dỗi nhưng cố tỏ ra không sao]`. MiniMax chỉ có 19 thẻ cố định.
- Fish có model `s3-pro-free` giá 0 USD, có giới hạn sử dụng hợp lý nhưng không công bố con số. MiniMax đã có lúc hết credit (2.1c).
- Anh chốt thứ tự ngày 11/12: **Fish Audio → MiniMax → VieNeu trên máy**.

## Mục tiêu

1. Thêm Fish vào danh sách nguồn giọng. Anh chọn được Fish làm nguồn chính. Khi bật dự phòng, app tự chuyển: Fish → MiniMax → VieNeu.
2. Ô Cài đặt của Fish **giống MiniMax**:
   - Ô key, nút "Test kết nối Fish".
   - Nút **↻ Tải giọng Fish**: lấy giọng clone của anh và một số giọng tiếng Việt công khai phổ biến.
   - Ô tìm giọng theo tên hoặc dán mã giọng, có nút ▶ nghe thử từng giọng.
   - Ô **đặt tên gợi nhớ** cho giọng, kèm nút 💾 Lưu tên.
   - Ô **chọn model**: `s3-pro-free`, `s3-pro`, `drama-3`, `s2.1-pro`, có ghi giá bên cạnh.
   - Ô tốc độ đọc.
3. Mỗi nhân vật chọn được Fish và mã giọng Fish riêng, giống ô MiniMax hiện có.
4. Live Mode thêm lựa chọn "giọng Fish (tự chuyển MiniMax, VieNeu khi lỗi)", đi đúng đường giọng lai mà MiniMax đang dùng.
5. Thẻ Fish (`[…]`, `<whisper>…</whisper>`, `<stress>…</stress>`) **đi nguyên vẹn tới Fish**. Khi chuyển sang MiniMax hoặc VieNeu thì **xoá thẻ đi**, để hai nguồn kia không đọc thành chữ "sigh".
6. Bộ đếm chi phí đếm phần Fish theo byte UTF-8 và giá của từng model.

## Không làm (để sau)

- **Dạy model chat tự viết thẻ Fish.** Fish không có Auto Tag qua API (đã tra 11/12). Việc này làm sau, gộp với 2.1e. Đợt này chỉ lo cho thẻ không bị hỏng và không bị đọc sai khi chuyển nguồn.
- Đọc liên tục qua WebSocket. Giữ cách gọi từng câu như MiniMax.
- Clone giọng Fish ngay trong app. Anh clone trên web Fish rồi bấm "Tải giọng".
- Tự đổi cấu hình của anh. Sau khi cập nhật, anh tự chọn Fish trong Cài đặt.

## Phản mục tiêu (không được xảy ra)

- Chưa nhập key Fish mà chế độ Thường hoặc Live bị mất tiếng.
- Fish lỗi mà Lym im lặng thay vì chuyển sang MiniMax hoặc VieNeu.
- Key Fish bị in ra log, ra cửa sổ luồng, hay gửi đi đâu khác ngoài `api.fish.audio`.
- MiniMax hoặc VieNeu đọc to các chữ `[sigh]`, `<whisper>`.
- Chữ hiện trên màn hình bị đổi.

## Ràng buộc

- Không thêm thư viện. Dùng `fetch` có sẵn, gửi JSON; Fish nhận JSON ở `POST /v1/tts`.
- Test không gọi mạng, không ghi vào `data/`.
- Đổi file nào thì giữ nguyên kiểu xuống dòng của file đó (CRLF).
- `latency: "low"` không dùng được với `s3-pro-free`, nên dùng `balanced`.

## Quyết định

| Việc | Chọn | Lý do |
|---|---|---|
| Lệnh đọc | `POST https://api.fish.audio/v1/tts`, header `model`, body `{text, reference_id, format:"mp3", latency:"balanced", prosody:{speed}, normalize:true}` | Theo tài liệu Fish. Trả về mp3 giống MiniMax, nên phần phát tiếng giữ nguyên. |
| Model mặc định | `s3-pro-free` | Miễn phí. Anh đổi sang `drama-3` hoặc `s3-pro` trong Cài đặt nếu muốn. |
| Tải giọng | `GET /model?self=true&page_size=100` (giọng của anh), `GET /model?language=vi&sort_by=task_count&page_size=30` (giọng Việt công khai) | Giọng của anh xếp đầu với nhãn "Của bạn", giống MiniMax. |
| Tên gợi nhớ | `fishVoiceAliases` riêng, IPC lưu tên dùng chung kiểu với MiniMax (thêm `provider`) | Mã giọng hai bên khác nhau, không lẫn. |
| Chuỗi dự phòng | Viết lại `planTtsChain` cho ba nguồn theo thứ tự cố định Fish → MiniMax → VieNeu. Nguồn chính đứng đầu, bỏ nguồn chưa có key hoặc đang tạm nghỉ. Tắt dự phòng thì chỉ còn nguồn chính. **Sửa sau rà soát:** khi MiniMax là nguồn chính thì thứ tự là MiniMax → VieNeu → Fish, để giữ cách MiniMax chạy đua với VieNeu. | Đúng thứ tự anh chốt. Cách MiniMax chạy đua với VieNeu (2.1c) giữ nguyên cho đoạn sau Fish. |
| Fish lỗi | Hết tiền (402) hoặc sai key (401, 403): nghỉ Fish lâu. Quá đông (429) hoặc 503: nghỉ ngắn. Chờ quá 8 giây: bỏ, chuyển nguồn kế. | Học cách MiniMax đang làm. Không gọi lại liên tục vào một nguồn đang lỗi. |
| Thẻ khi chuyển nguồn | Hàm `stripFishTags`: xoá `[…]` và các cặp `<whisper>`, `<stress>`… nhưng giữ chữ bên trong cặp | MiniMax và VieNeu không hiểu thẻ Fish. |
| Bộ chuẩn hoá câu | Không đụng `[ ]` hay `< >`. Có test giữ nguyên thẻ. | Hiện nó chỉ xoá `` ` * _ # ``, thẻ Fish đã an toàn, chỉ cần test khoá lại. |
| Chi phí | Đếm byte UTF-8. Giá mặc định: free 0, `s3-pro` 15, `s2.1-pro` 15, `drama-3` 50 USD cho 1 triệu byte | Theo trang giá Fish ngày 11/12. |
