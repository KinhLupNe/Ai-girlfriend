# Lym Companion: kế hoạch tổng

> **Claude: đọc file này đầu tiên** khi bắt đầu phiên mới hoặc sau khi nén ngữ cảnh.
> Mục "Đang làm" cho biết việc dở dang. Chi tiết từng tính năng nằm ở các file được link.
> Cập nhật file này mỗi khi bắt đầu, xong hoặc đổi kế hoạch một tính năng (quy trình đầy đủ trong `CLAUDE.md` ở gốc repo).

Cập nhật lần cuối: 2026-12-08.

---

## Đang làm

| | |
|---|---|
| **Tính năng** | 1.3 Bộ não đợt 3: cảm xúc và quan hệ |
| **Nhánh** | `feat/lym-dot-3` (chưa merge vào `main`) |
| **Kế hoạch** | [plans/2026-12-08-lym-dot-3-cam-xuc-quan-he.md](superpowers/plans/2026-12-08-lym-dot-3-cam-xuc-quan-he.md) |
| **Đã xong** | Task 1–5 (logic quan hệ, moodService v2, ghi sự kiện, eval dùng tâm trạng thật); 204/204 test qua |
| **Còn lại** | Task 6 (Settings hiện cảm xúc/quan hệ, chạy eval, cập nhật hướng dẫn test) → rà soát toàn nhánh → báo cáo hoàn thành → hỏi anh merge/push |
| **Sổ tiến độ** | `.superpowers/sdd/2026-12-08-lym-dot-3-cam-xuc-quan-he/progress.md` (git bỏ qua; nếu mất thì xem `git log`) |

**Việc đang chờ anh quyết:** chưa có.

---

## Cách tổ chức tài liệu

| Thư mục / file | Dùng để |
|---|---|
| `docs/ROADMAP.md` (file này) | Kế hoạch tổng: giai đoạn → tính năng → trạng thái, kèm link |
| `docs/superpowers/specs/` | Thiết kế của từng tính năng: vì sao, mục tiêu, không làm gì, quyết định |
| `docs/superpowers/plans/` | Kế hoạch chi tiết từng task (test trước, rồi code) |
| `docs/bao-cao/` | **Báo cáo hoàn thành** của mỗi tính năng: đã làm gì, số liệu, quyết định, việc để lại. Mẫu: [`_MAU.md`](bao-cao/_MAU.md) |
| `docs/HUONG_DAN_TEST.md` | Cách anh tự setup và test từng tính năng |
| `reports/`, `research_notes/` | Báo cáo nghiên cứu (đọc khi thiết kế tính năng mới) |
| `CLAUDE.md` (gốc repo) | Quy tắc làm việc cho Claude |

**Ký hiệu trạng thái:**
- ✅ xong và đã merge
- 🔄 đang làm
- 🔍 nghiên cứu xong, chưa lên kế hoạch
- ⬜ chưa bắt đầu
- ⏸ tạm hoãn

**Mã tính năng:** `<giai đoạn>.<số>`, ví dụ `1.3`. Tính năng lớn có thể chia nhỏ tiếp: `1.3.a`, `1.3.b`.

---

## Giai đoạn 0: Nền tảng (v1.0 → v1.1) ✅

Xong ngày 07/12/2026, trước khi có tài liệu kiểu này. Xem `README.md`.

- Nhân vật VRM trong cửa sổ nổi, chat nổi, HUD giọng nói, mờ khi rê chuột.
- Nghe:
  - micro hands-free (Silero VAD), ngắt lời (barge-in);
  - STT bằng Groq hoặc Gemini.
- Nói: MiniMax TTS, dự phòng bằng Edge TTS, chuẩn hóa phát âm.
- Xem màn hình (Vision Watch), Live Mode (Gemini Live).
- Công cụ: biểu cảm VRM, điều khiển nhạc, PowerShell, Opera Bridge (YouTube, Facebook, Zalo).
- Nhiều nhân vật, nhiều đoạn chat, trí nhớ 4 tầng bản đầu.

## Giai đoạn 1: Bộ não Lym

Nguồn: [reports/Thiết kế bộ não bạn gái ảo.md](../reports/Thiết%20kế%20bộ%20não%20bạn%20gái%20ảo.md), gồm 15 khuyến nghị. Thứ tự các đợt đã chốt với anh.

| Mã | Tính năng | Khuyến nghị | Trạng thái | Tài liệu |
|---|---|---|---|---|
| 1.1 | Đợt 1: trí nhớ kiểu Mem0, fact ghim, ký ức của Lym, bảng "Lym đang nhớ gì", quy tắc tạm biệt | 1–5 | ✅ | [thiết kế](superpowers/specs/2026-12-08-lym-bo-nao-design.md) · [kế hoạch](superpowers/plans/2026-12-08-lym-bo-nao.md) · [báo cáo](bao-cao/2026-12-08-1.1-dot-1-bo-nao.md) |
| 1.2 | Đợt 2: tính cách ổn định (thẻ nhắc vai, tính cách theo mức thân, thanh trượt, lịch sử phiên bản, bộ test `eval:persona`) | 6, 12, 15 | ✅ | [thiết kế](superpowers/specs/2026-12-08-lym-dot-2-tinh-cach-design.md) · [kế hoạch](superpowers/plans/2026-12-08-lym-dot-2-tinh-cach.md) · [báo cáo](bao-cao/2026-12-08-1.2-dot-2-tinh-cach.md) |
| 1.3 | Đợt 3: cảm xúc và quan hệ (độ thân chậm theo buổi, cảm xúc nhanh bằng lời, dỗi/làm lành có trạng thái, ngày kỷ niệm) | 8, 9, 11 | 🔄 | [thiết kế](superpowers/specs/2026-12-08-lym-dot-3-cam-xuc-quan-he-design.md) · [kế hoạch](superpowers/plans/2026-12-08-lym-dot-3-cam-xuc-quan-he.md) |
| 1.4 | Đợt 4: Lym chủ động nhắn, Lym tự ngẫm lại, an toàn và sức khỏe tinh thần | 13, 10, 14 | ⬜ | — |
| 1.5 | Đợt 5: tìm ký ức theo nghĩa (embedding) | 7 | ⬜ | — |

## Giai đoạn 2: Model và độ ổn định

| Mã | Tính năng | Trạng thái | Tài liệu |
|---|---|---|---|
| 2.1 | Định tuyến model gói free (đếm lượt/phút và lượt/ngày, nghỉ khi lỗi 429/503, chừa quota cho chat) | ✅ | trong [báo cáo 1.1](bao-cao/2026-12-08-1.1-dot-1-bo-nao.md) |
| 2.2 | Ổn định model:<br>• tắt suy nghĩ cho 3.1 Flash Lite<br>• chuỗi model trí nhớ<br>• fallback chuyển nhanh, bộ canh treo 8 giây<br>• thử lại nhanh khi 5xx<br>• gửi song song cho dự phòng<br>• lưu bộ đếm lượt gọi<br>• ghi câu bị cắt<br>• lọc lệnh công cụ giả | ✅ | [báo cáo](bao-cao/2026-12-08-2.2-model-on-dinh.md) |
| 2.3 | Giảm độ trễ giọng nói. Mỗi lượt đang mất 17–26 giây, chữ đầu mất 4–9 giây; MiniMax hết credit, Edge chậm | ⬜ | ghi chú trong [báo cáo 2.2](bao-cao/2026-12-08-2.2-model-on-dinh.md) |

## Giai đoạn 3: Giao diện

| Mã | Tính năng | Trạng thái | Tài liệu |
|---|---|---|---|
| 3.1 | Thiết kế lại cửa sổ Cài đặt:<br>• 11 mục, 4 nhóm<br>• ô tìm kiếm<br>• phần Nâng cao<br>• Tổng quan có trạng thái model<br>• ô chọn model dạng danh sách | ✅ | [thiết kế](superpowers/specs/2026-12-08-settings-redesign-design.md) · [báo cáo](bao-cao/2026-12-08-3.1-cai-dat-thiet-ke-lai.md) |

## Giai đoạn 4: Giọng và người thân (side quest)

Anh sẽ trao đổi riêng. Nghiên cứu: [reports/Nhận giọng và xưng hô.md](../reports/Nhận%20giọng%20và%20xưng%20hô.md).

| Mã | Tính năng | Trạng thái | Ghi chú |
|---|---|---|---|
| 4.1 | Nhận ra giọng của anh: sherpa-onnx, model CAM++ khoảng 30 MB, chạy trên máy | 🔍 | Phải khử vọng (echo) trước. Giọng Việt và câu ngắn làm sai số tăng |
| 4.2 | Nói chuyện với mẹ anh qua điện thoại bật loa: code giữ trạng thái "đang nói với ai", xưng cháu–bác hoặc con–mẹ, nhớ riêng từng người | 🔍 | Không để LLM tự đoán đang nói với ai. Lym phải nói rõ mình là AI |

## Giai đoạn 5: Phát hành

| Mã | Tính năng | Trạng thái |
|---|---|---|
| 5.1 | Đóng gói bản v1.2.0 (bộ cài, cập nhật `HUONG_DAN_CAI_DAT.md`) | ⬜ |

---

## Việc tồn đọng (lỗi nhỏ đã biết, chưa sửa)

Danh sách đầy đủ nằm trong mục "Việc để lại" của từng báo cáo. Những việc đáng làm sớm:

- **Thông báo lỗi khi cả hai model cùng hỏng** ghi "404" của model chính, trong khi nguyên nhân thật là model dự phòng (báo cáo 2.2).
- **Bộ test `eval:persona` chấm gần trần (2.00)**, nên chưa phân biệt được trước và sau. Cần giám khảo khắt khe hơn hoặc chấm so sánh từng cặp (báo cáo 1.2).
- **Một lần Lưu có thể sinh 2 bản lịch sử tính cách** khi đổi tính cách mẫu và thanh trượt cùng lúc (báo cáo 1.2).
- **Bảng model ở Tổng quan hiện model tên sai** (ví dụ `adadd`) là "Ổn" (báo cáo 3.1).

## Nhật ký thay đổi kế hoạch

- 2026-12-08: tạo kế hoạch tổng. Chốt thứ tự đợt 2 → 3 → 4 → 5. Tách "nhận giọng + người thân" thành giai đoạn 4 (side quest).
