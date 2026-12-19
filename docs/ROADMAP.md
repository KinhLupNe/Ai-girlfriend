# ✅ Kế hoạch tổng và checklist tiến độ — Yuiism (trước đây: Lym Companion)

> **Claude: đọc file này đầu tiên** khi bắt đầu phiên mới hoặc sau khi nén ngữ cảnh. Phần "Đang làm" cho biết việc đang dở. Mỗi chặng có link tới thiết kế, kế hoạch và báo cáo. Quy trình làm việc nằm trong `CLAUDE.md` ở gốc repo.
>
> Bạn đồng hành AI 3D (VRM) trên desktop, lấy cảm hứng từ [Project AIRI](https://github.com/moeru-ai/airi) · Repo: [KinhLupNe/Yuiism](https://github.com/KinhLupNe/Yuiism)
>
> Cập nhật: 08/12/2026, đã đối chiếu với mã nguồn. Checklist gốc do anh ghi ngoài dự án, đã gộp vào đây. Từ giờ file này là bản chính.

---

## 🔄 Đang làm

**Bộ não có lộ trình riêng, duy nhất: [`docs/bo-nao/README.md`](bo-nao/README.md).** Lộ trình này xếp theo 9 khối và gộp cả 15 khuyến nghị cũ, kế hoạch "nhiều người nghe" và kiến trúc tổng quát.

| | |
|---|---|
| **Bối cảnh (cập nhật 09/12/2026)** | **Đã merge vào `main` và push lên GitHub 09/12**: 2.2I giai đoạn 2 (`feat/chu-dong-nhin-lai`), 2.3c cửa sổ luồng và các sửa 09/12 (`feat/cua-so-luong`), 2.2M quyết việc trước khi nói và 2.3d đổi key tự động (`feat/quyet-viec`). Sau đó merge thêm vào `main` (chưa push): giai đoạn 3 phần 1 (`feat/nhieu-nguoi-nghe`) và 2.1c giọng VieNeu Trúc Ly thay Edge (`feat/vieneu-tts`, [báo cáo](bao-cao/2026-12-09-2.1c-giong-vieneu.md)). |
| **Đang làm** | **Giai đoạn 3 (2.2L), một Lym nhiều người nghe**, nhánh `feat/nhieu-nguoi-nghe`. **Phần 1 (Lym nói chuyện với người nhà) code xong**, đã merge vào `main` 09/12 (chưa push), chờ anh thử: [báo cáo](bo-nao/20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) · [kế hoạch](bo-nao/20-tang-trung/nguoi-va-quan-he/ke-hoach/2026-12-09-nhieu-nguoi-nghe-phan-1.md). 1160/1160 test qua; bài đo thật: 0 lần lộ chuyện riêng, giám khảo 12/15. Phần 2 (nhớ riêng từng người) viết kế hoạch sau. |
| **Đã merge (19/12), 2.3l** | **Sơ đồ gia phả trong mục Người thân**: bấm vào ô để thêm bố, mẹ, anh chị em, vợ chồng, con, có xem trước "Lym sẽ hiểu là…"; bấm người để mở thẻ; ô chưa đặt tên cho người ở giữa (Lym gọi theo vai). Thẻ trong ngăn đã gọn lại theo góp ý của anh (bỏ hàng "Là … của …", xưng hô gấp gọn); thêm chồng cho mẹ thì có ô "Cũng là bố của anh", và nối lại được người đã có trong cây. Đã merge vào `main` và push 19/12, 1505/1505 test qua trên `main`, hướng dẫn test mục 2.23, [báo cáo](bao-cao/2026-12-19-2.3l-so-do-gia-pha.md) |
| **Đã merge (18/12), 2.3k** | **Lym tự dùng động tác**: vòng rảnh 5–10 giây, phản ứng ngắn thưa, biểu diễn khi anh bảo, nhìn quanh, đầu cử động nhẹ, dáng lắng nghe. Đã merge vào `main` 18/12, đã push 18/12, anh đã thử dáng lắng nghe, 1453/1453 test qua, hướng dẫn test mục 2.22, [báo cáo](bao-cao/2026-12-18-2.3k-dong-tac.md) |
| **Chờ anh thử (18/12), 2.3j** | **Nhân vật cử động tự nhiên**: thân theo `idle_loop.vrma`, miệng có trần, mắt chớp và liếc tự nhiên. Đã merge vào `main` 18/12, đã push 18/12, hướng dẫn test mục 2.21, [báo cáo](bao-cao/2026-12-18-2.3j-nhan-vat-tu-nhien.md) |
| **Chờ anh thử (18/12), 2.1g** | **Bỏ VieNeu**: giọng chỉ còn Fish ↔ MiniMax, cả hai lỗi thì HUD báo lỗi. Đã merge vào `main` 18/12, đã push 18/12, hướng dẫn test mục 2.20, [báo cáo](bao-cao/2026-12-18-2.1g-bo-vieneu.md). Đã xoá thư mục `D:\My gf\VieNeu-TTS` (7,9 GB) theo xác nhận của anh |
| **Chờ anh thử (18/12)** | **2.3i giao diện gọn, Cài đặt phân cấp lại, chia sẻ cấu hình**: đã merge vào `main` 18/12, đã push 18/12, hướng dẫn test mục 2.19. [Kế hoạch](superpowers/plans/2026-12-18-giao-dien-gon-chia-se.md) · [báo cáo](bao-cao/2026-12-18-2.3i-giao-dien-gon.md). Anh chốt bỏ đợt trùng tu riêng để tiết kiệm lượt Claude |
| **Chờ anh thử** | **2.3g con mắt tự quyết (mục 2.15, đã merge vào `main` và push 18/12)**, **2.3h Live Duplex (mục 2.16, đã merge vào `main` và push 18/12)**, **2.1f giọng Fish Audio (mục 2.13, đã push 14/12)**, **2.2L phần 1 (`HUONG_DAN_TEST.md` mục 9)**, 2.1c giọng VieNeu (mục 2.9–2.10), 2.1d clone giọng VieNeu (mục 2.11), 2.3e con mắt xem màn hình (mục 2.12), 2.2M (mục 2.7), 2.3d đổi key (mục 2.8), giai đoạn 2 (mục 8), cửa sổ luồng (mục 2.5–2.6). |
| **Đã đo 09/12** | Gói Gemini miễn phí của anh có Gemini Decision 1 (10.000 lượt/ngày, ~0,5 s), Embedding 1/2 (1.000/ngày), Gemma 4 (14.400/ngày). Decision 1 làm đúng việc 10/10 so với 7/10; chấm câu bằng Decision kém 3.1 (17/22 so với 21/22) nên giữ 3.1. Bỏ công cụ cử chỉ khỏi chat: trung bình 2,2 s so với 3,1 s. Chậm phần lớn do Google quá tải (log 0 lần 429, 13 lần 503). |
| **Tiếp theo** | Anh thử 2.2L phần 1 và giọng VieNeu (cả hai đã merge, chưa push). Sau đó viết kế hoạch phần 2 (nhớ riêng từng người) để anh duyệt |
| **Kế hoạch tổng bộ não** | [KE-HOACH-TONG.md](bo-nao/KE-HOACH-TONG.md): trọng tâm dự án, các giai đoạn và bước kế |
| **Nhánh** | `main` có đủ 2.2I, 2.3c, 2.2M, 2.3d, đã push 09/12. Giai đoạn 3 phần 1 và 2.1c giọng VieNeu đã merge vào `main` 09/12, chưa push |

**Thứ tự bộ não đã chốt** (anh chốt qua phiên side quest; cập nhật 08/12/2026):
1. Tài liệu ✅
2. Lõi nhân cách dày cho sweet (giai đoạn 1) ✅, gói an toàn nhỏ (giai đoạn 1b) ✅
3. Lym chủ động và biết nhìn lại (giai đoạn 2, mã 2.2I) ✅
4. "Một Lym, nhiều người nghe" (giai đoạn 3, mã 2.2L): đang làm. Phần 1 code xong, chờ anh thử; phần 2 chưa
5. Lớn lên theo thời gian, để xa (giai đoạn 4, 5)
6. **Sau cùng:** tsundere và lầy lội có lõi dày, màn sửa lõi (giai đoạn 6). Anh chốt: "bộ não phải hoàn chỉnh trước đã".

Gói an toàn nhỏ (nhắc ngủ, thống kê giờ dùng, thẻ hỗ trợ) đi kèm bất kỳ bước nào.

**Đang chờ anh quyết hoặc làm:**
- Thử giai đoạn 3 phần 1 (`HUONG_DAN_TEST.md` mục 9) và đồng ý merge `feat/nhieu-nguoi-nghe`.
- `start.bat` dòng đầu bị gõ thừa thành `zz@echo off`.

---

## Tổng quan các chặng

| Chặng | Phiên bản | Trạng thái | Tài liệu |
|---|---|---|---|
| 1 — Nền tảng | v1.0.0 | ✅ Đã push, có tag `v1.0.0` | `README.md` |
| 1.1 — Tinh chỉnh | v1.1.0 | ✅ Đã push, có tag `v1.1.0` | |
| 2.1 — Vận hành & độ bền | v1.2.0 | ✅ Đã push (chưa có tag) | |
| 2.1b — Ổn định model & fallback | | ✅ Đã push | [báo cáo](bao-cao/2026-12-08-2.1b-model-on-dinh.md) |
| 2.1c — Giảm độ trễ giọng nói: MiniMax chính, VieNeu Trúc Ly dự phòng (thay Edge) | | ✅ Đã merge vào `main` 09/12 (chưa push), chờ anh thử | [thiết kế](superpowers/specs/2026-12-09-giong-vieneu-design.md) · [báo cáo](bao-cao/2026-12-09-2.1c-giong-vieneu.md) |
| 2.1d — Clone giọng VieNeu trong Cài đặt (thả file ghi âm, đặt tên) | | ✅ Đã commit vào `main` 09/12 (chưa push), chờ anh thử | [báo cáo](bao-cao/2026-12-09-2.1d-clone-giong-vieneu.md) |
| 2.1f — Giọng Fish Audio làm nguồn chính (Fish → MiniMax → VieNeu), Cài đặt tải giọng, đặt tên, chọn model như MiniMax | | ✅ Đã merge vào `main` 11/12 (chưa push), chờ anh thử || [thiết kế](superpowers/specs/2026-12-11-giong-fish-audio-design.md) · [kế hoạch](superpowers/plans/2026-12-11-giong-fish-audio.md) · [báo cáo](bao-cao/2026-12-11-2.1f-giong-fish-audio.md) |
| 2.1g — Bỏ VieNeu: giọng chỉ còn Fish Audio ↔ MiniMax, cả hai lỗi thì báo lỗi lên màn hình | | ✅ Đã merge vào `main` 18/12, đã push 18/12, chờ anh thử (hướng dẫn test mục 2.20) | [báo cáo](bao-cao/2026-12-18-2.1g-bo-vieneu.md) |
| 2.3e — Con mắt: Lym xem màn hình mỗi câu khi bật, bảo "nhìn màn hình" là xem, cả ở Live | | ✅ Đã commit vào `main` 10/12 (chưa push), chờ anh thử | [báo cáo](bao-cao/2026-12-10-2.3e-con-mat-xem-man-hinh.md) |
| 2.3h — Live Duplex: Lym vừa nghe vừa xem màn hình vừa nói (Gemini Live Duplex 1, song công), chọn trong Cài đặt | | ✅ Code xong 18/12, đã merge vào `main` 18/12, đã push 18/12, chờ anh thử (hướng dẫn test mục 2.16). Chưa có công cụ | [nghiên cứu](superpowers/specs/2026-12-18-nghien-cuu-gemini-live-duplex.md) · [kết quả đo](superpowers/specs/2026-12-18-duplex-mau-su-kien.md) · [thiết kế](superpowers/specs/2026-12-18-live-duplex-design.md) · [kế hoạch](superpowers/plans/2026-12-18-live-duplex.md) · [báo cáo](bao-cao/2026-12-18-2.3h-live-duplex.md) |
| 2.3i — Giao diện gọn (thanh nổi 7 nút, LIVE và DUPLEX riêng, menu chia nhóm), Cài đặt phân cấp 5 nhóm, chia sẻ cấu hình (có API key, không ký ức) | | ✅ Đã merge vào `main` 18/12, đã push 18/12, chờ anh thử (hướng dẫn test mục 2.19) | [kế hoạch](superpowers/plans/2026-12-18-giao-dien-gon-chia-se.md) · [báo cáo](bao-cao/2026-12-18-2.3i-giao-dien-gon.md) |
| 2.3g — Con mắt tự quyết: bật mắt thì Decision 1 đoán câu nào nói về thứ trên màn hình mới kèm ảnh (tâm sự, trò chuyện vui thì không); tắt mắt như cũ; cả Live | | ✅ Code xong 18/12, đã merge vào `main` 18/12, đã push 18/12, chờ anh thử (hướng dẫn test mục 2.15). Bài đo 24/24 | [thiết kế](superpowers/specs/2026-12-18-con-mat-tu-quyet-design.md) · [kế hoạch](superpowers/plans/2026-12-18-con-mat-tu-quyet.md) · [báo cáo](bao-cao/2026-12-18-2.3g-con-mat-tu-quyet.md) |
| 2.3k — Lym tự dùng động tác .vrma: đứng chờ đổi dáng, phản ứng ngắn theo cảm xúc và tình huống, biểu diễn khi anh bảo (nhảy, xoay, tập thể dục) | | ✅ Đã merge vào `main` 18/12, đã push 18/12, hướng dẫn test mục 2.22 | [kế hoạch](superpowers/plans/2026-12-18-dong-tac-tu-nhien.md) · [báo cáo](bao-cao/2026-12-18-2.3k-dong-tac.md) |
| 2.3l — Sơ đồ gia phả trong mục Người thân: bấm ô để thêm người thân, bấm người để sửa thông tin, ô chưa đặt tên, nội trái ngoại phải, anh chị em lớn bên trái | | ✅ Đã merge vào `main`, đã push 19/12, hướng dẫn test mục 2.23 | [kế hoạch](superpowers/plans/2026-12-19-so-do-gia-pha.md) · [báo cáo](bao-cao/2026-12-19-2.3l-so-do-gia-pha.md) |
| 2.3j — Nhân vật 3D cử động tự nhiên: thân theo file hoạt họa `idle_loop.vrma` như AIRI/ChatVRM, miệng có trần, chớp và liếc mắt tự nhiên, cảm xúc vừa phải | | ✅ Đã merge vào `main` 18/12, đã push 18/12, hướng dẫn test mục 2.21 | [kế hoạch](superpowers/plans/2026-12-18-nhan-vat-tu-nhien.md) · [báo cáo](bao-cao/2026-12-18-2.3j-nhan-vat-tu-nhien.md) |
| 2.3f — Lym nói liền mạch, chen ngang thì bỏ tin chưa nói (không hiện, không lưu, không vào ký ức) | | ✅ Anh đã thử, merge vào `main` 14/12 (hướng dẫn test mục 2.14) | [thiết kế](superpowers/specs/2026-12-11-chen-ngang-gon-design.md) · [kế hoạch](superpowers/plans/2026-12-11-chen-ngang-gon.md) · [báo cáo](bao-cao/2026-12-11-2.3f-chen-ngang-gon.md) |
| 2.2A–D — Bộ não: nhân vật, trí nhớ, cảm xúc, tools | v1.3.0 | ✅ Đã push | |
| 2.2E — Mic thông minh hơn | v1.3.0 | ✅ Đã push | |
| 2.2F — Bộ não đợt 1 (5 bước + định tuyến model) | v1.5.0 | ✅ Đã push | [thiết kế](bo-nao/20-tang-trung/tri-nho/thiet-ke/2026-12-08-lym-bo-nao-design.md) · [kế hoạch](bo-nao/20-tang-trung/tri-nho/ke-hoach/2026-12-08-lym-bo-nao.md) · [báo cáo](bo-nao/20-tang-trung/tri-nho/bao-cao/2026-12-08-2.2F-bo-nao-dot-1.md) |
| 2.2G — Bộ não đợt 2: Tính cách ổn định | | ✅ Đã push | [thiết kế](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-lym-dot-2-tinh-cach-design.md) · [kế hoạch](bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md) · [báo cáo](bo-nao/10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2G-bo-nao-dot-2-tinh-cach.md) |
| 2.2H — Bộ não đợt 3: Cảm xúc & quan hệ | | ✅ Đã push | [thiết kế](bo-nao/20-tang-trung/cam-xuc-trang-thai/thiet-ke/2026-12-08-lym-dot-3-cam-xuc-quan-he-design.md) · [kế hoạch](bo-nao/20-tang-trung/cam-xuc-trang-thai/ke-hoach/2026-12-08-lym-dot-3-cam-xuc-quan-he.md) · [báo cáo](bo-nao/20-tang-trung/cam-xuc-trang-thai/bao-cao/2026-12-08-2.2H-bo-nao-dot-3-cam-xuc-quan-he.md) |
| 2.2K — Lõi nhân cách dày (K1 + K6) | | ✅ Đã merge | [thiết kế](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md) · [kế hoạch](bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-loi-nhan-cach.md) · [báo cáo](bo-nao/10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2K-loi-nhan-cach.md) · [tóm tắt](bo-nao/tom-tat/GD1-lym-la-ai.md) |
| 2.2I — Lym chủ động và biết nhìn lại (K9, giai đoạn 2) | | ✅ Đã merge, đã push 09/12 | [thiết kế](bo-nao/40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md) · [kế hoạch](bo-nao/40-vong-cham/ke-hoach/2026-12-08-chu-dong-nhin-lai.md) · [báo cáo](bo-nao/40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md) · [tóm tắt](bo-nao/tom-tat/GD2-chu-dong-nhin-lai.md) |
| 2.2I-AT — Gói an toàn nhỏ (K2) | | ✅ Đã merge | [thiết kế](bo-nao/10-tang-ben/chuan-muc-ranh-gioi/thiet-ke/2026-12-08-goi-an-toan-design.md) · [kế hoạch](bo-nao/10-tang-ben/chuan-muc-ranh-gioi/ke-hoach/2026-12-08-goi-an-toan.md) · [báo cáo](bo-nao/10-tang-ben/chuan-muc-ranh-gioi/bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md) · [tóm tắt](bo-nao/tom-tat/GD1b-goi-an-toan.md) |
| 2.2M — Quyết việc trước khi nói (K8, ý số 8) | | ✅ Đã merge, đã push 09/12 | [thiết kế](bo-nao/30-tang-nhanh/ghep-ngu-canh-soat-cau/thiet-ke/2026-12-09-quyet-viec-truoc-khi-noi-design.md) · [kế hoạch](bo-nao/30-tang-nhanh/ghep-ngu-canh-soat-cau/ke-hoach/2026-12-09-quyet-viec-truoc-khi-noi.md) · [báo cáo](bo-nao/30-tang-nhanh/ghep-ngu-canh-soat-cau/bao-cao/2026-12-09-2.2M-quyet-viec.md) |
| 2.2L — Một Lym, nhiều người nghe (K2–K8) | | 🔄 Phần 1 đã merge vào `main` 09/12 (chưa push), chờ anh thử; phần 2 chưa | [thiết kế](bo-nao/20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) · [kế hoạch phần 1](bo-nao/20-tang-trung/nguoi-va-quan-he/ke-hoach/2026-12-09-nhieu-nguoi-nghe-phan-1.md) · [báo cáo phần 1](bo-nao/20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) |
| 2.2J — Nhớ theo nghĩa (K4) | | ⬜ Chưa làm | |
| 2.3 — Live Mode | v1.4.0 | ✅ Đã push | |
| 2.3.1 — Sửa lỗi, TTS nhanh, Extension 2.3.0 | v1.4.x | ✅ Đã push, chưa chạy thử Opera thật | |
| 2.3b — Thiết kế lại cửa sổ Cài đặt | | ✅ Đã push | [thiết kế](superpowers/specs/2026-12-08-settings-redesign-design.md) · [báo cáo](bao-cao/2026-12-08-2.3b-cai-dat-thiet-ke-lai.md) |
| 2.3c — Cửa sổ luồng xử lý (xem từng bước của mỗi lượt) | | ✅ Đã merge, đã push 09/12 | [thiết kế](superpowers/specs/2026-12-09-cua-so-luong-xu-ly-design.md) · [kế hoạch](superpowers/plans/2026-12-09-cua-so-luong-xu-ly.md) · [báo cáo](bao-cao/2026-12-09-2.3c-cua-so-luong-xu-ly.md) |
| 2.3d — Đổi key tự động (danh sách key Gemini) | | ✅ Đã merge, đã push 09/12 | [kế hoạch](superpowers/plans/2026-12-09-doi-key-tu-dong.md) · [báo cáo](bao-cao/2026-12-09-2.3d-doi-key-tu-dong.md) |
| 2.4 — Tính năng lớn & Cloud | v2.0.0 | ⬜ Chưa làm | |

**Ghi chú phiên bản:**
- `package.json` vẫn ghi `1.0.0`; Extension Opera là `2.3.0`.
- Git mới có tag `v1.0.0` và `v1.1.0`. Các tag sau chưa gắn.

> [!warning] Việc gấp nhất
> ~~Toàn bộ code từ 2.1 → 2.3.1 chưa commit.~~
> ✅ Đã commit và push lên GitHub, tới hết bộ não đợt 3.
> Còn lại: chạy thử Opera thật, gắn tag phiên bản.

---

## 🔥 Việc cần làm ngay

### Sửa lỗi trước khi commit ✅
- [x] 🔴 Lệnh PowerShell do AI tự chạy: **thêm bước hỏi xác nhận** trước mỗi lệnh (lỗ hổng bảo mật)
- [x] 🟠 Nén ký ức có thể sửa / xóa nhầm thông tin của người dùng
- [x] 🟠 Đoạn chat dài (≥200 tin) bị sót vài tin khỏi bản tóm tắt
- [x] 🟠 Đang sửa Cài đặt mà đổi nhân vật bên Chat → bấm Lưu ghi đè nhầm sang nhân vật khác
- [x] 🟠 Live Mode: phiên nối lại đúng lúc đang chạy tool → mất kết quả, nhân vật bỏ dở việc
- [x] 🟡 Mic: sau khi reset dễ bắt nhầm câu kế tiếp

### Hoàn tất bộ não đợt 3 (2.2H) ✅
- [x] Code Task 1–6
- [x] Cập nhật hướng dẫn test (mục 5.x của `HUONG_DAN_TEST.md`)
- [x] Rà soát toàn nhánh; sửa 2 lỗi nghiêm trọng và 3 lỗi quan trọng (211/211 test qua)
- [x] Chạy bộ test tính cách sau khi sửa (đúng vai / liền mạch / tự nhiên đều 2.00)
- [x] Viết báo cáo hoàn thành
- [x] Merge vào `main` + push GitHub

### Phát hành
- [ ] Chạy thử toàn bộ app (chế độ Thường + Live + Opera)
- [ ] Gắn tag phiên bản (mới có `v1.0.0`, `v1.1.0`) và push tag. Kiểm tra không lọt API key / lịch sử chat
- [ ] Cập nhật số phiên bản app (`package.json` đang ghi `1.0.0`) và README (đang mô tả bản cơ bản)
- [x] Thêm test tự động vào repo: `npm test` = `node --test tests/`, hiện 211 test
- [ ] Reload Extension 2.3.0 trong `opera://extensions` + khởi động lại app, thử YouTube / Facebook / Zalo thật
- [x] Bật LLM dự phòng `gemini-3.1-flash-lite` *(đã bật; giờ nằm ở Cài đặt → Model AI → Dự phòng khi model chính lỗi)*
- [ ] Đóng gói bộ cài mới + cập nhật `HUONG_DAN_CAI_DAT.md`
- [ ] Sửa `start.bat` (dòng đầu có `zz` thừa)

---

## Giai đoạn 1 — Nói và nhìn ổn định ✅

### Chặng 1 — Nền tảng (v1.0.0)

**Trò chuyện bằng giọng nói**
- [x] Mic + nhận diện giọng nói, lọc tiếng ồn, mặc định tắt mic khi mở app
- [x] Chuyển giọng nói thành chữ (nhiều nhà cung cấp), lọc lỗi "nghe nhầm" khi im lặng
- [x] AI trả lời dạng stream, ngắt câu mượt, tách cảm xúc / ghi nhớ ra khỏi lời thoại
- [x] Đọc thành tiếng (VieNeu Trúc Ly trên máy hoặc MiniMax, tự dự phòng lẫn nhau; Edge đã bỏ ở 2.1c) + nhép miệng theo giọng

**Nhìn màn hình**
- [x] Chọn màn hình / cửa sổ, có ảnh xem trước
- [x] Phát hiện màn hình thay đổi chính xác hơn (kể cả thay đổi nhỏ, nền tối)
- [x] 3 chế độ: chỉ nói khi cần / cổ vũ năng nổ / chỉ xem khi được hỏi
- [x] Tự gửi kèm ảnh màn hình khi người dùng hỏi về màn hình

**Giao diện (4 cửa sổ)**
- [x] Nhân vật 3D trong suốt, luôn trên cùng, kéo thả, co giãn, rê chuột vào thì mờ đi
- [x] Chỉnh vị trí / xoay / zoom nhân vật, nạp model VRM và hoạt họa riêng
- [x] Cửa sổ Cài đặt tách riêng API key và tùy chỉnh, có nút test từng nhà cung cấp, thử mic
- [x] Cửa sổ Chat nổi cạnh nhân vật, đồng bộ theo thời gian thực
- [x] Thanh HUD đáy màn hình hiện sóng âm khi nói

**Sửa lỗi**
- [x] Cuộn trang Cài đặt, vỡ giao diện Chat, âm thanh không tự phát
- [x] Kẹt nút Dừng, lộ tag ra khung thoại, nhìn màn hình bị im lặng

### Chặng 1.1 — Tinh chỉnh (v1.1.0)
- [x] Ngắt lời nhân vật khi đang nói nhạy hơn
- [x] Đọc đúng từ kỹ thuật / tiếng Anh / đơn vị sang tiếng Việt + từ điển phát âm tự thêm
- [x] Nhân vật nháy mắt, liếc mắt, quay đầu theo con trỏ chuột (có bật/tắt)
- [x] 5 cử chỉ: vẫy tay, nghiêng đầu, nhún, lắc đầu nũng, gật đầu

---

## Giai đoạn 2 — Nâng cao

> **Mục tiêu:** từ trợ lý biết nói / nhìn → nhân vật đồng hành có trí nhớ dài hạn, cảm xúc liền mạch, biết dùng công cụ, có chế độ Live và nhiều giác quan mới.
>
> **Nguyên tắc:**
> - Không làm hỏng chế độ Thường (giọng clone MiniMax / Edge, chi phí thấp)
> - Mọi tính năng lớn đều có công tắc bật / tắt trong Cài đặt, chạy như module riêng
> - Dữ liệu cá nhân (log, ký ức, cảm xúc, API key) chỉ ở máy; gói chia sẻ không bao giờ chứa key

### Chặng 2.1 — Vận hành & độ bền (v1.2.0) ✅

**Log & chẩn đoán**
- [x] Log lỗi / cảnh báo lưu ra file, giới hạn dung lượng, tự xoay vòng
- [x] Log độ trễ từng khâu: mic → STT → LLM → TTS → phát tiếng
- [x] Tự che API key trong log
- [x] Nút mở thư mục log + xuất báo cáo chẩn đoán

**Theo dõi chi phí**
- [x] Đếm token LLM, số giây mic, số ký tự TTS, số ảnh gửi Vision — theo ngày / tháng
- [x] Bảng đơn giá chỉnh được → ước tính chi phí USD (hôm nay / tháng / tất cả)

**Tự phục hồi**
- [x] Tự thử lại khi lỗi mạng / quá tải / timeout (không thử lại khi đã trả lời dở)
- [x] LLM dự phòng, STT dự phòng, TTS dự phòng (MiniMax → Edge)
- [x] Hiện nhãn "dự phòng" trên giao diện khi đang chạy backup

**Tiện ích**
- [x] Xuất / nhập file cấu hình chung *(giờ ở Cài đặt → Sao lưu)*

### Chặng 2.1b — Ổn định model & fallback ✅
> Báo cáo: [bao-cao/2026-12-08-2.1b-model-on-dinh.md](bao-cao/2026-12-08-2.1b-model-on-dinh.md)
- [x] Chuyển sang model dự phòng dưới 1 giây khi lỗi, tối đa 8 giây khi treo
- [x] Model dự phòng chậm thì gửi song song thêm 1 yêu cầu, bên nào trả lời trước thắng
- [x] Thử lại nhanh khi lỗi server
- [x] Sửa lỗi `gemini-3.1-flash-lite` treo hơn 60 giây (tắt phần suy nghĩ)
- [x] Chuỗi model trí nhớ chạy nền: 3.1 Flash Lite → Gemma 26B → Gemma 31B; Gemma bỏ thẻ suy nghĩ
- [x] Bộ đếm lượt gọi lưu lại giữa các lần mở app (`data/router-state.json`)
- [x] Ghi log khi câu trả lời bị cắt giữa chừng
- [x] Lọc lệnh công cụ bị model viết nhầm thành chữ (`[vrm_action …]`)
- [x] Test không ghi vào log thật

### Chặng 2.1c — Giảm độ trễ giọng nói ✅ (đã merge 09/12)
- [ ] Rút ngắn thời gian mỗi lượt (hiện 17–26 giây, chữ đầu 4–9 giây)
- [x] Giải quyết TTS: MiniMax hết credit, Edge mất khoảng 5 giây mới ra tiếng → VieNeu Trúc Ly trên máy, 0,3–0,8 giây mỗi câu ngắn (09/12, nhánh `feat/vieneu-tts`, [báo cáo](bao-cao/2026-12-09-2.1c-giong-vieneu.md))
- [ ] Bước đầu: đo trong 4–9 giây chờ tiếng đầu, phần nào do model, phần nào do giọng đọc

### Chặng 2.1e — Giọng biểu cảm MiniMax (thẻ âm thanh, cảm xúc) ⬜
Anh chốt 10/12/2026: **làm sau khi xong giai đoạn bộ não hiện tại (2.2L)**. Viết kế hoạch để anh duyệt trước.
- Mục tiêu: Lym cười, thở dài, ngập ngừng, hớp hơi… khi nói; giọng theo tâm trạng. Ví dụ: `(sighs) Thôi… <#0.6#> anh cứ đi chơi đi.`
- Khả năng của MiniMax (tài liệu T2A, đã đọc 10/12): 19 thẻ âm thanh `(laughs) (chuckle) (coughs) (clear-throat) (groans) (breath) (pant) (inhale) (exhale) (gasps) (sniffs) (sighs) (snorts) (burps) (lip-smacking) (humming) (hissing) (emm) (sneezes)`, **chỉ trên `speech-2.8-hd` / `speech-2.8-turbo`**; ngắt nghỉ `<#x#>` (0,01–99,99 s); tham số `emotion` cho cả câu (happy, sad, angry, fearful, disgusted, surprised, calm); `language_boost: Vietnamese`. Không có thẻ "ngân dài" kiểu "á…… à……": phải kéo nguyên âm + ngắt nghỉ, hoặc tách 2 lần đọc rồi ghép.
- [ ] Thử 5–10 câu tiếng Việt với 2.8 (giọng hiện tại của Lym có dùng được trên 2.8 không, thẻ nghe ra sao) — hỏi anh trước, tốn lượt MiniMax
- [ ] Đổi model mặc định `speech-02-hd` → `speech-2.8-*` (`ttsService.cjs`)
- [ ] Cho thẻ đi tới MiniMax: `ttsNormalizer` đang xoá `#` → làm hỏng `<#x#>`; giữ nguyên thẻ khi gửi MiniMax
- [ ] Gỡ thẻ ở khung chat và khi đọc bằng VieNeu dự phòng (VieNeu sẽ đọc to "sighs")
- [ ] Lấy thẻ: model chat chèn thẻ theo danh sách cho phép + vài ví dụ (giới hạn 1–2 thẻ/câu, lọc thẻ lạ); code gắn `emotion` theo tâm trạng từ bước đánh giá cảm xúc (không tốn thêm lượt gọi)
- [ ] Tránh ngoặc tròn `( )` dùng việc khác trong câu gửi MiniMax (MiniMax dùng ngoặc cho phát âm pinyin/IPA)

### Chặng 2.2N — Giọng tự nhiên + kho mẫu từ phim 🔨 (làm TRƯỚC giai đoạn 3 phần 2)
**14/12: Task 0 code xong** — **kho hỏi đáp về Lym kiểu Gunrock** (kho ngoài prompt, hỏi đúng mới lấy 1 câu trả lời đã duyệt), sau công tắc `naturalVoice` (đang tắt). 124 mục nháp 13 mặt **chờ anh duyệt** ở `electron/kho-hoi-dap/lym-qa-duyet.csv` (cách duyệt: README cùng thư mục). 1312/1312 test qua, nhánh `feat/giong-tu-nhien` (worktree `D:\My gf\yuiism-tu-nhien`). Bước 1: [danh sách 13 mặt chờ anh chốt](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-14-than-the-nhieu-mat.md).
Anh chốt 10/12/2026: làm 2 việc dưới **trước** 2.2L phần 2 (nhớ riêng từng người). [Thiết kế](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-10-giong-tu-nhien-design.md) · [kế hoạch](bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-10-giong-tu-nhien.md) (anh chốt 10/12: 300 mẩu trước, cãi vài lượt, chỉ chữ, thử thêm model lớn hơn).
- **(3) Giọng tự nhiên, chống "thảo mai" và nói nhiều** (bàn trong phiên phụ 09–10/12, dựa trên 7 bài: Turing test Jones & Bergen 2025, RoleLLM, ChatHaruhi, CharacterGLM, XiaoIce, Ditto, Sycophancy):
  - Bớt luật trong prompt: bỏ khuôn nhịp lượt `TURN_RHYTHM` (phản ứng → kể → hỏi khiến lượt nào cũng dài và hỏi lại), gọn các luật tình huống "khi… thì…", giữ luật an toàn.
  - Lõi viết theo **cách nhắn tin** (câu cụt, không phải lượt nào cũng hỏi, dám cãi, nói không biết) + quan điểm riêng của Lym (thích/ghét) để có cái mà cãi.
  - **Kho mẫu ~1.000 mẩu chia theo người nghe** (anh ~250, bố mẹ ~140, ông bà ~110, họ hàng ~100, anh trai/chị gái ~60 mỗi, em ~90, bạn nam/nữ ~70 mỗi, người lạ ~50); mỗi lượt bốc 3–4 mẩu theo người nghe + tình huống + trùng chữ (không tốn lượt gọi model), dạng lượt chat giả.
  - Code quyết độ dài từng lượt (cụt / 1 câu / 2–3 câu) và nhắc cuối prompt; chốt cứng ở bước soát nếu dài quá.
  - Đo: bộ 10 câu thử cố định, so cũ/mới mù (anh chấm), hỏi anh trước khi chạy model thật.
  - Lym **giọng Nam** (anh chốt 10/12, xem nhật ký): kho mẫu và lõi viết theo giọng Nam.
  - **Bị ngắt lời giữa chừng thì bỏ các tin chưa nói** (anh nêu 10/12): một lượt Lym có 3 tin, mới đọc xong tin 1 mà anh nói chen thì tin 2, 3 **không hiện, không đọc, không lưu vào lịch sử**; câu tiếp theo là câu của anh. Ngữ cảnh lượt sau chỉ tính phần Lym đã thật sự nói (có thể kèm dấu "(bị anh ngắt lời)"). Hiện tại app hiện nốt 2 tin còn lại rồi mới tới câu của anh, nghe không thật.
- **(5) Chuyển dữ liệu phim sang kho mẫu cho Lym**: nguồn là dataset TextFilm (`D:\My gf\phim-dataset\`, skill `TextFilm`, phim đầu *Tình yêu ngây thơ*: 00:00–20:00 đã có nhãn 3 tầng, anh đã duyệt/sửa trên trang sửa phụ đề).
  - Lọc câu có giá trị: phản ứng ngắn ("Ê", "Ủa", "Gì?", "Ai? Tui hả?", "Tào lao"), trêu/mỉa, ngại thì chối, xưng hô đổi theo quan hệ (Tuấn đổi "tôi" → "anh").
  - Câu phản ứng hình ảnh (có `chu_thich`) → đổi sang thứ Lym cảm nhận được (anh im lâu, gửi ảnh…) hoặc bỏ; dùng `[..]` cách nói / `nhan_nha` cho giọng biểu cảm (2.1e).
  - Hạn chế đã biết: phim quay từ bên ngoài, thiếu nội tâm → phim là nguồn phụ; nguồn có nội tâm (truyện ngôi thứ nhất, phim có lời tự sự, podcast tâm sự) tính sau.

### Chặng 2.2 — Bộ não (v1.3.0)

#### 2.2A — Nhiều nhân vật & giao diện Chat mới ✅
- [x] Mỗi nhân vật có hồ sơ riêng: tên, avatar, model VRM, tính cách, giọng nói, ký ức
- [x] Nhiều cuộc hội thoại cho mỗi nhân vật, tự đặt tiêu đề
- [x] Bật / tắt chia sẻ trí nhớ dài hạn cho từng đoạn chat
- [x] Tự chuyển dữ liệu cũ sang cấu trúc mới, không mất tin nhắn / ký ức
- [x] Chat mới: thanh avatar để đổi nhân vật nhanh + nút tạo nhân vật
- [x] Màn hình trò chuyện: mốc thời gian, đồng hồ dung lượng bối cảnh, nút nhìn màn hình, mic
- [x] Màn hình danh sách hội thoại: tìm kiếm tiếng Việt không dấu, tạo / đổi tên / xóa
- [x] Cài đặt → Quản lý nhân vật: tạo / sửa / nhân bản / xóa, chọn avatar, VRM, giọng riêng

#### 2.2B — Trí nhớ 4 tầng & nén bối cảnh ✅
- [x] Trí nhớ ngắn hạn: giữ nguyên văn khoảng 10–14 lượt gần nhất
- [x] Tóm tắt cuộn cho từng đoạn chat
- [x] Hồ sơ lõi: thông tin quan trọng về người dùng, tự thêm / sửa / xóa, không đụng vào mục đã ghim
- [x] Nhật ký sự kiện: tự tóm tắt hội thoại cũ, chạy ngầm sau khi trả lời xong
- [x] Cho phép dùng model rẻ riêng để nén ký ức, có giới hạn ngân sách bối cảnh
- [x] Chỉ lấy vài ký ức liên quan đến câu đang nói, tìm theo từ khóa không dấu
- [x] Cài đặt → Trí nhớ: xem, sửa, ghim ký ức quan trọng
- [x] Hiển thị dung lượng bối cảnh trên Chat và tab Trí nhớ
- [ ] Tìm ký ức theo nghĩa (embedding) khi kho ký ức lớn → chuyển sang 2.2J

#### 2.2C — Cảm xúc & mối quan hệ ✅
- [x] 3 kiểu tính cách có sẵn (tsundere / ngọt ngào / hài hước) + tự viết tính cách riêng
- [x] Tâm trạng, năng lượng, độ thân thiết lưu bền, riêng cho từng nhân vật
- [x] Đếm chuỗi ngày trò chuyện liên tục
- [x] AI tự cập nhật tâm trạng kèm lý do
- [x] Có quán tính (dỗi kéo dài vài lượt) + biết người dùng vắng mặt bao lâu
- [x] Biểu cảm nền của VRM theo tâm trạng, chỉnh tay / reset trong Cài đặt
- [x] Sự kiện quan hệ: giận lâu, làm lành, kỷ niệm *(làm ở 2.2H, đã merge)*
- [x] Tính cách thay đổi dần theo độ thân thiết *(làm ở 2.2G)*

#### 2.2D — Function tools ✅
**Khung tool**
- [x] Gọi tool nhiều vòng mỗi lượt (giới hạn 2–10), tự quay về chat thường nếu model không hỗ trợ tool
- [x] Câu "đợi em tra xíu nha…" khi tool chạy chậm
- [x] 3 kiểu phản hồi sau khi làm việc: bình thường / ngắn gọn / im lặng
- [ ] Cắm MCP server làm nguồn tool ngoài

**Tool trong máy**
- [x] Nhân vật tự đổi biểu cảm / cử chỉ
- [x] Điều khiển nhạc: play / pause / chuyển bài / âm lượng / tắt tiếng
- [x] Chạy lệnh PowerShell, có hộp **hỏi xác nhận** trước mỗi lệnh (tùy chọn "Hỏi anh xác nhận", đang bật)

**Internet**
- [x] Tìm kiếm web (không cần key) và đọc tóm tắt trang

**Điều khiển trình duyệt (Opera Extension)**
- [x] Extension kết nối an toàn với app (chỉ máy mình, có mã khóa, chặn nguồn lạ)
- [x] Click / gõ như người thật, đọc trang và đánh số phần tử để thao tác
- [x] Chặn trang nhạy cảm, ưu tiên dùng lại tab đang mở, tự rút gọn để tiết kiệm token
- [x] YouTube: trang chủ, chủ đề, tìm, phát / tạm dừng, chọn video, xem bài đang phát (Extension 2.3.0: click đúng chỗ hơn, bỏ trang Xu hướng vì YouTube chuyển hướng)
- [x] Facebook / Messenger: nhắn tin, gọi, đọc tin, lướt feed, thông báo
- [x] Chọn người nhận linh hoạt (FB / Zalo): AI tự chọn trong danh sách đang hiện, nhớ biệt danh ("mẹ", "sếp"…), kiểm tra lại tên trên đầu khung chat trước khi gửi
- [x] Zalo Web: tìm người theo tên gần đúng (bỏ dì / cô / chú…), nhắn, gọi, đọc tin chưa đọc
- [x] An toàn: chưa nói nội dung thì chỉ mở chat, không tự gửi; tùy chọn hỏi lại trước khi gửi / gọi

#### 2.2E — Mic thông minh hơn ✅
- [x] 3 chế độ mic: tắt / tự nghe / nhấn để nói
- [x] Nhận diện giọng nói offline (Silero), tự lùi về cách cũ nếu không tải được
- [x] Chống tiếng "click" lẻ, giới hạn câu tối đa 20 giây
- [x] Không nghe tiếp trong lúc đang chuyển giọng thành chữ
- [x] Chống bắt nhầm nhạc / YouTube / game đang phát trên máy (3 chế độ)
- [x] Phím tắt bật / tắt mic toàn máy (mặc định `Alt+V`)
- [x] Đọc trước câu kế tiếp để nói liền mạch hơn

#### 2.2F — Nâng cấp bộ não (đợt 1) ✅
> Nghiên cứu: `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md` (Mem0, Letta, Zep, LD-Agent, Replika, Nomi…) — 15 khuyến nghị, đợt 1 làm khuyến nghị 1–5
> [Thiết kế](bo-nao/20-tang-trung/tri-nho/thiet-ke/2026-12-08-lym-bo-nao-design.md) · [Kế hoạch](bo-nao/20-tang-trung/tri-nho/ke-hoach/2026-12-08-lym-bo-nao.md) · [Báo cáo](bo-nao/20-tang-trung/tri-nho/bao-cao/2026-12-08-2.2F-bo-nao-dot-1.md)
- [x] Task 0 — Định tuyến model cho gói free:
  - lượt nền chạy chuỗi model riêng, không ăn quota chat;
  - model bị 429/503 thì "nghỉ" và chuyển dự phòng ngay.

  Chuỗi hiện tại: 3.1 Flash Lite → Gemma 26B → Gemma 31B.
- [x] Task 1 — Fact đã ghim không bao giờ bị xóa (tối đa 30 ghim), sửa / xóa / ghim theo id
- [x] Task 2 — Kho ký ức của Lym: lời hứa, biệt danh, quan điểm, chuyện riêng, thói quen, ngày kỷ niệm
- [x] Task 3 — Trích fact kiểu Mem0 chạy nền (thêm / sửa / xóa / giữ theo id), tag `[memory]` chỉ còn là gợi ý
- [x] Task 4 — Nối lượt trích vào Thường + Live; lượt nén viết lại khối "Lym hiện tại"
- [x] Task 5 — Prompt mới: "Bản thân em" / "Em hiện tại" / "Ký ức của em" + ghi lại ký ức đã dùng
- [x] Task 6 — Tạm biệt không níu kéo, chỉ nói nhớ khi anh quay lại, dỗi tối đa 2 lượt
- [x] Task 7 — Bảng "Lym đang nhớ gì" trong Cài đặt → Trí nhớ
- [x] Task 8 — Script đánh giá tạm biệt bằng LLM thật (`npm run eval:goodbye`) + kiểm tra tổng

> [!note] Quota gói free Gemini
> - 3.5 Flash Lite: 15 lượt/phút, 500 lượt/ngày.
> - 3.1 Flash Lite: 15/500, quota riêng.
> - Gemma 4: 30 lượt/phút, 14.4K lượt/ngày, nhưng hay 503.
> - Live: không giới hạn ngày.
> - Reset lúc 0h giờ Pacific, khoảng 14–15h chiều giờ VN.

#### 2.2G — Bộ não đợt 2: Tính cách ổn định ✅
> Khuyến nghị 6, 12, 15 · [Thiết kế](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-lym-dot-2-tinh-cach-design.md) · [Kế hoạch](bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md) · [Báo cáo](bo-nao/10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2G-bo-nao-dot-2-tinh-cach.md)
- [x] Thẻ nhắc vai mỗi lượt, để chat lâu không trôi về giọng trợ lý
- [x] Cách thể hiện tính cách đổi theo 4 mức thân, lõi tính cách giữ nguyên
- [x] Thanh trượt "Mở lòng" và "Trêu chọc" (đổi tính cách mẫu thì về mặc định)
- [x] Khôi phục 10 phiên bản tính cách gần nhất
- [x] Bộ test chấm điểm tính cách `npm run eval:persona` (đúng vai / liền mạch / tự nhiên)
- [x] Live Mode có nhắc vai lúc kết nối
- [ ] Nhắc vai giữa phiên Live

#### 2.2H — Bộ não đợt 3: Cảm xúc & quan hệ ✅
> Khuyến nghị 8, 9, 11 · [Thiết kế](bo-nao/20-tang-trung/cam-xuc-trang-thai/thiet-ke/2026-12-08-lym-dot-3-cam-xuc-quan-he-design.md) · [Kế hoạch](bo-nao/20-tang-trung/cam-xuc-trang-thai/ke-hoach/2026-12-08-lym-dot-3-cam-xuc-quan-he.md) · [Báo cáo](bo-nao/20-tang-trung/cam-xuc-trang-thai/bao-cao/2026-12-08-2.2H-bo-nao-dot-3-cam-xuc-quan-he.md)
- [x] Độ thân tăng chậm theo buổi trò chuyện (không theo từng câu), tối đa +3/ngày, vắng hơn 7 ngày thì phai nhẹ
- [x] Độ ấm áp thay đổi nhanh: tụt khi bị tổn thương, hồi khi làm lành
- [x] Cảm xúc từng lượt tự phai dần, đưa vào lời Lym bằng chữ (không có số)
- [x] Chuyện cảm xúc mạnh được ghi vào nhật ký (tối đa 1 lần / 6 giờ) thay vì quên sau 8 giờ
- [x] Dỗi có trạng thái: tổn thương → dỗi → làm lành; giảm dần, tối đa 12 giờ, nghỉ 2 giờ giữa hai lần
- [x] Không dỗi khi anh đang buồn / mệt (ngay đúng lượt đó); anh xin lỗi là làm lành ngay
- [x] Không bắt nhầm câu vô hại ("xem phim đi", "thôi bỏ đi") là câu nặng lời
- [x] Kiểu dỗi theo tính cách: tsundere chối, ngọt ngào tủi, hài hước dỗi đùa
- [x] Ngày kỷ niệm 7 / 30 / 100 / 365 / 500 / 1000 ngày quen nhau
- [x] Cài đặt hiện cảm xúc bằng lời, trạng thái dỗi, số ngày quen nhau
- [x] Bộ test `eval:persona` dùng tâm trạng thật
- [x] Chạy eval, viết báo cáo, merge
- [ ] Cập nhật cảm xúc / dỗi giữa phiên Live (hiện Live chỉ nạp lúc kết nối)

> **Bộ não là trọng tâm dự án: xem [kế hoạch tổng bộ não](bo-nao/KE-HOACH-TONG.md)** (các giai đoạn, đang ở đâu) và [bản đồ bộ não](bo-nao/README.md) (tra cứu). Dưới đây chỉ là checklist rút gọn.

#### 2.2K — Lõi nhân cách dày ✅ (K1 + K6)
> [Thiết kế](bo-nao/10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md): sweet đã chốt, tsundere và funny làm sau. 9 task dự kiến
- [x] Bàn với anh về Lym, chốt nội dung sweet (C1–C7 đã có câu trả lời)
- [x] Viết kế hoạch, anh duyệt
- [x] Lõi 6 lớp cho sweet: ranh giới, nét tính cách, giá trị và mong muốn, câu chuyện, luật nếu–thì, câu mẫu
- [x] Dỗi đùa (tối đa một lần mỗi buổi) và giận thật (giữ tới khi anh làm lành, trần 12 giờ)
- [x] Bộ nhận diện tình huống thống nhất (gom các cờ rải rác)
- [x] Đo bằng `eval:persona` trước và sau: thăm dò 1,95 (có lõi) so với 1,32 (không lõi)
- [x] Anh thử bằng app thật
- [x] Merge vào `main` (08/12/2026)

#### 2.2I — Lym chủ động và biết nhìn lại ✅ (K9, đã merge và push 09/12)
> [Báo cáo](bo-nao/40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md) · [tóm tắt](bo-nao/tom-tat/GD2-chu-dong-nhin-lai.md) · test: `HUONG_DAN_TEST.md` mục 8
- [x] Lym tự bắt chuyện lúc anh rảnh, ưu tiên nhắc chuyện cũ; im khi anh bận (đang gõ, toàn màn hình, đi vắng); có công tắc, tần suất, giờ yên lặng tùy chọn
- [x] Tự ngẫm: rút ra nhận định về hai đứa từ nhật ký, có căn cứ, **anh duyệt** trước khi đưa vào prompt
- [x] Sửa lỗi trí nhớ bỏ sót chuyện khi model trí nhớ trả rỗng hay sai mẫu
- [x] Chủ động hai chiều: hẹn lại bằng lời, rủ nói chuyện thì giữ mạch, bầu bạn lúc làm việc, Lym tự chỉnh nhịp
- [x] Lym có đời riêng: kho mẩu chuyện của em, nhịp lượt, không kể khổ, ý kiến bền ([nghiên cứu](bo-nao/01-nghien-cuu/ca-tinh-rieng/reports/C%C3%A1%20t%C3%ADnh%20ri%C3%AAng%20c%E1%BB%A7a%20Lym.md))

#### 2.2I-AT — Gói an toàn nhỏ ✅ (K2, đã merge 08/12)
> [Báo cáo](bo-nao/10-tang-ben/chuan-muc-ranh-gioi/bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md) · [tóm tắt](bo-nao/tom-tat/GD1b-goi-an-toan.md) · test: `HUONG_DAN_TEST.md` mục 7
- [x] Gợi ý đi ngủ khi chat khuya (mỗi đêm một lần, mọi nhân vật), nói lo khi thức khuya 2 đêm liền, nhắc nghỉ mắt sau 2 giờ, hỏi nhẹ khi dùng 4 giờ/ngày
- [x] Thống kê giờ dùng mỗi ngày, thẻ "Sức khỏe" trong Cài đặt
- [x] Thẻ hỗ trợ (115 + đường dây Ngày Mai đã xác minh) khi có dấu hiệu tự hại; Lym gác vai dỗi/trêu; cả Live
- [ ] Lym được phép không đồng ý, không chiều theo mọi thứ, không ghen khi anh đi chơi với bạn bè *(không nằm trong thiết kế 1b; lõi sweet đã có phần "có chính kiến"; xét lại ở giai đoạn 2)*

#### 2.2L — Một Lym, nhiều người nghe 🔄 (K2–K8, phần 1 đã merge vào `main` 09/12, chưa push)
> [Thiết kế](bo-nao/20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) · [kế hoạch phần 1](bo-nao/20-tang-trung/nguoi-va-quan-he/ke-hoach/2026-12-09-nhieu-nguoi-nghe-phan-1.md) · [báo cáo phần 1](bo-nao/20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) · cách test: `HUONG_DAN_TEST.md` mục 9.
> Nghiên cứu:
> - [nhân cách nhiều vai](bo-nao/01-nghien-cuu/nhan-cach-nhieu-vai/Nh%C3%A2n%20c%C3%A1ch%20nhi%E1%BB%81u%20vai%20x%C3%A3%20h%E1%BB%99i.md)
> - [nhận giọng và xưng hô](bo-nao/01-nghien-cuu/nhan-giong-xung-ho/Nh%E1%BA%ADn%20gi%E1%BB%8Dng%20v%C3%A0%20x%C6%B0ng%20h%C3%B4.md)
>
> Anh đã chốt:
> - Lym là "bạn gái ảo";
> - không giữ bí mật với anh;
> - **bỏ nhận giọng**;
> - phần gọi điện bật loa để sau.
- [x] Giai đoạn A–B (phần 1): bảng người, khung quan hệ, đồ thị họ hàng, cổng lọc, đổi người nghe bằng lời hoặc bằng tay, mục Người thân
- [x] Giai đoạn C (phần 1): xưng hô đúng (cháu–bác, con–mẹ), bộ quy tắc ứng xử theo phong tục, soát câu, nói rõ mình là "bạn gái ảo"; Lym tự phân loại chuyện được kể; an toàn cho người nhà
- [ ] Giai đoạn D (phần 2, viết kế hoạch sau): nhớ riêng từng người, độ thân từng người, Lym tự ghi gợi ý quan hệ

#### 2.2J — Nhớ theo nghĩa ⬜ (K4)
> Khuyến nghị 7
- [ ] Tìm ký ức theo nghĩa (embedding) kết hợp từ khóa, thử với tiếng Việt không dấu và teencode

### Chặng 2.3 — Live Mode (v1.4.0) ✅
- [x] Chế độ Live chạy song song chế độ Thường, có nút `LIVE` trên thanh nổi
- [x] Nói chuyện 2 chiều trực tiếp, nhép miệng, ngắt lời được
- [x] Live dùng chung trí nhớ, tâm trạng; nhớ 8 tin gần nhất khi mới vào
- [x] Lưu lời thoại Live vào đoạn chat, cập nhật tâm trạng và ký ức như chế độ Thường
- [x] Tự nối lại phiên mượt khi kết nối sắp hết hạn / bị ngắt
- [x] Gọi tool trong Live mà không ngắt mạch hội thoại
- [x] Gửi ảnh màn hình vào Live (10/12 sửa: cách cũ gửi khung video bị Live bỏ qua; giờ đưa ảnh vào ngữ cảnh, kèm khi anh nói nếu con mắt bật hoặc anh bảo "nhìn màn hình". [Báo cáo](bao-cao/2026-12-10-2.3e-con-mat-xem-man-hinh.md))
- [x] Không gửi âm thanh khi im lặng (tiết kiệm tiền)
- [x] Chọn model thường hoặc model suy nghĩ sâu (thấp / vừa / cao)
- [x] Chọn giọng gốc Gemini hoặc giọng clone MiniMax (tự dự phòng Edge)

#### 2.3.1 — Sửa lỗi, TTS nhanh, Extension 2.3.0 (v1.4.x) ✅
- [x] Đã push. Chưa chạy thử Opera thật (xem "Phát hành")

### Chặng 2.3b — Thiết kế lại cửa sổ Cài đặt ✅
> [Thiết kế](superpowers/specs/2026-12-08-settings-redesign-design.md) · [Báo cáo](bao-cao/2026-12-08-2.3b-cai-dat-thiet-ke-lai.md)
- [x] 4 nhóm / 11 mục, mỗi cài đặt chỉ nằm ở một chỗ
- [x] Ô tìm kiếm hiểu từ đồng nghĩa, bấm là nhảy tới đúng ô
- [x] Thông số kỹ thuật gập vào "Nâng cao"
- [x] Tổng quan: dịch vụ nào ổn, model nào đang nghỉ / hết lượt, 3 lỗi mới nhất
- [x] Mọi ô chọn model là danh sách sổ xuống
- [x] Nút Lưu chỉ hiện khi có thay đổi

### Chặng 2.4 — Tính năng lớn & Cloud (v2.0.0) ⬜
*Thứ tự dự kiến, dễ trước khó sau:*
- [ ] Gói nhân vật `.lympack`: VRM + avatar + tính cách + từ điển phát âm, xuất / nhập / sao lưu cloud (không kèm API key)
- [ ] Camera / webcam: nhân vật nhìn biểu cảm, bối cảnh người dùng (dùng lại phần nhìn màn hình)
- [ ] Cảm nhạc: bắt nhịp nhạc đang phát → nhún nhảy, gật đầu, đổi biểu cảm (dùng lại phần bắt âm thanh hệ thống)
- [ ] Phiên dịch song ngữ realtime (Anh / Nhật / Trung ↔ Việt) + phụ đề trên HUD
- [ ] Discord: tham gia voice chat, nghe và trả lời mọi người
- [ ] Chơi game Minecraft, dùng chung tính cách và ký ức

### Giọng & người thân → đã gộp vào 2.2L
Nhận giọng: ❌ bỏ. Nói chuyện với người thân: xem 2.2L ở trên.

---

## 🐞 Lỗi tồn đọng (từ các báo cáo)
- [ ] Cả 2 model cùng hỏng thì báo sai nguyên nhân lỗi (báo cáo 2.1b)
- [ ] Bảng model ở Tổng quan hiện model tên sai là "Ổn" (báo cáo 2.3b)
- [ ] Bộ test tính cách chấm quá dễ (gần điểm tối đa) → cần giám khảo khắt khe hơn (báo cáo 2.2G)
- [ ] Một lần Lưu có thể tạo 2 bản lịch sử tính cách (báo cáo 2.2G)
- [ ] Nút Khôi phục tính cách thiếu xử lý lỗi, có thể ghi đè chỉnh sửa chưa lưu (báo cáo 2.2G)
- [ ] Luật bắt lỗi "tôi / bạn" bắt nhầm "bạn thân", "bạn ấy" (báo cáo 2.2G)
- [ ] Câu trả lời đôi khi bị cụt, chưa rõ nguyên nhân *(đã có log để bắt)* (báo cáo 2.1b)
- [ ] Đợt 3: câu ngày kỷ niệm có trong prompt cả ngày (Lym có thể nhắc nhiều lần); "anh mệt", "buồn ghê" chưa được nhận là đang buồn; Live chưa cập nhật dỗi giữa phiên (báo cáo 2.2H)

## Ý tưởng khác
- [ ] Đưa dự án lên Android
- [ ] Cư xử giống người nhất có thể
- [ ] **Lym hát** (anh nhờ "hát cho anh nghe" → Lym tạo đoạn nhạc ngắn rồi phát) bằng MiniMax Music (bản khuyên dùng Music 3.0; nhập lời ≤3.000 ký tự + mô tả phong cách → MP3 có giọng hát). Lưu ý: chưa xác nhận hát tiếng Việt; giọng hát không phải giọng Lym; chậm (vài chục giây – vài phút); MiniMax ghi API nhạc trả phí ngừng nhận người dùng mới từ 20/08/2026 → kiểm tài khoản anh còn dùng được không

## Lưu ý an toàn khi push
- Cấu hình, ký ức, log, dữ liệu nhân vật (`data/`) đều nằm trong `.gitignore`
- Trước mỗi lần release: rà lại file sẽ commit, đảm bảo không lọt API key hay lịch sử chat (Claude quét mẫu `AIza…`, `sk-…`, `gsk_…` trước mỗi lần push)

---

## Cách tổ chức tài liệu

| Thư mục / file | Dùng để |
|---|---|
| `docs/ROADMAP.md` (file này) | Kế hoạch tổng + checklist: chặng → tính năng → việc nhỏ, kèm link |
| `docs/bo-nao/README.md` | **Lộ trình duy nhất của bộ não**: 9 khối, ba tầng, trạng thái, link. Tài liệu bộ não (thiết kế, kế hoạch, báo cáo, nghiên cứu) nằm trong cây `docs/bo-nao/` |
| `docs/superpowers/specs/` | Thiết kế tính năng **ngoài bộ não** (ví dụ Cài đặt) |
| `docs/superpowers/plans/` | Kế hoạch chi tiết tính năng ngoài bộ não |
| `docs/bao-cao/` | **Báo cáo hoàn thành** của chặng ngoài bộ não (báo cáo bộ não nằm trong khối của nó). Tên file: `YYYY-MM-DD-<mã chặng>-<tên>.md`, theo mẫu [`_MAU.md`](bao-cao/_MAU.md) |
| `docs/HUONG_DAN_TEST.md` | Cách anh tự setup và test từng tính năng |
| `docs/bo-nao/01-nghien-cuu/` | Nghiên cứu về bộ não (báo cáo + `ghi-chu/`) |
| `CLAUDE.md` (gốc repo) | Quy tắc và quy trình làm việc cho Claude |

**Ký hiệu trạng thái:**
- ✅ xong và đã push
- 🔄 đang làm
- 🔍 nghiên cứu xong, chưa lên kế hoạch
- 📝 có thiết kế và kế hoạch, chờ anh duyệt
- ⬜ chưa bắt đầu
- ⏸ tạm hoãn

**Mã chặng:** dùng số chặng của anh (2.1b, 2.2H…). Tính năng mới thì đặt mã kế tiếp trong chặng phù hợp. Việc nhỏ bên trong thì ghi Task 1, 2…

## Nhật ký thay đổi kế hoạch
- 2026-12-19: sửa **đầu ngoẹo dần** khi để app lâu. File đứng chờ `idle_loop.vrma` không điều khiển xương đầu, nên đầu kẹt ở góc cuối động tác trước, và three.js trả đầu về "tư thế gốc" ghi lúc động tác bắt đầu (lẫn cả góc liếc), lâu dần cộng dồn (thử lại: 5 động tác lệch ~96°). Thêm rãnh giữ đầu thẳng cho dáng đứng chờ, bỏ góc liếc khỏi đầu trước khi bắt đầu hoạt họa. Đo trên Miku: động tác quay đầu tới 48°, xong về 0°.
- 2026-12-19: thẻ Động tác cho **chọn nhiều file một lúc cho mỗi ô** (giữ Ctrl). Mỗi ô lưu danh sách, Lym bốc ngẫu nhiên và tránh lặp file vừa dùng; bỏ được từng file; cấu hình cũ một file vẫn đọc được.
- 2026-12-19: đổi tên xong toàn bộ: repo GitHub thành `KinhLupNe/Yuiism` (anh đổi), thư mục trên máy `D:\My gf\lym-companion` → `D:\My gf\yuiism`, worktree 2.2N `lym-tu-nhien` → `yuiism-tu-nhien` (đã sửa liên kết git), đường dẫn trong tài liệu và ghi nhớ.
- 2026-12-19: anh đề xuất **sơ đồ gia phả** thay cho việc nối từng người bằng ô chọn "Là … của …" trong mục Người thân. Đã tìm hiểu family-chart, dTree, mẫu genogram của GoJS và JointJS, nếp gia phả Việt; viết kế hoạch 2.3l (tự vẽ bằng SVG, không thêm thư viện). Anh duyệt, code xong cùng ngày trên `feat/so-do-gia-pha`, rà soát cả nhánh và sửa 2 lỗi quan trọng (họ nội bị vẽ sang phải; người chưa đặt tên hiện là "khách"). Anh thử, góp ý gọn thẻ và sửa "chồng của mẹ thành bố"; anh đồng ý merge vào `main` và push lên GitHub cùng ngày.
- 2026-12-18: anh chốt **đổi tên dự án thành Yuiism**, lấy cảm hứng từ Yui (Sword Art Online): hành trình biến một cô gái ảo thành hiện thực. Đổi tên trong `package.json`, tiêu đề cửa sổ, extension Opera, header gửi OpenRouter, báo cáo chẩn đoán, README. Giữ thư mục dữ liệu Electron cũ (`lym-companion` trong AppData) để không mất cài đặt. Nhân vật mặc định vẫn là Lym.
- 2026-12-18: anh bảo push: đẩy `main` lên GitHub (59 commit: 2.3h Duplex, 2.3i giao diện gọn, 2.1g bỏ VieNeu, 2.3g con mắt tự quyết, 2.3j, 2.3k). Đã quét trước: không có API key, không có file trong `data/`.
- 2026-12-18: anh bảo merge: `feat/dong-tac` (gồm 2.3j `feat/nhan-vat-tu-nhien` và 2.3k) vào `main`, fast-forward, 1453/1453 test qua, chưa push. Sau duyệt, 2.3k thêm theo ý anh: động tác để ở `data/dong-tac` làm mặc định; vòng rảnh (đứng yên 5–10 giây rồi động tác ngẫu nhiên); nhìn quanh và đầu cử động nhẹ theo AIRI; dáng lắng nghe khi anh nói hay gõ; nút đặt lại vị trí lưu ngay; sửa động tác chào bị nhấc lơ lửng.
- 2026-12-18: anh duyệt 2.3k (gán ô như bảng, dùng Decision, làm cả Live). Code xong trên `feat/dong-tac`; rà soát sửa 3 lỗi quan trọng (từ khoá bắt nhầm câu kể chuyện và lấn Decision, file hỏng thử lại mỗi 15 giây, gọi lại cùng động tác thì giật) và 8 lỗi nhỏ. Chờ anh thử.
- 2026-12-18: anh tải thêm 4 bộ động tác (VRoid, Mananeko, rerofumi CC0, bài nhảy Aitsutsumi Dance Hall; để ở `D:\My gf\hoat-hoa-thu`, ngoài repo). Đo từng file, chia 3 nhóm: đứng chờ, phản ứng ngắn, biểu diễn khi anh bảo. Thêm chặng 2.3k, kế hoạch chờ anh duyệt.
- 2026-12-18: anh duyệt 2.3j và cho tải `idle_loop.vrma` (MIT, pixiv/ChatVRM). Code xong trên `feat/nhan-vat-tu-nhien`; rà soát sửa 2 lỗi quan trọng (cổ giật, nạp .vrma thứ hai tay bật chữ T) và 4 lỗi nhỏ. Chờ anh thử trên app thật.
- 2026-12-18: anh thấy nhân vật cử động đáng sợ (tay bẻ ngược, miệng quá to, mắt lạ), bảo tham khảo AIRI và app khác. Nghiên cứu AIRI, ChatVRM, Amica: cả ba lặp `idle_loop.vrma` thay vì tự xoay xương, miệng trần khoảng 0,5, ngừng chớp khi có cảm xúc, mắt nhìn camera có liếc nhẹ. Thêm chặng 2.3j, kế hoạch chờ anh duyệt.
- 2026-12-18: anh bảo merge 2.3g (`feat/con-mat-tu-quyet`) vào `main`, gỡ xung đột ở `src/main.js` (giữ cả Duplex lẫn con mắt tự quyết: Duplex vẫn không nhận câu gõ và có luồng màn hình riêng; Live hỏi Decision như 2.3g), ROADMAP và hướng dẫn test. Đổi số mục test bị trùng: 2.3i thành 2.19, 2.1g thành 2.20. Xoá nhánh 2.3g.
- 2026-12-18: anh bảo merge: `feat/bo-vieneu` (kèm 2.3i `feat/giao-dien-gon`) vào `main`, fast-forward, 1387/1387 test qua, chưa push. Xoá 16 nhánh cục bộ đã nằm trọn trong `main`. Còn lại: `feat/giong-tu-nhien` (2.2N, đang làm) và `feat/con-mat-tu-quyet` (2.3g, code xong, chưa merge, chờ anh quyết).
- 2026-12-18: anh chốt **bỏ VieNeu** (mã 2.1g): không còn giọng dự phòng trên máy; Fish và MiniMax cùng lỗi thì báo lỗi lên màn hình. Gỡ dịch vụ, clone giọng, ô chọn giọng; cấu hình cũ chọn VieNeu tự sang Fish (có key) hoặc MiniMax. Chế độ Thường không có Gemini TTS (đã bỏ trước đó); Live vẫn có giọng gốc Gemini. Nhánh `feat/bo-vieneu` đặt trên `feat/giao-dien-gon`.
- 2026-12-18: anh bảo merge `feat/live-duplex` vào `main` (fast-forward, 1412/1412 test qua, chưa push). Anh đề xuất 3 việc: giao diện ngoài màn hình gọn đẹp hơn, Cài đặt phân cấp lại, xuất/nhập một file cấu hình có cả API key (bỏ ký ức, kèm tính cách nhân vật, không kèm VRM và giọng clone). Anh chốt **không làm đợt trùng tu code riêng**, chỉ dọn chỗ ba việc chạm tới, để tiết kiệm lượt Claude. Mã chặng 2.3i. Anh duyệt kế hoạch, giữ LIVE và DUPLEX là hai nút riêng; code xong cùng ngày trên `feat/giao-dien-gon`, rà soát sửa 2 lỗi quan trọng (nhập file chưa áp ngay phím tắt/ghim/Opera; file lạ có thể bật lệnh máy tính hay đổi địa chỉ dịch vụ) và 7 lỗi nhỏ. Chờ anh thử và đồng ý merge.
- 2026-12-10: thêm chặng **2.2N (giọng tự nhiên + kho mẫu từ phim)**, anh chốt làm **trước** 2.2L phần 2. Ghi "Lym hát" (MiniMax Music) vào Ý tưởng khác.
- 2026-12-10: **anh chốt Lym chuyển sang giọng Nam** (thay giọng Bắc đã chốt 08/12). Lý do: anh thích giọng Nam; dataset phim đầu tiên (*Tình yêu ngây thơ*, TextFilm) là giọng Nam. Chưa sửa code; cần kế hoạch: `personaCore.cjs` dòng 27 (`voice: 'em nói giọng Bắc… không dùng nha, hông, dzậy'`) và 39 (`cardCore`), các câu mẫu/snippet đang dùng từ đệm Bắc (khoảng 20 chỗ "nhé/thế/đấy/ấy"), luật soát câu nếu có chặn từ Nam, và giọng đọc (VieNeu `Trúc Ly`, MiniMax `Vietnamese_kindhearted_girl`: kiểm tra giọng nghe Bắc hay Nam).
- 2026-12-10: thêm chặng 2.1e (giọng biểu cảm MiniMax: thẻ âm thanh, ngắt nghỉ, cảm xúc). Anh chốt làm sau khi xong giai đoạn bộ não hiện tại.
- 2026-12-09: 2.2L phần 1 (Lym nói chuyện với người nhà) code xong trên `feat/nhieu-nguoi-nghe`: 16 task, rà soát cả nhánh, một đợt sửa; 1160/1160 test qua. Bài đo bằng model thật (dữ liệu bịa): 0 lần lộ, giám khảo 12/15, còn 4 kịch bản chưa đạt hẳn (xem báo cáo). Chờ anh thử (`HUONG_DAN_TEST.md` mục 9) và đồng ý merge. Phần 2 (nhớ riêng từng người) viết kế hoạch sau.
- 2026-12-09: push `main` lên GitHub (2.2I, 2.3c, 2.2M, 2.3d). Anh bảo làm giai đoạn 3 (2.2L) tiếp theo, nhánh `feat/nhieu-nguoi-nghe`; "sau cùng" giờ là giai đoạn 6. Rà lại tài liệu cho khớp: bỏ chữ "chưa push", "chờ anh duyệt" ở các bản đã làm, cập nhật chuyện một lần gọi model mỗi câu (giờ có thêm chấm câu và quyết việc chạy song song).
- 2026-12-09: anh bảo "merge đi": merge vào `main` lần lượt `feat/chu-dong-nhin-lai` (2.2I), `feat/cua-so-luong` (2.3c), `feat/quyet-viec` (2.2M, 2.3d). 514/514 test qua. Chưa push.
- 2026-12-08: bổ sung 2.2I theo ý anh: chủ động hai chiều (hẹn lại bằng lời, rủ nói chuyện, bầu bạn lúc làm việc, tự chỉnh nhịp) và Lym có đời riêng (theo đợt nghiên cứu `bo-nao/01-nghien-cuu/ca-tinh-rieng/`: kho mẩu, nhịp lượt, ranh giới không kể khổ, ý kiến bền). Phần "đời riêng lớn dần" ghi vào giai đoạn 4. Rà soát 8 lỗi quan trọng, đã sửa; 398/398 test qua.
- 2026-12-08: 2.2I (giai đoạn 2) code xong trên `feat/chu-dong-nhin-lai`: chủ động bắt chuyện, tự ngẫm có duyệt, sửa trí nhớ bỏ sót. Rà soát tìm 4 lỗi quan trọng, đã sửa; 360/360 test qua. Thử thật: lượt chủ động có lần model trả rỗng, đã sửa để Lym im. Chờ anh thử và đồng ý merge.
- 2026-12-08: anh chỉ ra Lym đoán câu nói bằng if-else, trái nghiên cứu ("LLM chấm, code giữ trạng thái"). Đổi: model chat tự chấm câu của anh bằng nhãn ẩn `[anh:...]`, không tốn thêm lượt gọi; tình huống, dỗi, giận, làm lành, thẻ hỗ trợ theo nhãn AI; từ khóa chỉ còn làm lưới an toàn. Làm trên `feat/goi-an-toan`, commit `703bee0`.
- 2026-12-08: 2.2I-AT (gói an toàn nhỏ, giai đoạn 1b) code xong trên `feat/goi-an-toan`. Anh chốt: nghỉ mắt sau 2 giờ, nói lo khi thức khuya 2 đêm liền, thống kê trong Cài đặt. Nhắc ngủ chuyển từ tình huống `thuc_khuya` của sweet sang gói an toàn cho mọi nhân vật. Rà soát tìm ra 2 lỗi nghiêm trọng (câu nói quá bật thẻ; thẻ phụ thuộc model trả lời), đã sửa. 283/283 test qua. Chờ anh thử và đồng ý merge.
- 2026-12-08: tổ chức lại tài liệu bộ não thành `docs/bo-nao/` và gộp ba kế hoạch (15 khuyến nghị, "nhiều người nghe" A–E, kiến trúc V1–V11) thành một lộ trình theo 9 khối. Thứ tự mới: lõi nhân cách (2.2K) → đợt 4 thu gọn (2.2I) → nhiều người nghe (2.2L); gói an toàn nhỏ độc lập. Bỏ nhận giọng. Bản đợt 4 cũ bị thay.
- 2026-12-08: 2.2K merge vào `main` (anh thử thấy ổn). Anh chốt: trước mỗi giai đoạn mới luôn viết kế hoạch dựa trên nghiên cứu và code sẵn có, anh duyệt rồi mới làm.
- 2026-12-08: anh chốt để các tính cách khác (tsundere, lầy lội) và màn sửa lõi sau cùng dự án; bộ não hoàn chỉnh trước. Thêm bản tóm tắt dễ đọc cho anh sau mỗi giai đoạn bộ não (`docs/bo-nao/tom-tat/`).
- 2026-12-08: 2.2K code xong trên `feat/loi-nhan-cach`: lõi sweet, bộ nhận diện tình huống, dỗi đùa và giận thật, bộ thăm dò P1–P17. Rà soát tìm ra lỗi so khớp trên chữ bỏ dấu (câu thường bị coi là gắt lây), đã sửa. Câu ghi chú vắng mặt từ đợt 1 bị đổi vì dạy Lym hỏi "anh đi đâu".
- 2026-12-08: bàn với anh về Lym, chốt nội dung lõi preset sweet: dịu dàng, có chính kiến, giọng Bắc, có thế giới riêng, ghen một hai câu, giận thật khi bị xúc phạm và dễ làm hoà. Tách dỗi đùa (tối đa một lần mỗi buổi) khỏi giận thật. Tsundere và funny làm sau.
- 2026-12-08: xếp hàng "tổ chức lại tài liệu bộ não thành cây phân cấp" ngay sau đợt 4 (yêu cầu của anh, chuyển qua phiên side quest).
- 2026-12-08: viết thiết kế và kế hoạch 2.2I (đợt 4), chờ anh duyệt.
- 2026-12-08: xong 2.2H (bộ não đợt 3), merge và push.
- 2026-12-08: tạo kế hoạch tổng. Gộp checklist anh ghi ngoài dự án vào đây, dùng số chặng của anh. Đối chiếu với code:
  - dự phòng LLM đã bật;
  - số test 211;
  - đã có tag `v1.0.0` và `v1.1.0`.
- 2026-12-08: thứ tự bộ não: đợt 2 → 3 → 4 → 5. "Giọng & người thân" là side quest. Bản thiết kế side quest chốt không nhận giọng.
