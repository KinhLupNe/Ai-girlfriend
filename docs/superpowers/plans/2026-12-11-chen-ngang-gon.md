# Kế hoạch 2.3f: nói liền mạch, chen ngang thì bỏ tin chưa nói

Thiết kế: [2026-12-11-chen-ngang-gon-design.md](../specs/2026-12-11-chen-ngang-gon-design.md). Nhánh `feat/chen-ngang-gon`.

Mỗi task: viết test trước, xem hỏng, sửa, chạy `npm test`, commit.

## Task 1: nhịp ngắn giữa các tin
- `src/voice/audioQueue.js`: `randomTinPauseMs` trả 200–400 ms.
- Test: `tests/tinVoicePacing.test.cjs`.

## Task 2: cắt câu trả lời đã lưu
- `electron/services/characterStore.cjs`: `trimLastAssistantReply(charId, convId, { expected, keepTins })`.
- Test mới `tests/chenNgang.test.cjs`: giữ 1/3 tin; giữ 0 thì xoá dòng trả lời, giữ câu của anh; nội dung không khớp thì không sửa.

## Task 3: renderer báo chen ngang
- `src/voice/turnManager.js`: nhớ lượt đang đọc và số tin đã bắt đầu; `interruptCurrentTurn` gọi `api.cutReply` và `onReplyCut`.
- `src/chat/tinPacing.js`: `TinRevealer.cut(n)`; `src/chat/chat.js`, `src/main.js`: khung chat và bong bóng chỉ giữ n tin.
- `electron/preload.cjs`: `cutReply`.
- Test: turnManager gửi đúng `keepTins`; lượt đọc xong thì không gửi; `TinRevealer.cut`.

## Task 4: main xử lý chen ngang, hoãn việc ký ức
- `electron/main.cjs`: lưu `savedReplies[turnId]`; IPC `chat:cut-reply` cắt lịch sử, ghi khối giọng đọc, chạy việc ký ức đã hoãn, huỷ bộ huỷ lượt.
- `telemetry:record-latency`: chạy việc ký ức đã hoãn và dọn bộ huỷ lượt.
- Hàm thuần `electron/services/pendingTurnJobs.cjs` (hoãn, chạy một lần, hết giờ thì tự chạy) để test được.

## Task 5: rà soát, báo cáo, ROADMAP, hướng dẫn test
