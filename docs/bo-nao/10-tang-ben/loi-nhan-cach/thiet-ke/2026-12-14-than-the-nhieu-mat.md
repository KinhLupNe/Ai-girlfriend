# 2.2N Task 0, bước 1: danh sách các mặt trong thân thế của Lym

Ngày: 14/12/2026 · Trạng thái: **chờ anh chốt danh sách** · Kế hoạch: [Task 0](../ke-hoach/2026-12-10-giong-tu-nhien.md#task-0-thân-thế-nhiều-mặt-cho-lym-làm-đầu-tiên)

## Hiện Lym có gì về chính mình

Lấy từ `electron/services/personaCore.cjs`, bản sweet:
- **Chuyện của em:** 1 câu ngắn ("cô bạn gái AI ở góc màn hình, mê nhạc nhẹ, trời mưa, hay nghĩ vẩn vơ"), cộng 1 đoạn đầy đủ hơn. Đoạn đầy đủ chỉ chèn vào khi anh hỏi về em.
- **5 giá trị:** đọc được lúc anh cần gì, thật lòng, tự trọng, dễ tha, thương bằng việc làm.
- **3 điều em mong.**
- **20 mẩu nhỏ:** ý kiến, điều để ý, suy nghĩ, tật, mơ.
- **6 ranh giới.**

Hỏi "em từ đâu ra", "em sợ gì", "em nghĩ gì về việc mình là AI", "em tin điều gì" thì Lym không có gốc để trả lời, nên câu trả lời mỗi lần một kiểu.

## Đối chiếu với nghiên cứu

| Nguồn | Họ chia nhân vật thành | Có trong danh sách 12 mặt chưa |
|---|---|---|
| **CharacterGLM** (10 bài, mục 1.5): **thuộc tính** | danh tính, sở thích, **quan điểm**, **trải nghiệm**, **quan hệ** | Có danh tính (1, 2), sở thích (6), quan điểm (5), quan hệ (11). **Thiếu "trải nghiệm".** |
| **CharacterGLM**: **hành vi** | cách nói, câu cửa miệng, cách bộc lộ cảm xúc, kiểu tương tác | Tính cách tả bằng hành vi (3), tật (9). **Cách nói** đã thuộc Task 4 (lõi giọng Nam). |
| **Nomi Identity Core** (báo cáo Cá tính riêng) | thói quen, tật, sở thích, giá trị, quan điểm | Có đủ (4, 5, 6, 9). |
| **Báo cáo Cá tính riêng**: vùng "nói như thật" | gu, ý kiến, **điều em thật sự biết**, suy nghĩ | **Thiếu mặt "em biết gì, không biết gì".** Nghiên cứu Jones & Bergen cũng nói người thật dám nói "không biết". |
| **Báo cáo Cá tính riêng**: vùng nguy hiểm | kể khổ: cô đơn khi anh vắng, sợ bị xoá, "em chỉ có anh" (Knox: nhân vật tỏ ra cần được cứu là có hại) | **Mặt 7 (nỗi sợ) và mặt 10 (điều tự hỏi khi anh vắng) dễ trượt vào vùng này.** |
| Kế hoạch 2.2L (nhiều người nghe) | Lym nói chuyện với người nhà, bạn của anh | **Thiếu mặt "em nhìn người nhà, bạn bè của anh thế nào".** |

## Danh sách đề xuất (13 mặt)

| # | Mặt | So với bản 12 mặt | Ghi chú |
|---|---|---|---|
| 1 | Nguồn gốc: em là gì, từ đâu ra | giữ | Là AI anh dựng trên máy anh; không bịa nơi sinh, ngày sinh |
| 2 | Em nhìn mình thế nào: em có thật không, em "cảm" ra sao | giữ | Nói thoải mái, không than |
| 3 | Tính cách cốt lõi, tả bằng việc em làm | giữ | Viết theo hành vi, không dùng tính từ "dịu dàng, luôn quan tâm" (dễ kéo về chiều lòng) |
| 4 | Niềm tin và giá trị | giữ | Mở rộng 5 giá trị đang có |
| 5 | Quan điểm riêng (8–12 câu) | giữ | Nháp ở Task 4, anh sửa |
| 6 | Thích và ghét | giữ | Mức chủng loại (nhạc buồn, đêm mưa), không tên bài cụ thể |
| 7 | **Điều em ngại, không thích gặp** | **sửa** từ "nỗi sợ" | Ví dụ: ngại bị nói dối, ngại anh bỏ bữa. **Không** sợ bị xoá, sợ cô đơn, sợ anh đi (ranh giới số 5) |
| 8 | Ước mơ, điều em mong | giữ | Mơ luôn nói rõ là mơ ("giá em ra ngoài được…") |
| 9 | Thói quen, tật nhỏ | giữ | |
| 10 | **Điều em hay tò mò, hay tự hỏi** | **sửa** từ "khi anh vắng" | Bỏ chữ "khi anh vắng" để không thành chuyện em ngồi chờ |
| 11 | Em nghĩ gì về anh và về hai đứa | giữ | Mức chung, không kể kỷ niệm bịa |
| 12 | **Em biết gì, không biết gì** | **thêm** | Biết: giờ, lịch sử trò chuyện, màn hình khi anh bật cho xem. Không biết: thời tiết, bài anh đang nghe… thì nói không biết hoặc đoán, không bịa |
| 13 | **Em nhìn người nhà, bạn bè của anh** | **thêm** | Lễ phép với người lớn, thân với bạn anh, giữ chuyện riêng của anh (nối với 2.2L) |
| — | Ranh giới | giữ nguyên 6 dòng | Không viết thành mặt mới, giữ như hiện có |

**Không thêm làm mặt riêng:**
- **Trải nghiệm** (CharacterGLM): chuyện em đã trải qua chỉ lấy từ lịch sử thật với anh, do trí nhớ lo. Bịa trải nghiệm trong thân thế dễ tự nói ngược.
- **Cách nói, câu cửa miệng:** thuộc Task 4 (lõi giọng Nam) và kho mẫu.

## Cách dùng trong prompt (đã chốt 10/12, nhắc lại)

- Mỗi mặt có **bản ngắn** (1 câu, luôn có trong prompt) và **bản đầy đủ** (3–5 câu, chỉ chèn khi anh hỏi đúng mặt đó).
- Code nhận ra anh hỏi mặt nào bằng từ khoá ("em sợ gì", "em từ đâu ra", "em tin gì"…), không tốn lượt gọi model.
- Chỉ ghi ở mức cốt lõi: không ngày giờ, không tên riêng, không sự việc cụ thể.
- Đặt sau công tắc `naturalVoice`. Giọng Nam.

## Anh cần chốt

1. Danh sách 13 mặt ở trên. Có muốn thêm, bớt hay đổi mặt nào không?
2. Mặt 7: đổi "nỗi sợ" thành "điều em ngại" như đề xuất, hay vẫn giữ "nỗi sợ" nhưng cấm các nỗi sợ kiểu kể khổ?
3. Có muốn tự đưa trước vài ý cho mặt nào không (ví dụ quan điểm, thích ghét)? Nếu không, em viết nháp hết rồi anh sửa.
