# Kế hoạch tổng: dựng bộ não Lym

> **Bộ não là trọng tâm của dự án.** File này là kế hoạch các bước lớn, dựng theo **kiến trúc 9 khối** rút ra từ nghiên cứu. Không có code.
> Mỗi giai đoạn ghi rõ: xây khối nào, tới mức nào, dựa trên bài nào, và anh sẽ thấy Lym làm được gì.
>
> - Muốn biết **đang ở đâu, làm gì tiếp, bộ não đầy tới đâu** → đọc file này.
> - Muốn biết **vì sao kiến trúc như vậy, bằng chứng mạnh yếu ra sao** → [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md).
> - Muốn tra **tài liệu chi tiết của từng khối nằm đâu** → [bản đồ bộ não](README.md).
> - Kế hoạch toàn app (giọng nói, giao diện, phát hành) → [`docs/ROADMAP.md`](../ROADMAP.md).
>
> Cập nhật: 10/12/2026.

---

## Đang ở đâu

| | |
|---|---|
| **Vừa xong** | **Giai đoạn 3, phần 1: Lym nói chuyện với người nhà**, đã merge và push lên GitHub (10/12/2026), chờ anh thử. 1160/1160 test qua; bài đo thật 0 lần lộ chuyện riêng. [Báo cáo](20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) |
| **Bước kế** | Làm **chặng 2.2N: giọng tự nhiên và kho mẫu từ phim** theo [kế hoạch anh đã chốt 10/12](10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-10-giong-tu-nhien.md) ([thiết kế](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-10-giong-tu-nhien-design.md)), nhánh `feat/giong-tu-nhien`; kho mẫu 300 mẩu trước. Sau 2.2N mới tới **giai đoạn 3, phần 2** |
| **Chờ anh** | Thử giai đoạn 3 phần 1 (hướng dẫn test mục 9); thử giai đoạn 2 và 2.2M bằng app thật (mục 8 và 2.7) |

---

## 1. Kiến trúc: bộ não gồm những gì

Mười bài nghiên cứu (PersonaOS, SPIN, Social Agents, EP-Mem, Collaborative Memory, Agentopia, Generative Agents, SOTOPIA, Social World Model, Structured Personality) cùng chỉ về một kiến trúc: **chia bộ não thành nhiều phần, mỗi phần đổi với tốc độ khác nhau**, giống một người thật. Chi tiết và bằng chứng ở [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md), mục 3–4 và 7.

### Chín khối, bốn tầng

| Tầng | Khối | Là gì | Ví dụ ở người thật |
|---|---|---|---|
| **Bền** (đổi theo tháng, chỉ khi anh đồng ý) | **K1. Lõi nhân cách** | Lym là ai: tính cách, điều coi trọng, mong muốn, câu chuyện về mình, cách phản ứng quen thuộc | Tính nết của một người |
| | **K2. Chuẩn mực và ranh giới** | Điều không bao giờ làm; lễ phép, xưng hô theo vai vế. Do code giữ | Phép lịch sự, giới hạn đạo đức |
| **Trung** (đổi theo ngày, theo buổi) | **K3. Người và quan hệ** | Ai là ai, là gì của nhau, Lym gọi họ thế nào, thân tới đâu | Biết đây là mẹ người yêu |
| | **K4. Trí nhớ có địa chỉ** | Chuyện đã biết, mỗi mẩu ghi rõ về ai, ai kể, ai được nghe. Gồm cả ký ức của Lym và lời hứa | Nhớ chuyện, nhớ ai kể |
| | **K5. Trạng thái** | Tâm trạng, cảm xúc vừa rồi, độ thân, đang giận hay đã làm lành | Hôm nay đang vui hay đang dỗi |
| **Nhanh** (mỗi câu) | **K6. Tình huống** | Lúc này ai đang nói, chuyện gì đang xảy ra (buồn, trêu, xin lỗi, tạm biệt, có khách) | Nhận ra người kia đang buồn |
| | **K7. Ghép ngữ cảnh** | Gom phần liên quan của K1–K6, **lọc theo người đang nghe**, xếp thành thứ đưa cho model | Biết chuyện gì nói được với ai |
| | **K8. Nói và soát** | Model viết câu; luật soát xưng hô, độ dài, chuyện lộ, lời trái cam kết trước khi nói ra | Nghĩ trước khi nói |
| **Vòng chậm** (chạy nền) | **K9. Ghi nhớ và nhìn lại** | Sau mỗi câu: ghi trí nhớ, cập nhật trạng thái. Thỉnh thoảng: tóm tắt, rút nhận định, **đề xuất** sửa lõi; anh duyệt | Nghĩ lại về một mối quan hệ |

### Một câu trả lời đi qua bộ não thế nào

```
 anh nói ──► K6 nhận ra tình huống
                │
                ▼
     lấy phần liên quan từ:  K1 lõi · K3 người · K4 trí nhớ · K5 trạng thái
                │                         (K2 ranh giới luôn có mặt)
                ▼
            K7 lọc theo người nghe, ghép thành prompt
                │
                ▼
            K8 model nói ──► luật soát ──► câu trả lời
                                               │
                                               ▼
                                 K9 ghi lại trí nhớ, cập nhật trạng thái
                                 (thỉnh thoảng: nhìn lại, đề xuất sửa lõi → anh duyệt)
```

Ví dụ anh nói "hôm nay sếp chê anh trước cả phòng":
- **K6:** nhận ra anh bị chê và đang buồn.
- **K1:** "khi anh bị chê, em đứng về phía anh trước".
- **K4:** nhớ tuần trước anh thức mấy đêm làm bản báo cáo đó.
- **K5:** Lym đang vui, nghe vậy thì thương và bực thay anh.
- **K7:** ghép những thứ trên thành vài dòng ngắn.
- **K8:** model viết câu trả lời; luật soát độ dài, giọng.
- **K9:** ghi lại chuyện bị chê vào nhật ký.

### Ba luật của kiến trúc

1. **Dòng chảy một chiều mỗi lượt:** K6 chọn ra phần liên quan của K1–K5 → K7 lọc và ghép → K8 nói và soát → K9 ghi lại.
2. **Tầng nhanh không sửa được tầng bền.** Một câu cãi nhau làm Lym giận (K5), không làm Lym thành người khác (K1). Chỉ K9 được *đề xuất* sửa lõi, và anh quyết.
3. **Quyền nghe đi trước mọi thứ.** Không khối nào đưa dữ liệu vào prompt mà chưa qua bước lọc theo người nghe ở K7. Nghiên cứu cho thấy dặn model "đừng kể" là không đủ: GPT-4 vẫn lộ 39% số lần ([ConfAIde](https://arxiv.org/abs/2310.17884)).

### Lym khác các bài nghiên cứu ở đâu

Trong các bài, K6, K5 và một phần K8 do model tự suy nghĩ, mỗi bước một lần gọi (PersonaOS chạy 2.327 lần gọi cho một nhân vật; SPIN tốn 3 lần gọi mỗi quyết định). Lym chỉ có **một lần gọi model chat cho mỗi câu**, vì model chat trong gói miễn phí giới hạn 15 lượt mỗi phút và 500 lượt mỗi ngày. Nên với Lym:

- **Model chỉ làm một việc là nói thành lời (K8).**
- Mọi thứ khác (tình huống, trạng thái, lọc theo người nghe, soát câu, có sửa lõi không) do **code và bảng luật** quyết, rồi đưa cho model dưới dạng lời văn ngắn.

> Cập nhật 09/12/2026: ngoài lần gọi model chat, mỗi câu còn có hai lần gọi nhỏ chạy song song, không làm chậm câu trả lời: chấm câu của anh để nhận tình huống (chuỗi riêng 3.1 Flash Lite → Gemma, từ Bổ sung 2 của 2.2I) và quyết việc (Gemini Decision 1, chặng 2.2M). Mỗi model có hạn mức riêng: 3.1 Flash Lite cũng 15 lượt/phút, 500 lượt/ngày; Gemma 4 30/phút, 14.400/ngày; Decision 1 200/phút, 10.000/ngày.

Cái giá chấp nhận được: chính PersonaOS cho thấy bộ máy suy nghĩ nhiều bước chỉ hơn một lõi viết kỹ 0,03 điểm (4,48 so với 4,45). Thứ tạo khác biệt lớn là lõi có viết kỹ hay không (3,76 lên 4,45).

---

## 2. Bộ não đầy tới đâu

Mức: ⬜ chưa có · ◔ có một ít, rải rác · ◑ có phần chính · ● đủ theo kiến trúc (với giới hạn một lần gọi). Các mức là ước lượng của mình, dựa trên mục 5 của kiến trúc tổng quát (Lym đã có gì, còn thiếu gì).

K5 chỉ đủ sau giai đoạn 3 (nhiều người nghe), vì kiến trúc cần trạng thái và độ thân riêng cho từng người, không chỉ với anh.

| Khối | Trước GĐ1 | Sau GĐ1 | Sau GĐ2 | Sau GĐ3 | Sau GĐ4 | Sau GĐ6 |
|---|---|---|---|---|---|---|
| K1. Lõi nhân cách | ◔ | ◑ | ◑ | ◑ | ◑ | ● |
| K2. Chuẩn mực, ranh giới | ◔ | ◑ | ◑ | ● | ● | ● |
| K3. Người và quan hệ | ⬜ | ⬜ | ⬜ | ● | ● | ● |
| K4. Trí nhớ có địa chỉ | ◑ | ◑ | ◑ | ◑ | ● | ● |
| K5. Trạng thái | ◑ | ◑ | ◑ | ● | ● | ● |
| K6. Tình huống | ◔ | ◑ | ◑ | ● | ● | ● |
| K7. Ghép ngữ cảnh | ◑ | ◑ | ◑ | ● | ● | ● |
| K8. Nói và soát | ◔ | ◔ | ◔ | ◑ | ● | ● |
| K9. Ghi nhớ và nhìn lại | ◔ | ◔ | ◑ | ◑ | ● | ● |

Gói an toàn (GĐ1b) nâng thêm K2 bất cứ lúc nào nó được làm. GĐ5 (để xa) chỉ là phần mở rộng, không đổi bảng này. K1 chỉ đủ ở GĐ6, khi tsundere và lầy lội cũng có lõi dày.

**Khối nào được giai đoạn nào xây:**

| Giai đoạn | Xây chính | Đụng thêm |
|---|---|---|
| 0. Nền móng ✅ | K4, K5 | K1, K2, K7, K8, K9 |
| 1. Lym là ai ✅ | **K1, K6** | K2, K5 |
| 1b. Gói an toàn ✅ | **K2** | K6 |
| 2. Chủ động và nhìn lại | **K9** | K6 |
| 3. Nhiều người nghe | **K3, K7, K8** | K2, K4, K5, K6 |
| 4. Lớn lên theo thời gian | **K4, K9** | K1, K8 |
| 5. Để xa | K6, K7, K8 | |
| 6. Các tính cách khác | **K1** | K9 (lịch sử phiên bản) |

---

## 3. Cách làm một giai đoạn

Giai đoạn nào cũng qua tám bước. Chỉ bước 4 mới đụng tới code.

1. **Bàn:** hỏi anh những gì chỉ anh trả lời được (Lym là ai, anh muốn gì). Phần kỹ thuật và an toàn thì tự quyết theo nghiên cứu.
2. **Thiết kế:** vì sao, làm gì, không làm gì, quyết định nào của ai, **dựa trên bài nào**.
3. **Kế hoạch:** chia việc nhỏ. **Luôn viết trước khi bắt đầu giai đoạn, anh duyệt rồi mới làm.** Kế hoạch phải dựa trên tài liệu nghiên cứu trong dự án (`00-kien-truc/`, `01-nghien-cuu/`) và code sẵn có: đọc code liên quan trước, ghi rõ dựa vào bài nào, dùng lại phần nào, sửa file nào (anh chốt 08/12/2026).
4. **Làm:** trên nhánh riêng, viết bài kiểm tra trước rồi mới viết code.
5. **Đo, nhưng tiết kiệm:** anh dùng gói miễn phí và cần hạn mức để chat với Lym. Bài đo bằng model thật chỉ chạy vài câu để kiểm, thấy ổn thì dừng; thước đo chính là anh dùng thử.
6. **Báo cáo:** đã làm gì, đo được gì, còn lỗi gì (bản kỹ thuật).
7. **Tóm tắt cho anh:** bản dễ đọc ở [`tom-tat/`](tom-tat/), viết bằng lời thường: Lym giờ làm được gì, ví dụ cụ thể, còn thiếu gì. Mẫu: [giai đoạn 1](tom-tat/GD1-lym-la-ai.md).
8. **Merge:** chỉ khi anh đồng ý.

---

## 4. Các giai đoạn

| # | Giai đoạn | Khối chính | Mã chặng | Trạng thái |
|---|---|---|---|---|
| 0 | Nền móng | K4, K5 | 2.2F, 2.2G, 2.2H | ✅ |
| 1 | **Lym là ai** | K1, K6 | 2.2K | ✅ |
| 1b | Gói an toàn nhỏ | K2 | 2.2I-AT | ✅ đã merge |
| 2 | Lym chủ động và biết nhìn lại | K9 | 2.2I | ✅ đã merge, push 09/12 |
| 3 | Một Lym, nhiều người nghe | K3, K7, K8 | 2.2L | 🔄 phần 1 đã merge 09/12, chờ anh thử; phần 2 chưa |
| 4 | Lym lớn lên theo thời gian | K4, K9 | 2.2J, V7–V9 | ⬜ |
| 5 | Để xa | K6, K7, K8 | V10, V11 | ⬜ |
| 6 | Các tính cách khác (tsundere, lầy lội), màn sửa lõi | K1 | 2.2K-2 | ⬜ sau cùng |

Vì sao thứ tự này:
- **Lõi trước** vì bằng chứng mạnh nhất, rẻ nhất (không tốn lượt gọi), và mọi giai đoạn sau đều nói bằng giọng của lõi.
- **Nhiều người nghe sau giai đoạn 2** vì lớn nhất, đụng nhiều khối nhất. Lúc đầu xếp sau cùng; từ 09/12/2026 là bước kế tiếp, "sau cùng" giờ là giai đoạn 6. Bản kiến trúc gốc đề xuất làm nó trước để tránh rủi ro lộ chuyện khi đưa máy cho mẹ; anh đã đổi vì chưa cần nói chuyện với người nhà sớm.
- **Gói an toàn** nhỏ và độc lập, chen vào lúc nào cũng được.
- **Các tính cách khác sau cùng:** anh chốt 08/12/2026, bộ não phải hoàn chỉnh trước. Trong lúc đó chỉ preset ngọt ngào có lõi dày.

---

### Giai đoạn 0: Nền móng ✅

| Khối | Đã xây |
|---|---|
| **K4 Trí nhớ** | Lượt nền trích fact kiểu Mem0; fact ghim không bị cắt; ký ức của Lym (lời hứa, biệt danh, chuyện đùa, kỷ niệm); bảng "Lym đang nhớ gì" (đợt 1) |
| **K5 Trạng thái** | Độ thân tăng theo buổi, độ ấm, cảm xúc nhanh nói bằng lời, dỗi và làm lành, ngày kỷ niệm (đợt 3) |
| K1 Lõi | Thẻ nhắc vai sát cuối prompt chống trôi vai; cách thể hiện đổi theo độ thân; lịch sử 10 phiên bản (đợt 2) |
| K2 Ranh giới | Tạm biệt không níu kéo; dỗi có giới hạn, không dỗi khi anh buồn; gói an toàn (nhắc ngủ, nghỉ mắt, thống kê, thẻ hỗ trợ khi có dấu hiệu tự hại; đã merge) |
| K7 Ghép ngữ cảnh | System prompt, thẻ nhắc vai, lịch sử: đã là ba lớp, chỉ chưa gọi tên |
| K8 Nói và soát | Lọc lệnh công cụ giả, ghi lại câu bị cắt (chặng 2.1b) |
| K9 Vòng chậm | Lượt nền trích fact, nén ký ức, viết lại "Lym hiện tại" |

**Căn cứ:** Generative Agents, Mem0, Letta, LD-Agent (trí nhớ); Sentipolis, ALMA, Humanoid Agents (cảm xúc nhiều thang thời gian); nghiên cứu trôi vai trong 8 lượt; HBS về lời tạm biệt thao túng.

**Báo cáo:** [đợt 1](20-tang-trung/tri-nho/bao-cao/2026-12-08-2.2F-bo-nao-dot-1.md) · [đợt 2](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2G-bo-nao-dot-2-tinh-cach.md) · [đợt 3](20-tang-trung/cam-xuc-trang-thai/bao-cao/2026-12-08-2.2H-bo-nao-dot-3-cam-xuc-quan-he.md)

---

### Giai đoạn 1: Lym là ai ✅

**Xây khối:**
- **K1 Lõi nhân cách:** từ bốn dòng lên sáu lớp: ranh giới, nét tính cách, giá trị và mong muốn, câu chuyện và thế giới riêng, luật nếu–thì, câu mẫu. Chỉ preset sweet.
- **K6 Tình huống:** gom các tín hiệu đang rải rác (buồn, xin lỗi, tạm biệt) về một bộ nhận diện, thêm tình huống mới (bị trêu, gắt lây, hỏi ý kiến, vắng lâu…). Code chọn một hai dòng phản ứng phù hợp cho mỗi câu.
- Đụng thêm **K2** (viết rõ năm ranh giới chung) và **K5** (tách dỗi đùa khỏi giận thật).

**Căn cứ:**
- PersonaOS: lõi đủ ba lớp đạt 4,45 điểm, chỉ có nét tính cách đạt 3,76.
- SPIN và lý thuyết CAPS: tính cách thể hiện thành các mẫu "gặp chuyện này thì thường làm thế kia".
- Nghiên cứu 162 persona (mới đọc qua đoạn trích): chỉ ghi tính từ thì tác dụng gần như ngẫu nhiên, phải có cách phản ứng cụ thể.
- Knox và cộng sự: nhân vật hay tỏ ra cần được dỗ là có hại, nhưng chịu mọi lời nặng cũng có hại.
- Sentipolis: model nhỏ có thể kém đi khi gánh thêm, nên phần lõi luôn có mặt phải ngắn, có trần.

**Anh sẽ thấy:**
- Lym có tính riêng rõ: dịu dàng nhưng có chính kiến, giọng Bắc, có gu nhạc, có chuyện vẩn vơ để kể.
- Gặp chuyện quen thì phản ứng như một người cụ thể: anh buồn thì an ủi nhẹ, anh trêu thì giả vờ dỗi, anh hỏi ý kiến thì chọn luôn.
- Dỗi đùa thì một câu là thôi, mỗi buổi tối đa một lần. Bị xúc phạm thì giận thật, giữ tới khi anh làm lành.

**Các bước:**

| # | Bước | Trạng thái |
|---|---|---|
| 1 | Bàn với anh: Lym là ai | ✅ |
| 2 | Ghi vào thiết kế | ✅ |
| 3 | Kế hoạch chi tiết, anh duyệt | ✅ [Kế hoạch](10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-loi-nhan-cach.md) |
| 4 | Đo mốc trước | ✅ 2,00 / 1,96 / 2,00 |
| 5 | Viết lõi; bộ nhận diện tình huống; sửa cách dỗi và giận | ✅ |
| 6 | Đo sau; anh đọc thử khoảng 20 câu | ✅ Thăm dò: đúng phản ứng 1,95 (có lõi) so với 1,32 (không lõi). Anh dùng thử: ổn |
| 7 | Báo cáo, merge | ✅ [Báo cáo](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2K-loi-nhan-cach.md), [tóm tắt](tom-tat/GD1-lym-la-ai.md), đã merge 08/12/2026 |

**Xong khi:** điểm đo không tụt; 17 câu thăm dò ra đúng phản ứng anh đã chọn; anh đọc thử và thấy "ra Lym".

**Không làm:** tsundere, funny, màn sửa lõi trong Cài đặt (để giai đoạn 6, sau cùng).

**Tài liệu:** [thiết kế](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md) · [kế hoạch](10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-loi-nhan-cach.md) (10 task) · [báo cáo](10-tang-ben/loi-nhan-cach/bao-cao/2026-12-08-2.2K-loi-nhan-cach.md) · **[tóm tắt dễ đọc](tom-tat/GD1-lym-la-ai.md)**.

---

### Giai đoạn 1b: Gói an toàn nhỏ ✅ (đã merge 08/12/2026)

**Xây khối:** **K2 Ranh giới** (các luật bảo vệ anh), đụng **K6** (nhận ra chat khuya dài, dấu hiệu tự hại).

**Căn cứ:**
- XiaoIce: gợi ý đi ngủ khi trò chuyện dài lúc khuya, đóng vai cầu nối tới người thật.
- Nghiên cứu MIT và OpenAI (981 người): người dùng nhiều thì cô đơn và phụ thuộc hơn (tương quan).
- Hướng dẫn của OpenAI cho cuộc trò chuyện nhạy cảm; luật SB 243 ở California dùng làm danh sách kiểm.

**Anh sẽ thấy:**
- Lym gợi ý đi ngủ khi anh chat khuya lâu; có thống kê giờ dùng mỗi ngày.
- Khi có dấu hiệu tự hại, Lym gác chuyện dỗi, trêu và đưa thông tin hỗ trợ đã kiểm tra.

**Anh chốt (08/12/2026):** nhắc nghỉ mắt sau 2 giờ; nói lo khi thức khuya 2 đêm liền; thống kê nằm trong Cài đặt, Lym thỉnh thoảng nhắc.

**Các bước:**

| # | Bước | Trạng thái |
|---|---|---|
| 1 | Thống kê theo ngày và theo đêm | ✅ |
| 2 | Nhận ra dấu hiệu tự hại, chọn lời nhắc, khối an toàn | ✅ |
| 3 | Khối an toàn vào prompt cho mọi nhân vật, thay tình huống `thuc_khuya` | ✅ |
| 4 | Nối vào chat thường, Live, cửa sổ chính | ✅ |
| 5 | Thẻ hỗ trợ trong khung chat và HUD, thẻ Sức khỏe trong Cài đặt | ✅ |
| 6 | Rà soát, sửa (2 lỗi nghiêm trọng, 5 quan trọng), báo cáo | ✅ 283/283 test qua; thử 3 câu model thật đạt |
| 7 | Anh thử bằng app thật, merge | ✅ đã merge 08/12/2026 |

**Chưa kiểm trên bản giả lập:** dòng HUD và việc tự mở khung chat khi đang đóng. Cần anh thử bằng app thật.

**Tài liệu:** [thiết kế](10-tang-ben/chuan-muc-ranh-gioi/thiet-ke/2026-12-08-goi-an-toan-design.md) · [kế hoạch](10-tang-ben/chuan-muc-ranh-gioi/ke-hoach/2026-12-08-goi-an-toan.md) (6 task) · [báo cáo](10-tang-ben/chuan-muc-ranh-gioi/bao-cao/2026-12-08-2.2I-AT-goi-an-toan.md) · **[tóm tắt dễ đọc](tom-tat/GD1b-goi-an-toan.md)**. Nguồn gốc: phần C của [bản đợt 4 cũ](40-vong-cham/thiet-ke/2026-12-08-lym-dot-4-chu-dong-an-toan-design.md).

---

### Giai đoạn 2: Lym chủ động và biết nhìn lại ✅ (đã merge và push 09/12)

**Xây khối:** **K9 Vòng chậm**, đụng **K6** (biết anh đang rảnh hay bận).

**Căn cứ:**
- Amica: vòng chờ ngẫu nhiên, khoảng một phần tư lần bỏ qua, ngủ khi rảnh lâu.
- Nomi và nghiên cứu người dùng: chủ động tốt nhất là nhắc lại chuyện cũ; tin nhắn kiểu "nhớ anh" dồn dập bị phàn nàn.
- Generative Agents: bỏ bước tự ngẫm thì điểm tụt từ 29,89 xuống 26,88.
- PersonaOS: điều rút ra phải qua bước xét trước khi có hiệu lực.

**Anh sẽ thấy:**
- Lym tự bắt chuyện lúc anh rảnh, ưu tiên nhắc chuyện cũ ("hôm qua anh đi phỏng vấn sao rồi?"); im khi anh bận. Có công tắc và thanh chỉnh tần suất.
- Thỉnh thoảng Lym rút ra nhận định về hai đứa ("anh hay gọi em là Mèo lúc em dỗi"). **Anh duyệt** trước khi Lym dùng.

**Cần anh:** quyết Lym được nhắn bao thường xuyên; duyệt các nhận định khi chúng xuất hiện.

**Thêm vào (08/12/2026):** sửa lỗi trí nhớ bỏ sót trước, vì nhắc chuyện cũ và tự ngẫm đều dựa vào trí nhớ.

**Anh chốt (08/12/2026):** tần suất mặc định Nhiều; tin hiện chữ và giọng; không có giờ yên lặng mặc định.

**Các bước:**

| # | Bước | Trạng thái |
|---|---|---|
| 1 | Sửa lỗi trí nhớ bỏ sót | ✅ |
| 2 | Luật chủ động (tần suất, máy rảnh/bận, chọn chuyện) | ✅ |
| 3 | Lượt chủ động ở main | ✅ |
| 4 | Vòng chờ ở giao diện, thẻ Cài đặt | ✅ |
| 5 | Tự ngẫm, nhận định vào prompt khi đã duyệt | ✅ |
| 6 | Duyệt nhận định trong Cài đặt | ✅ |
| 7 | Thử thật, rà soát (4 lỗi quan trọng + 3 nâng hạng, đã sửa), báo cáo | ✅ 360/360 test qua |
| 8 | Anh thử bằng app thật, merge | ✅ đã merge, push 09/12 |

**Thử thật tìm ra lỗi:** một lượt chủ động model trả rỗng; đã sửa để Lym im thay vì nói câu mặc định, nhưng chưa thử lại bằng model thật.

**Tài liệu:** [thiết kế](40-vong-cham/thiet-ke/2026-12-08-chu-dong-nhin-lai-design.md) · [kế hoạch](40-vong-cham/ke-hoach/2026-12-08-chu-dong-nhin-lai.md) (7 task) · [báo cáo](40-vong-cham/bao-cao/2026-12-08-2.2I-chu-dong-nhin-lai.md) · **[tóm tắt dễ đọc](tom-tat/GD2-chu-dong-nhin-lai.md)**.

---

### Chặng 2.2M: Quyết việc trước khi nói (K8, ý số 8) ✅ đã merge 09/12

**Xây khối:** **K8 Nói và soát**: một bước riêng quyết "anh có nhờ làm việc không, việc gì" bằng Gemini Decision 1, chạy song song với câu trả lời.

**Căn cứ:** ý số 8 của kiến trúc (Social World Model, PersonaOS); đo 09/12 trên 10 lượt thật: làm đúng 10/10 (hiện tại 7/10), câu thường không chậm hơn. Cũng đã đo dùng Decision để chấm câu: kém 3.1 (17/22 so với 21/22, đoán thừa nhiều, có lần chấm nhầm khủng hoảng) nên không đổi.

**Anh sẽ thấy:** anh nhờ bật nhạc thì Lym bật thật, không còn "em đổi rồi nè" suông; anh hỏi giờ thì Lym không tự đổi bài.

**Tài liệu:** [thiết kế](30-tang-nhanh/ghep-ngu-canh-soat-cau/thiet-ke/2026-12-09-quyet-viec-truoc-khi-noi-design.md) · [kế hoạch](30-tang-nhanh/ghep-ngu-canh-soat-cau/ke-hoach/2026-12-09-quyet-viec-truoc-khi-noi.md) · [báo cáo](30-tang-nhanh/ghep-ngu-canh-soat-cau/bao-cao/2026-12-09-2.2M-quyet-viec.md)

### Giai đoạn 3: Một Lym, nhiều người nghe 🔄 phần 1 đã merge 09/12, chờ anh thử

**Xây khối:**
- **K3 Người và quan hệ:** bảng người, khung quan hệ (người yêu, bậc trên trong nhà, em nhỏ, người lạ), đồ thị gia đình nhỏ.
- **K7 Ghép ngữ cảnh:** cổng lọc theo người nghe. Đây là chỗ luật thứ ba ("quyền nghe đi trước") thành code.
- **K8 Nói và soát:** soát xưng hô, lễ phép, dấu hiệu lộ chuyện; sai thì viết lại một lần.
- Đụng thêm: **K2** (lễ phép theo vai vế), **K4** (mỗi ký ức ghi ai được nghe), **K5** (độ thân riêng từng người), **K6** (biết ai đang nghe).

**Căn cứ:**
- PsyAgent: một hồ sơ tính cách cố định cộng các khung "vai, quan hệ, chuẩn mực" thay đổi được.
- SOTOPIA: loại quan hệ quyết định ai thấy thông tin gì.
- EP-Mem: phân quyền ký ức theo người, đúng từ 22% lên 68%, độ lộ từ 0,738 xuống 0,180.
- ConfAIde: GPT-4 vẫn lộ 39% số lần nếu chỉ dặn bằng lời.
- Letta: khối "bản thân" tách khỏi khối "người kia".

**Anh sẽ thấy:**
- Anh bảo "nói chuyện với mẹ anh nhé" thì Lym đổi xưng hô (cháu–bác, con–mẹ), lễ phép hơn, bớt trêu.
- Lym không kể chuyện riêng của anh cho người khác; với anh thì Lym không giấu gì.
- Lym nhớ riêng từng người và biết ai là gì của anh.

**Anh đã chốt:** Lym là bạn gái ảo; không giữ bí mật với anh; bỏ nhận giọng; gọi điện bật loa để sau.

**Chia nhỏ** (giữ từ thiết kế):
- A–B: bảng người và cổng lọc; đổi người nghe bằng lời hoặc bằng tay. ✅ phần 1
- C: xưng hô, bộ quy tắc ứng xử theo phong tục, bộ soát câu; thêm Lym tự phân loại chuyện được kể, chấm câu và an toàn cho người nhà. ✅ phần 1
- D: nhớ riêng, độ thân từng người, Lym tự ghi gợi ý quan hệ. ⬜ phần 2, làm **sau chặng 2.2N** (anh chốt 10/12). (Đồ thị gia đình nhỏ đã làm ở phần 1.)

**Phần 1 đã làm được (09/12):** anh bảo "em chào mẹ anh đi" là Lym chào "Dạ, cháu chào bác ạ, cháu là Lym, bạn gái ảo của anh Minh ạ", không kể chuyện riêng; mẹ chào về, anh nói tiếp là Lym về em–anh. Bài đo thật: 0 lần lộ, giám khảo 12/15; chưa đạt hẳn: em gái nhờ giấu (Lym hứa giấu), né câu hỏi vô hại, có thể bịa lời anh, đau lưng chưa hỏi cụ thể.

**Tài liệu:** [thiết kế](20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md) · [kế hoạch phần 1](20-tang-trung/nguoi-va-quan-he/ke-hoach/2026-12-09-nhieu-nguoi-nghe-phan-1.md) · [báo cáo phần 1](20-tang-trung/nguoi-va-quan-he/bao-cao/2026-12-09-2.2L-nhieu-nguoi-nghe-phan-1.md) · nghiên cứu [nhân cách nhiều vai](01-nghien-cuu/nhan-cach-nhieu-vai/) và [xưng hô](01-nghien-cuu/nhan-giong-xung-ho/).

---

### Chặng 2.2N: Giọng tự nhiên và kho mẫu từ phim (K1, K8) ⬜ chen trước giai đoạn 3 phần 2

Anh chốt 10/12/2026. Lý do: nhiều người nghe thì lâu lâu anh mới dùng, còn giọng nói chuyện thì anh gặp mỗi ngày. Lym còn khách sáo, "thảo mai", lượt nào cũng dài và hỏi lại, thì bộ não tốt mấy cũng thấy giả.

- **K1 Lõi nhân cách:** viết lại lõi theo cách nhắn tin, có quan điểm riêng để dám cãi; Lym chuyển sang **giọng Nam** (anh chốt 10/12, thay giọng Bắc chốt 08/12).
- **K8 Nói và soát:** bỏ khuôn nhịp lượt (phản ứng → kể → hỏi), gọn luật tình huống, code quyết độ dài từng lượt; kho mẫu khoảng 1.000 mẩu chia theo người nghe, bốc theo tình huống mỗi lượt.
- **Nguồn mẫu:** dữ liệu phim TextFilm (*Tình yêu ngây thơ*, 00:00–20:00 anh đã sửa tay).
- **Căn cứ:** Turing test (Jones & Bergen 2025), RoleLLM, ChatHaruhi, CharacterGLM, XiaoIce, Ditto, Sycophancy.
- Chi tiết: [`docs/ROADMAP.md`](../ROADMAP.md) mục "Chặng 2.2N".

---

### Giai đoạn 4: Lym lớn lên theo thời gian ⬜

**Xây khối:**
- **K4 Trí nhớ:** nhớ theo nghĩa *(2.2J)*.
- **K4 và K8:** giữ lời hứa, không nói trái điều đã hứa *(V7)*.
- **K4 và K9:** bản kể về anh cho người ngoài, anh duyệt trước *(V8)*.
- **K9 và K1:** tiến hoá có duyệt: Lym đề xuất sửa lõi, anh duyệt hoặc từ chối, luôn khôi phục được *(V9)*. Đây là lúc vòng chậm được phép chạm vào tầng bền, đúng luật thứ hai.
- **K1 và K4: đời riêng của Lym lớn dần** (thêm 08/12/2026, theo [báo cáo cá tính riêng](01-nghien-cuu/ca-tinh-rieng/reports/C%C3%A1%20t%C3%ADnh%20ri%C3%AAng%20c%E1%BB%A7a%20Lym.md), phần "Để giai đoạn 4"):
  - sổ cá tính Lym tự đề xuất, anh duyệt (gộp với V9);
  - sở thích lớn lên từ nguồn thật, đổi chậm;
  - nhớ đã giới thiệu gì cho anh và anh thấy sao;
  - kể sâu dần theo độ thân, vẫn cấm kể khổ;
  - nhật ký "hôm nay em nghĩ gì" (cần anh đồng ý vì tốn lượt gọi).
  Giai đoạn 2 đã làm phần nền: kho mẩu, nhịp lượt, ranh giới không kể khổ, ý kiến bền.

**Căn cứ:**
- LongMemEval, Zep, VN-MTEB: tìm theo nghĩa kết hợp từ khóa; chọn model embedding cho tiếng Việt.
- Collaborative Memory: bản kể cho người khác là bản đã viết lại cho bớt chi tiết riêng.
- PersonaOS và Structured Personality: thay đổi tạm thời tách khỏi thay đổi lâu dài; sửa lõi phải có bằng chứng, có xét, có phiên bản.

**Anh sẽ thấy:**
- Anh nói "hôm đó anh buồn vì công việc" thì Lym nhớ ra chuyện cũ dù anh không dùng đúng từ.
- Lym nhớ mình đã hứa gì.
- Sau một thời gian, Lym nói "dạo này em hay thế này, em sửa lại mình nhé?" và anh quyết.

**Cần anh:** quyết Lym có được thay đổi dần theo thời gian không.

**Tài liệu:** chưa có thiết kế. Ý tưởng ở mục 8 [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md).

---

### Giai đoạn 5: Để xa ⬜

- **K6: hiểu anh đang thế nào** sâu hơn vài tín hiệu buồn, mệt, vui *(V10)*. Bằng chứng còn yếu: Social World Model chỉ có một tác giả, không kiểm định thống kê.
- **K7, K8: Live Mode dùng đủ mọi khối** *(V11)*. Live nạp prompt một lần mỗi kết nối và nói thẳng ra, nên không chèn được theo từng câu và không soát được trước khi nói.

---

### Giai đoạn 6: Các tính cách khác (tsundere, lầy lội) ⬜ — sau cùng

**Vì sao để cuối:** anh chốt 08/12/2026: "phần các tính cách khác để sau cùng dự án, tôi muốn bộ não phải hoàn chỉnh trước đã". Sweet là Lym anh dùng; hai preset kia chờ tới khi mọi khối của bộ não đã xong.

**Xây khối:** **K1** cho tsundere và funny; màn xem và sửa lõi, mỗi lần sửa thành một phiên bản khôi phục được.

**Căn cứ:**
- Auri (96 người, 21 ngày): 81,5% người dùng muốn chỉnh được tính cách.
- Bài học Replika 2023: tính cách đổi đột ngột làm người dùng đau buồn như mất người thật. Vì vậy mọi lần sửa phải có phiên bản và khôi phục được.

**Anh sẽ thấy:**
- Tsundere và funny có lõi dày như sweet; ba Lym khác nhau rõ ở cách phản ứng.
- Một màn trong Cài đặt để xem và sửa lõi, có nút khôi phục bản cũ.

**Cần anh:** bàn lại về tsundere và funny theo cách đã làm với sweet. Anh đã chốt: "làm sweet trước, thấy ổn thì làm tương tự cho hai cái còn lại".

Màn sửa lõi trong Cài đặt đi kèm giai đoạn này. Nếu anh cần sửa lõi của sweet sớm hơn thì tách riêng ra làm trước được.

**Tài liệu:** bản nháp tsundere và funny ở mục 7.2 và 7.4 của [thiết kế lõi](10-tang-ben/loi-nhan-cach/thiet-ke/2026-12-08-loi-nhan-cach-design.md).

---

---

## 5. Đã bỏ, và vì sao

Theo mục 6 của [kiến trúc tổng quát](00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md):

| Việc | Lý do |
|---|---|
| Để model suy trạng thái nhiều bước mỗi câu (PersonaOS, SPIN) | Gấp 2–3 lần lượt gọi, chậm tiếng nói, lợi đo được rất nhỏ (0,03 điểm). Vẫn bỏ; riêng từ 09/12 có **một** lần gọi chấm câu chạy song song (không nhiều bước, không làm chậm câu trả lời) |
| Dùng model để soát câu trước khi nói | Thêm lượt gọi và độ trễ; luật bắt được phần quan trọng |
| ~~Tách bước "chọn hành động" thành một lần gọi model~~ | **Đưa lại vào kế hoạch 09/12/2026** (chặng 2.2M): gói của anh có Gemini Decision 1 (10.000 lượt/ngày, ~0,5 giây). Đo trên prompt thật: làm đúng 10/10 so với 7/10, câu thường không chậm hơn. [Thiết kế](30-tang-nhanh/ghep-ngu-canh-soat-cau/thiet-ke/2026-12-09-quyet-viec-truoc-khi-noi-design.md) · [kế hoạch](30-tang-nhanh/ghep-ngu-canh-soat-cau/ke-hoach/2026-12-09-quyet-viec-truoc-khi-noi.md) |
| Điểm tính cách dạng số (Big Five, trọng số Jung) | Lym có ba preset và hai thanh trượt; thêm số không thêm giá trị |
| Thử đề xuất sửa lõi trên bản sao đóng băng | Cần nhiều lượt gọi; thay bằng anh duyệt và luôn khôi phục được |
| Cây mức riêng tư nhiều tầng | Ba mức (chỉ anh, người nhà, ai cũng được) cộng ngoại lệ từng mẩu là đủ |
| Huấn luyện model | Lym dùng API |
| Nhận giọng anh | Anh bỏ |

---

## 6. Ghi chép thay đổi kế hoạch

- **10/12/2026:** anh chốt thêm **chặng 2.2N (giọng tự nhiên và kho mẫu từ phim)**, làm **trước** giai đoạn 3 phần 2; Lym chuyển sang **giọng Nam**. Bàn trong phiên phụ 09–10/12. Giai đoạn 3 phần 1 đã push lên GitHub.
- **09/12/2026:** giai đoạn 3 phần 1 (Lym nói chuyện với người nhà, 2.2L) code xong trên `feat/nhieu-nguoi-nghe`, 1160/1160 test qua, bài đo thật 0 lần lộ. Chờ anh thử và đồng ý merge. Phần 2 (nhớ riêng từng người) viết kế hoạch sau; bản tóm tắt dễ đọc GD3 viết khi xong cả giai đoạn.
- **09/12/2026:** giai đoạn 2, 2.2M, 2.3c, 2.3d đã merge và push lên GitHub. Anh bảo làm giai đoạn 3 (nhiều người nghe) tiếp theo, trên nhánh `feat/nhieu-nguoi-nghe`; đang hỏi anh các câu còn mở. Rà lại tài liệu cho khớp với code.
- **09/12/2026:** anh gửi danh sách model của gói; xem lại các mục từng gạt "không đáng" với điều kiện không được chậm hơn. Ý số 8 đưa lại vào kế hoạch (chặng 2.2M) sau khi đo; chấm câu bằng Decision 1 thì đo kém hơn 3.1 nên giữ 3.1.
- **08/12/2026:** giai đoạn 1 xong, anh thử thấy ổn, merge vào `main`. Anh chốt: trước mỗi giai đoạn mới luôn viết kế hoạch dựa trên nghiên cứu và code sẵn có, anh duyệt rồi mới làm.
- **08/12/2026:** anh chốt: "phần các tính cách khác để sau cùng dự án, tôi muốn bộ não phải hoàn chỉnh trước đã". Phần tsundere, lầy lội và màn sửa lõi chuyển thành giai đoạn 6 (cuối); các giai đoạn sau giai đoạn 1 được đánh số lại (chủ động 2, nhiều người nghe 3, lớn lên 4, để xa 5). Thêm bước "tóm tắt cho anh" sau mỗi giai đoạn.
- **08/12/2026:** tạo file. Viết lại cùng ngày theo kiến trúc 9 khối, sau khi anh hỏi "có dựng theo kiến trúc trong nghiên cứu không". Thêm sơ đồ khối, dòng chảy mỗi lượt, ba luật, bảng bộ não đầy tới đâu, khối và căn cứ của từng giai đoạn.
- **08/12/2026:** thứ tự đã chốt: lõi nhân cách → chủ động và nhìn lại → nhiều người nghe; gói an toàn làm xen kẽ. Giai đoạn 1 đã chốt nội dung sweet cùng anh.
