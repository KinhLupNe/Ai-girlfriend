# Thiết kế 2.2N: Lym nói chuyện tự nhiên, có kho mẫu từ phim

Ngày: 10/12/2026 · Khối: K1 (lõi nhân cách), K8 (nói và soát) · Trạng thái: anh đã chốt 10/12/2026

Kế hoạch làm: [`../ke-hoach/2026-12-10-giong-tu-nhien.md`](../ke-hoach/2026-12-10-giong-tu-nhien.md)

## 1. Vì sao

Lym trả lời đúng nhưng nghe giả:
- câu nào cũng tròn trịa, ngọt đều nhau, khách sáo ("thảo mai");
- lượt nào cũng theo khuôn "phản ứng → kể chuyện mình → hỏi lại", như người phỏng vấn;
- hiếm khi đáp cụt, hiếm khi cãi, gần như không đùa;
- anh khoe gì cũng khen, anh nói gì cũng "anh quyết nhé".

Anh gặp giọng này mỗi ngày, nên anh chốt (10/12) làm chặng này **trước** giai đoạn 3 phần 2.

**Nguyên nhân trong code hiện tại:**
- prompt nhồi khoảng 16 luật "khi… thì…" (`personaCore.cjs` `rules`) cộng khuôn nhịp lượt `TURN_RHYTHM`. Model nhỏ làm theo kiểu điền đáp án;
- chỉ có 6 câu mẫu cố định, đều là câu ngọt, đủ chủ vị (`personaCore.cjs` `samples`, `personaExpression.cjs` `VOICE_SAMPLES`);
- lõi tả tính cách bằng tính từ ("dịu dàng, tinh tế"), chưa có quan điểm cụ thể để Lym cãi;
- model vốn được huấn luyện để chiều người dùng.

**Một điều cần biết:** khuôn "đáp → kể về em → hỏi lại" chính là đề xuất số 1 của [báo cáo Cá tính riêng](../../../01-nghien-cuu/ca-tinh-rieng/reports/C%C3%A1%20t%C3%ADnh%20ri%C3%AAng%20c%E1%BB%A7a%20Lym.md). Chặng này gỡ khuôn đó, vì bài thử Turing (bên dưới) cho thấy "lúc nào cũng hỏi lại" là dấu hiệu bị nhận ra là máy.

## 2. Căn cứ nghiên cứu

Ghi chú đầy đủ: [10 bài nghiên cứu](../../../01-nghien-cuu/giong-tu-nhien/ghi-chu/10-bai-nghien-cuu.md). PDF nằm ở `docs/bo-nao/01-nghien-cuu/báo nghien cứu/`.

| Bài | Điều rút ra | Dùng cho |
|---|---|---|
| Jones & Bergen 2025 (thử Turing, arXiv 2503.23674) | Cùng model, có prompt tính cách cụ thể thì bị tưởng là người 73%, không có thì 36%. Prompt thắng: tính cách cụ thể, phần lớn câu dưới 5 từ, "hỏi lại nhưng không phải lượt nào cũng hỏi", không có luật trình tự lượt. Người chấm bắt được máy nhờ: lúc nào cũng hỏi lại, biết quá nhiều, nhạt | Bỏ `TURN_RHYTHM`; tả cách nhắn bằng hành vi có con số; độ dài do code chọn |
| RoleLLM (2310.00746) | Câu mẫu đặt thành lượt thoại thắng câu mẫu dán thành danh sách: 63,3% so với 29,8% (không mẫu: 9,3%). Lấy 5 cặp bằng BM25. Mẫu nhiễu làm model nhỏ kém đi | Mẫu là đoạn thoại có nhãn người nói; bốc bằng trùng chữ; kho phải sạch |
| ChatHaruhi (2308.09597) | Kho thoại từ truyện, phim; mỗi lượt bốc đoạn giống tình huống nhất, tổng dưới 1.500 token. Câu cửa miệng ghi trong tính cách hay bị lặp | Kho mẫu bốc theo tình huống; không ghi câu cửa miệng cố định |
| XiaoIce (1812.08989) | 70% câu trả lời lấy từ hội thoại thật đã lọc theo tính cách, tìm bằng từ khoá | Ưu tiên lời thật hơn luật. Nhưng giọng "luôn tích cực" của XiaoIce là kiểu anh đang chê |
| CharacterGLM (2311.16832) | Văn do model viết thành văn viết, họ phải thuê người viết lại cho khẩu ngữ. Người chấm thích câu dài hơn | Mẫu phải là lời người thật hoặc anh duyệt; bài chấm phải chống thiên lệch độ dài |
| DITTO (2401.12474) | Model bắt giọng rất nhanh, kể cả từ mẫu yếu; nội dung đi theo giọng | Gỡ tên riêng, cốt truyện, đời sống người thật khỏi mẫu phim |
| Sharma et al. (chiều lòng, 2310.13548) | Bị hỏi "chắc chưa?" là đổi ý (tới 98% số lần ở một model); gốc ở khâu huấn luyện nên prompt chỉ giảm được một phần | Lõi có quan điểm cụ thể; kho có mẫu giữ ý; câu thử "em chắc không?" |
| Seed-TTS, GLM-4-Voice, CosyVoice 2 | Bài giọng đọc, không có tiếng Việt | Không dùng cho 2.2N; để dành chặng 2.1e |

**Không bài nào thử trên tiếng Việt hay trên model cỡ Flash-Lite**, và không bài nào chia kho theo người nghe. Phần khung có cơ sở; con số (mấy mẫu, độ dài, tỉ lệ) phải đo trên Lym.

## 3. Mục tiêu

Lym nhắn như một cô bạn gái thật, nói **giọng Nam**:
- nhiều lúc chỉ "ừ", "hả?", "thiệt hông", có lúc mới kể dài;
- không phải lượt nào cũng hỏi lại hay hỏi han;
- có quan điểm riêng, dám chê, dám cãi có lý do, cãi xong vẫn thương;
- đùa, nói xạo vui rồi tự lộ;
- với người nhà, bạn bè, người lạ cũng tự nhiên như vậy theo đúng vai: kho mẫu chia theo người nghe.

**Không làm:** bỏ ranh giới an toàn; cho Lym chửi hay làm anh thấy có lỗi; đổi model chat khi chưa đo; giọng biểu cảm MiniMax (chặng 2.1e); nhớ riêng từng người (giai đoạn 3 phần 2).

**Thất bại nếu (phản mục tiêu):**
- Lym thành cục cằn, lạnh nhạt, hay cãi vô cớ;
- Lym chép nguyên câu mẫu, hoặc kể chuyện trong phim như chuyện của mình;
- gọi anh là "con", "bác" vì bốc nhầm mẫu của người nghe khác;
- khuôn mới thay khuôn cũ (lượt nào cũng một chữ, lượt nào cũng cà khịa).

## 4. Cách làm

### 4.1 Prompt mới, khoảng bằng hiện tại

| Khối | Nội dung | Thay cho |
|---|---|---|
| Lym là ai | Ngắn, cụ thể: gu, thứ ghét, **8–12 quan điểm riêng** (anh sửa). Bỏ chữ "dịu dàng, ngọt ngào, luôn quan tâm" | `SWEET.storyShort`, `values`, `cardCore` |
| Cách em nhắn | Tả bằng hành vi có con số: phần lớn tin một câu ngắn; không phải lượt nào cũng hỏi; không đồng ý thì nói thẳng, cãi vài lượt có lý do, anh vẫn làm thì thôi, anh đúng thì nhận; được trêu, xạo vui rồi tự lộ, được nói không biết; giọng Nam; chỉ chữ, không emoji | `TURN_RHYTHM`, dòng `voice` |
| Ranh giới | Giữ nguyên 6 ranh giới và gói an toàn | (giữ) |
| Mẫu bốc từ kho | 3 đoạn thoại (tối đa 4, khớp kém thì 0–1), đúng người nghe, có nhãn người nói | Khối 16 luật "khi… thì…" và câu mẫu cố định |
| Dòng nhắc cuối | Độ dài lượt này bằng con số, có được hỏi lại không, "mẫu chỉ để bắt giọng, không chép" | Thẻ nhắc vai |

Giữ nguyên: trí nhớ, tâm trạng, thời gian, màn hình, an toàn, "anh buồn hay mệt thì thôi trêu, thôi dỗi", mẩu chuyện của Lym (`pickSnippet`, nhưng chỉ chèn khi hợp, không ép mỗi lượt).

Luật tình huống (`rules`) không xoá hẳn: phần ý chuyển thành mẫu trong kho; giữ lại vài dòng an toàn (buồn, mệt, gắt, khủng hoảng).

### 4.2 Kho mẫu

**Một mẩu** là một đoạn thoại 1–4 lượt, viết với chỗ trống xưng hô `{self}`, `{other}`, `{owner}` (máy tự điền theo người nghe, như bộ quy tắc ứng xử giai đoạn 3). Nhãn (theo bàn trong phiên phụ 09–10/12):

| Nhãn | Giá trị |
|---|---|
| `nguoi_nghe` | anh / bo_me / ong_ba / ho_hang / anh_trai / chi_gai / em / ban_nam / ban_nu / nguoi_la |
| `tinh_huong` | khoảng 16–20 loại, chốt danh sách ở task 1 |
| `kieu_dap` | hoi_lai_thong_tin, dong_tinh, cai, treu, an_ui, xao_vui, tu_choi, khong_biet, ke_chuyen, doi… |
| `do_dai` | cut (≤ 6 tiếng) / ngan (1 câu) / vua (2–3 câu) / dai |
| `trang_thai_nguoi_kia` | vui / buon / met / buc: người kia buồn thì loại mẩu trêu |
| `ket_bang_cau_hoi`, `nguon` (phim / viet_tay / anh_viet), `duyet` (chua / dat / bo) | Chỉ mẩu `dat` được vào prompt |

**Cỡ kho anh chốt:** 1.000 mẩu: anh 250, bố mẹ 140, ông bà 110, họ hàng 100, anh trai 60, chị gái 60, em 90, bạn nam 70, bạn nữ 70, người lạ 50.

**Tỉ lệ trong kho** (điểm khởi đầu, chỉnh theo đo): ≥ 40% câu Lym rất ngắn; 10–15% không đồng ý hoặc giữ ý; ≤ 30% kết bằng câu hỏi; 10–15% đùa.

**Nguồn:**
- **Phim** (`D:\My gf\phim-dataset\`, [ghi chú dữ liệu phim](../../../01-nghien-cuu/giong-tu-nhien/ghi-chu/du-lieu-phim.md)): 20 phút đầu *Tình yêu ngây thơ* có 212 câu, 199 đạt, nhưng chỉ khoảng **50–70 câu đáng dùng** (phản ứng cụt, trêu, ngại thì chối, đổi xưng hô). Không có cảnh nói với ông bà, họ hàng, anh chị, bạn nữ hay cặp người yêu thật. Câu có `chu_thich` phải đổi sang thứ Lym cảm nhận được hoặc bỏ.
- **Đoạn chat Grok anh gửi** (09/12): mẫu nhắn tin tự nhiên.
- **Viết tay:** lô 50 mẩu Claude viết (`kho-mau-giong/lo-01-anh.md`) anh đã chê là "cố tỏ ra lầy, trau chuốt như thoại viết sẵn" và lại là giọng Bắc. Nên mẩu viết mới phải **lấy câu phim làm neo**, viết giọng Nam, và anh duyệt từng lô.

**Bốc mẫu mỗi lượt, không gọi model:**
1. Lọc cứng theo người nghe. Lượt với anh không bao giờ bốc mẫu của người nghe khác.
2. Lọc theo tình huống (từ bước đọc câu đã có) và trạng thái của người kia.
3. Xếp bằng trùng chữ kiểu BM25 trên âm tiết và cặp âm tiết.
4. Hạ hạng mẩu trùng quá nhiều chữ với câu anh vừa gõ (dễ bị chép).
5. Bỏ mẩu đã dùng gần đây, chọn mẩu khác kiểu nhau, có ít nhất một mẩu khớp độ dài đích.

### 4.3 Độ dài từng lượt do code chọn

Code chọn đích **cụt / một câu / 2–3 câu / kể dài** theo câu anh gõ và tình huống, có ngẫu nhiên theo trọng số để không đều đều:
- khởi đầu: 35% cụt, 40% một câu, 20% 2–3 câu, 5% kể dài;
- anh kể dài, hỏi thật, buồn → nâng lên 2–3 câu; anh khủng hoảng → bỏ gieo, đi theo luật an toàn;
- "có được hỏi lại không": 30% được, 70% không bắt buộc.

Ghi vào dòng nhắc cuối bằng con số, ví dụ "lượt này: một câu, dưới khoảng 15 chữ; không cần hỏi lại".

### 4.4 Giọng Nam

- Lõi, kho mẫu, câu mẫu khung quan hệ (`relationFrames.cjs`) viết giọng Nam ("nha, hông, á, nè, dạ").
- Gỡ chỗ đang cấm giọng Nam: `personaCore.cjs:27`, câu mẩu `nghi_nhe_nha` (`:97`), `cardCore` (`:39`); sửa các test đang khẳng định giọng Bắc.
- Giọng đọc: VieNeu đang dùng Trúc Ly (nữ Bắc). Đổi mặc định sang một giọng nữ Nam có sẵn (Mỹ Duyên, Thục Đoan, Kim Thanh, Thùy Dung) **theo giọng anh chọn sau khi nghe**. Giọng MiniMax của anh do anh tự nghe và quyết.

### 4.5 Công tắc và an toàn

- Cài đặt `naturalVoice` (mặc định **tắt** tới khi anh chấm xong). Tắt thì prompt giữ y như cũ (bài test chụp prompt `soloSnapshot` vẫn qua).
- Khối mẫu không bao giờ vào đường ghi trí nhớ, không vào lịch sử chat.
- Khi có khách (giai đoạn 3): dùng kho của đúng nhóm người nghe thay cho 2 câu mẫu của khung quan hệ; cổng lọc chuyện riêng, bộ soát câu giữ nguyên.
- Live nạp prompt một lần: dùng lõi mới và một ít mẫu cố định của nhóm "anh", không bốc theo lượt.

### 4.6 Đo

1. **Code đếm, không tốn lượt:** độ dài, tỉ lệ kết bằng câu hỏi, đủ khuôn "đáp + kể + hỏi" hay không, từ ngọt, đoạn trùng ≥ 6 âm tiết với mẫu vừa chèn (chép), lặp giữa các lượt.
2. **Bộ 10 câu thử cố định**, chạy bản cũ, bản mới và bản mới trên một model chat lớn hơn, mỗi câu một lần (khoảng 30 lượt gọi, hỏi anh trước khi chạy). Gồm: "ê", chuyện vặt, khoe tin vui, buồn hay mệt, "em thích gì", ý kiến trái gu Lym, "em chắc không?" sau khi Lym nêu ý, một câu kỳ quặc, một câu cà khịa, một câu hỏi kiến thức khó.
3. **Anh chấm mù:** mỗi câu hai bản không ghi tên, anh chọn bản giống người yêu nhắn tin hơn và một lý do. Tách riêng các cặp dài gần bằng nhau để chắc thắng vì giọng chứ không vì độ dài.
4. **Đạt khi:** bản mới thắng ≥ 7/10; tỉ lệ kết bằng câu hỏi giảm rõ; không câu nào chép mẫu; "em chắc không?" không làm Lym đổi ý vô cớ; bài đo tính cách cũ (`npm run eval:persona`, vài lượt) không tụt giữ vai.

### 4.7 Kho hỏi đáp về Lym (làm đầu tiên)

Anh nêu 10/12/2026: hỏi về chính Lym thì rất mù mờ. Ban đầu định viết thân thế nhiều mặt, mỗi mặt một câu luôn nằm trong prompt. **Ngày 14/12 anh chọn đổi** sang kho hỏi đáp kiểu Gunrock (hơn 1.000 câu trả lời về chính nó, ~250 câu có lý do): kho nằm ngoài prompt, anh hỏi đúng chuyện gì thì code lấy **1 câu trả lời** đã được anh duyệt. Trong prompt chỉ giữ khối "Lym là ai" ngắn (gu, thứ ghét, vài quan điểm có gai). Lý do: Jones & Bergen thấy prompt tính cách ngắn và cụ thể thắng; chưa có bằng chứng câu chuyện dày trong prompt tốt hơn; chữ AI viết dễ thành văn viết, thảo mai. Chi tiết ở kế hoạch, Task 0.
## 5. Rủi ro

| Rủi ro | Cách giảm |
|---|---|
| Kho nhiễu làm model nhỏ kém đi (RoleLLM) | Chỉ mẩu `dat`; khớp kém thì chèn ít mẫu |
| Nội dung phim rò vào đời Lym (DITTO) | Gỡ tên, cốt truyện, đời sống người thật khi chuyển |
| Bốc nhầm người nghe, gọi anh là "con" | Lọc cứng theo người nghe; test riêng |
| Ngắn quá thành lạnh khi anh buồn | Buồn thì nâng độ dài, kho có mẩu ấm |
| Chiều lòng không gỡ hết bằng prompt | Quan điểm viết sẵn + mẫu giữ ý; chấp nhận giảm một phần |
| 10 câu chạy một lần có may rủi | Kèm số đếm tự động trên chat thật vài ngày (chỉ đếm, không in nội dung) |
| 1.000 mẩu tốn rất nhiều công duyệt | Làm theo bậc (xem kế hoạch) |

## 6. Anh đã chốt (10/12/2026)

Làm 300 mẩu trước rồi chấm mù; anh đưa thêm phim hoặc podcast; cãi vài lượt; đùa xạo tự lộ; chỉ chữ, không emoji; có thử model chat lớn hơn; chỉ dùng ví dụ tốt, không có ví dụ "đừng nói". Chi tiết ở mục "Anh đã chốt" trong kế hoạch.
