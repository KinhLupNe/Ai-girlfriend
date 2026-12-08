# Kiến trúc tổng quát bộ não Lym (mức ý tưởng)

Ngày: 2026-12-08 · Loại tài liệu: bản đồ kiến trúc, **không có code, không có chi tiết triển khai**. Chi tiết sẽ bẻ ra từng thiết kế riêng.

Liên quan:
- `docs/bo-nao/20-tang-trung/nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md` (thiết kế nói chuyện với nhiều người; là một phần của bản đồ này)
- `docs/bo-nao/01-nghien-cuu/thiet-ke-bo-nao/Thiết kế bộ não bạn gái ảo.md` (lộ trình 15 khuyến nghị, đợt 1–3)

---

## 1. Kết luận ngắn

1. Mười bài anh gửi đều có thật, đúng tên và mã arXiv. Chúng cùng chỉ về **một** kiến trúc, dù mỗi bài gọi tên khác nhau:
   - một **lõi nhân cách** bền, đổi rất chậm và có kiểm soát;
   - một **trạng thái** tính lại mỗi lượt từ tình huống (đang nói với ai, quan hệ thế nào, chuyện gì đang xảy ra, nhớ ra điều gì);
   - **trí nhớ có địa chỉ**: mỗi mẩu gắn với người, sự việc và quyền được nghe;
   - **luật nằm ngoài model**: chuẩn mực, cam kết, ranh giới do code giữ;
   - một **vòng chậm** để nhìn lại và sửa lõi, có duyệt.
2. Kiến trúc này **làm được cho Lym**, với một điều kiện: phần "tính trạng thái từ tình huống" phải do **code và bảng luật** làm, không phải bằng nhiều lượt gọi model như trong các bài. Mỗi lượt chat vẫn chỉ một lượt gọi Gemini.
3. Lym đã có khoảng hai phần ba số khối (đợt 1–3 và bản thiết kế nhiều vai). Phần còn thiếu chủ yếu là: lõi còn mỏng, chưa có khái niệm "tình huống" thống nhất, và vòng tiến hoá chưa có bước duyệt.
4. Bằng chứng cho từng khối không đều. Chỗ mạnh nhất: lõi nhân cách phong phú và trí nhớ giúp rõ rệt. Chỗ yếu nhất: bộ máy suy luận trạng thái mỗi lượt bằng model gần như không hơn một persona tĩnh viết kỹ (4,48 so với 4,45 điểm trong chính bài đề xuất nó).

---

## 2. Đã đọc gì, tới mức nào

Mình mở từng bài qua công cụ đọc trang tự động. "HTML" nghĩa là đã đọc bản đầy đủ nhưng công cụ chỉ xử lý khoảng 100 nghìn ký tự đầu, thường là hết phần phương pháp và một phần kết quả. Mình không tự đọc toàn văn PDF bài nào.

| Bài | Có thật, đúng tên? | Mức đọc |
|---|---|---|
| Emergi-PersonaOS (Fu và cộng sự, [2609.27417](https://arxiv.org/abs/2609.27417)) | Có. Preprint 9/2026 | HTML, khoảng nửa đầu. Thiếu phần kết quả cập nhật dài hạn và phần hạn chế |
| Structured Personality Control and Adaptation (Wang và cộng sự, [2601.10025](https://arxiv.org/abs/2601.10025)) | Có. Preprint 1/2026 | HTML, gần hết |
| Cognitive-Affective Personality Inference, tên hệ thống là SPIN ([2610.08328](https://arxiv.org/abs/2610.08328)) | Có. Trang arXiv ghi được nhận ở NeurIPS 2026 | HTML, khoảng nửa đầu |
| LLM-enabled Social Agents (Gürcan & Challenger, [2605.02335](https://arxiv.org/abs/2605.02335)) | Có. HHAI 2026, 11 trang | HTML, hết. Không đọc được nội dung hình kiến trúc |
| EP-Mem ([2609.35233](https://arxiv.org/abs/2609.35233)) | Có. Preprint 9/2026 | HTML, khoảng ba phần tư |
| Collaborative Memory (Rezazadeh và cộng sự, [2505.18279](https://arxiv.org/abs/2505.18279)) | Có. Trang arXiv không ghi hội nghị nào (báo cáo trước ghi ICML 2025, mình chưa xác nhận được) | HTML, khoảng hai phần ba |
| Agentopia ([2606.07513](https://arxiv.org/abs/2606.07513)) | Có. Preprint 6/2026, 79 trang | HTML, khoảng một phần ba đầu |
| Generative Agents (Park và cộng sự, [2304.03442](https://arxiv.org/abs/2304.03442)) | Có | Chỉ abstract trong phiên này. Chi tiết lấy từ báo cáo trước |
| SOTOPIA ([2310.11667](https://arxiv.org/abs/2310.11667)) | Có. ICLR 2024 | HTML, đã kiểm số liệu ở bản thiết kế nhiều vai |
| Social World Model for Lifelong Social Intelligence (Yu Luo, [2606.21315](https://arxiv.org/abs/2606.21315)) | Có. Preprint 6/2026, một tác giả | HTML, hết |

---

## 3. Từng bài nói gì

### Nhóm A: nhân cách ổn định, thích nghi theo tình huống

**Emergi-PersonaOS.** Coi persona là một "đối tượng" có vòng đời, quản lý như hệ điều hành.
- Lõi ba lớp: nét tính cách (Big Five), các thích nghi đặc trưng (nhu cầu, giá trị, mục tiêu, chiến lược), và bản sắc tự sự (mình là ai, đời mình thế nào).
- Tách **niềm tin về bản thân** (bền, có đánh số phiên bản) khỏi **trạng thái** (kích hoạt mỗi lượt). Bài dẫn lý thuyết CAPS của Mischel và Shoda để giải thích: cùng một người, tình huống khác thì hành vi khác theo quy luật ổn định.
- Mỗi lượt: gom bằng chứng tình huống (sự việc, lời người kia, cách nhân vật hiểu), truy hồi ký ức theo người đối thoại, suy ra trạng thái cho từng lớp, sinh câu, rồi soát lại câu với trạng thái, sự thật và cam kết trước khi nói.
- Vòng chậm: khi có sự kiện lớn hoặc lệch kéo dài thì đề xuất sửa lõi. Đề xuất phải có bằng chứng, được thử trên bản sao đóng băng, có thể bị từ chối, và mọi thay đổi đều lưu phiên bản.
- Bằng chứng: chạy trên 141 tập phim *Young Sheldon*. Điểm thích nghi tình huống: hệ đầy đủ 4,48; persona tĩnh 4,45; bỏ trí nhớ giữa các tập 4,41; chỉ có nét tính cách 3,76; chỉ có hội thoại 2,77. Câu hỏi về trí nhớ: 0,88 so với 0,28 khi bỏ trí nhớ. Dùng nhầm ký ức 18%.
- Đọc kỹ con số: **lõi phong phú và trí nhớ là thứ tạo ra khác biệt**. Bộ máy trạng thái mỗi lượt chỉ thêm 0,03 điểm so với persona tĩnh. Bài không báo chi phí; theo thuật toán thì mỗi lượt cần nhiều lượt gọi model. Chỉ thử trên một nhân vật, giám khảo là LLM.

**Structured Personality Control and Adaptation.** Dùng tám kiểu chức năng tâm lý của Jung, mỗi kiểu một trọng số.
- Ba cơ chế: kiểu chủ đạo và kiểu phụ tạo nên cách thể hiện cốt lõi; "tăng cường – bù trừ" đổi trọng số **tạm thời** theo tình huống; "nhìn lại" mới được viết lại trọng số gốc.
- Bằng chứng: trắc nghiệm MBTI và các kịch bản tự soạn. GPT-4 và Qwen kích hoạt đúng kiểu trên 88–90%, Llama chỉ 65–80%. Tác giả tự gọi là đánh giá sơ bộ.
- Giá trị với Lym: ý **"thay đổi tạm thời tách khỏi thay đổi lâu dài"**. Phần trọng số Jung thì không cần.

**SPIN.** Thay vì đưa hồ sơ và tình huống thẳng ra câu trả lời, chia làm ba bước: dựng lõi người đó một lần (không biết trước nhiệm vụ), suy ra trạng thái nhận thức – cảm xúc cho tình huống này, rồi mới ra quyết định từ trạng thái.
- Lõi gồm vài điểm số tính cách, một bộ **luật "gặp tín hiệu này thì có xu hướng kia"**, và một đoạn tóm tắt.
- Bằng chứng: trên bốn model, điểm khớp với người thật 0,82–0,88, hơn cách tốt nhất còn lại 0,03–0,10. Bỏ bước suy trạng thái thì tụt nhiều nhất.
- Hạn chế: bài toán là mô phỏng thí nghiệm tâm lý, không phải trò chuyện. Tốn 2–3 lượt gọi cho mỗi quyết định.
- Giá trị với Lym: ủng hộ việc có một **trạng thái trung gian tường minh** giữa lõi và câu nói, và ý luật "nếu – thì" nằm trong lõi.

**LLM-enabled Social Agents.** Bài khung khái niệm, **không có thí nghiệm**.
- Persona gồm Lõi (bền) và Trạng thái (động). Bộ nhớ, mô hình quan hệ, kho cam kết, cấu trúc chuẩn mực và trạng thái môi trường nằm **ngoài** model; mỗi lần suy nghĩ thì phần liên quan được bơm vào Trạng thái.
- Đề xuất "điều khiển lai": model lo lời lẽ, còn luật, kế hoạch, ràng buộc do các cơ chế khác giữ.
- Giá trị với Lym: đây là bản vẽ gần nhất với cách Lym đang làm. Vì không có số liệu nên chỉ dùng làm khung, không dùng làm bằng chứng.

### Nhóm B: phân quyền ký ức khi nói với nhiều người

**EP-Mem.** Agent nói chuyện với người khác thay người dùng.
- Mỗi người quen được xếp một **mức tin cậy**; mỗi sự việc có một loại riêng tư. Luật mặc định theo mức và theo mảng (đời sống, công việc), cộng **danh sách ngoại lệ cho từng fact** (cho phép thêm hoặc cấm; cấm thắng).
- Ghi lại **đã kể cho ai và kể thế nào**. Khi không có gì được kể thì né một cách lịch sự.
- Chặn ở cả ba chỗ: lúc lưu, lúc truy hồi, lúc sinh câu.
- Bằng chứng: phán đoán "được kể không" đúng từ 22% lên 68%; chỉ số lộ từ 0,738 xuống 0,180. Kết quả chính dùng bằng chứng cho sẵn chứ không phải truy hồi thật, mẫu nhỏ, bối cảnh Trung Quốc.

**Collaborative Memory.** Nhiều người dùng, nhiều agent.
- Hai tầng nhớ: riêng và chung. Mỗi mẩu mang **nguồn gốc không sửa được** (ai tạo, từ đâu, lúc nào). Luật đọc lọc theo quyền hiện tại; luật ghi quyết định mẩu nào được chia sẻ và **viết lại cho bớt chi tiết riêng** trước khi vào tầng chung.
- Bằng chứng: chia sẻ giúp giảm tới 61% lượt gọi tài nguyên, độ chính xác trên 0,90. **Không đo tỉ lệ lộ**; lời "tuân thủ chứng minh được" trong tóm tắt không có chứng minh trong bài.
- Giá trị với Lym: ý nguồn gốc gắn chặt vào từng mẩu, và ý "bản kể cho người khác là bản đã viết lại".

### Nhóm C: đời sống và mạng quan hệ dài hạn

**Agentopia.** 100 agent sống 10 năm mô phỏng.
- Ngữ cảnh ba lớp: **lớp vai** (persona đầy đủ, nhật ký tuần gần đây, tóm tắt các file nhớ quan trọng), **lớp cảnh** (chỉ dẫn cho việc đang làm), **lớp hội thoại**.
- Trí nhớ dài hạn là các file văn bản do agent tự ghi: ghi chú chung, **mỗi người một file** (biết gì về người đó, quan hệ ra sao), và các chủ đề khác. Tóm tắt nằm sẵn trong prompt, nội dung đầy đủ lấy khi cần.
- Quan hệ là văn bản tự do một chiều, **không có cấu trúc**.
- Chi phí: một thế giới 10 năm tốn khoảng 13,7 tỉ token. Không có thí nghiệm tách xem lớp ngữ cảnh nào quan trọng. Con số +15,6% là của việc huấn luyện model, không phải của kiến trúc ngữ cảnh.

**Generative Agents.** Dòng ký ức bằng lời, truy hồi theo độ mới, độ quan trọng, độ liên quan; định kỳ "suy ngẫm" để rút ý cấp cao; quan hệ nằm trong ký ức. Lym đã dùng các ý này từ đợt 1.

**SOTOPIA.** Loại quan hệ quyết định ai thấy gì; hồ sơ tách thông tin công khai và bí mật; chấm theo nhiều mục (mục tiêu, quan hệ, bí mật, chuẩn mực). Đã dùng ở bản thiết kế nhiều vai.

**Social World Model.** Chia một tương tác xã hội làm năm phần: bối cảnh, điều quan sát được, **trạng thái tâm trí của người kia** (ước lượng), **hành động** (làm gì: hỏi, chờ, đề nghị, làm lành) và **lời nói** (nói thế nào).
- Bằng chứng yếu: một tác giả, 45 lượt chạy mỗi nhánh, không kiểm định thống kê, ước lượng tâm trí không được đối chiếu với sự thật. Phần chính của bài là huấn luyện model, Lym không dùng được.
- Giá trị với Lym: ý **tách "làm gì" khỏi "nói thế nào"**.

---

## 4. Kiến trúc chung mà các bài cùng chỉ tới

```
                 ┌───────────────────────────────────────────────┐
   vòng chậm     │  LÕI NHÂN CÁCH (bền, có phiên bản)            │
   (nhìn lại, ──►│  nét tính cách · giá trị, mục tiêu, cách ứng  │
    có duyệt)    │  xử · câu chuyện về bản thân · luật "nếu–thì" │
                 └───────────────────────┬───────────────────────┘
                                         │
   TÌNH HUỐNG ──────────────────────────►│
   ai đang nghe · quan hệ · chuyện gì    ▼
   đang xảy ra                 ┌──────────────────┐      ┌─────────────────────┐
                               │ TRẠNG THÁI LÚC   │◄─────│ LUẬT NGOÀI MODEL    │
   TRÍ NHỚ CÓ ĐỊA CHỈ ────────►│ NÀY (mỗi lượt)   │      │ chuẩn mực · cam kết │
   người · sự việc · quyền     └────────┬─────────┘      │ ranh giới · quyền   │
   được nghe · nguồn gốc                │                └──────────┬──────────┘
            ▲                           ▼                           │
            │                  chọn việc cần làm ──► nói thành lời ─┤ soát trước khi nói
            │                                             │         ▼
            └──────────── ghi lại (có nguồn gốc) ◄────────┴──── câu trả lời
```

| Khối | Ý chính | Bài nêu ra | Sức nặng bằng chứng |
|---|---|---|---|
| 1. Lõi nhân cách | Bền, nhiều lớp, có phiên bản, chứa cả luật "nếu–thì" | PersonaOS, SPIN, Social Agents, PsyAgent | Khá: lõi phong phú hơn hẳn lõi mỏng (4,45 so với 3,76 và 2,77) |
| 2. Tình huống | Một mô tả rõ: ai nghe, quan hệ, sự việc | PersonaOS, Social World Model, SOTOPIA | Vừa |
| 3. Trạng thái lúc này | Lớp trung gian giữa lõi và lời nói; thay đổi tạm tách khỏi thay đổi lâu dài | PersonaOS, SPIN, Wang và cộng sự | Lẫn lộn: SPIN thấy có ích; PersonaOS chỉ thêm 0,03 |
| 4. Trí nhớ có địa chỉ | Gắn người, sự việc, nguồn gốc, quyền nghe; mỗi người một hồ sơ | EP-Mem, Collaborative Memory, Agentopia, Generative Agents | Khá cho việc nhớ (0,88 so với 0,28); khá cho việc giảm lộ (EP-Mem) |
| 5. Người và quan hệ | Ai là ai, là gì của nhau, thân tới đâu | SOTOPIA, Agentopia, EP-Mem | Vừa. Chưa bài nào có đồ thị gia đình |
| 6. Luật ngoài model | Chuẩn mực, cam kết, quyền; chặn khi lưu, khi truy hồi, khi nói | Social Agents, EP-Mem, Collaborative Memory | Khái niệm là chính; EP-Mem có số |
| 7. Ghép ngữ cảnh | Ba lớp: vai, cảnh, hội thoại | Agentopia | Yếu: không có thí nghiệm tách lớp |
| 8. Làm gì rồi mới nói gì | Tách hành động khỏi lời; soát trước khi nói | Social World Model, PersonaOS | Yếu |
| 9. Vòng chậm có kiểm soát | Nhìn lại, đề xuất sửa lõi, thử, duyệt, lưu phiên bản | PersonaOS, Wang và cộng sự, Generative Agents | Vừa: cơ chế rõ, kết quả dài hạn mình chưa đọc tới |

---

## 5. So với Lym hiện tại và bản thiết kế nhiều vai

| Khối | Lym đã có | Còn thiếu hoặc khác |
|---|---|---|
| 1. Lõi | Prompt tính cách theo preset, một câu lõi, câu mẫu, lịch sử phiên bản tính cách (đợt 2) | **Lõi còn mỏng.** Chỉ tương đương lớp "nét tính cách". Chưa có giá trị, mục tiêu, cách ứng xử quen thuộc viết rõ; chưa có luật "nếu–thì" gom về một chỗ |
| 2. Tình huống | Rải rác: phát hiện tạm biệt, xin lỗi, đang buồn (trong phần tâm trạng); người nghe (thiết kế nhiều vai) | **Chưa có một khái niệm "tình huống" thống nhất.** Mỗi tín hiệu nằm một nơi |
| 3. Trạng thái | Tâm trạng chậm, cảm xúc nhanh, độ ấm, dỗi – làm lành (đợt 3); khung quan hệ theo người nghe | Khớp. Khác các bài ở chỗ **code tính trạng thái**, không gọi model. Bảng "mức thân × tính cách → cách thể hiện" chính là luật "nếu–thì" kiểu CAPS viết thành bảng |
| 4. Trí nhớ | Fact, nhật ký, ký ức của Lym, tóm tắt; thiết kế nhiều vai thêm về ai, ai kể, ai biết, ai được nghe | Khớp với EP-Mem và Collaborative Memory. Thiếu: "bản kể cho người ngoài đã viết lại" (mới có hai ô ghi chú anh tự viết); chưa ghi Lym **đã kể gì cho ai** |
| 5. Người và quan hệ | Thiết kế nhiều vai: bảng người, khung, độ thân riêng, đồ thị gia đình nhỏ | Đi xa hơn các bài (chúng để quan hệ là văn bản tự do). Thiếu: ước lượng **tâm trạng của người kia** ngoài vài mẫu câu cho anh |
| 6. Luật ngoài model | Luật tạm biệt, bộ kiểm sau khi sinh câu, cổng lọc trí nhớ, lời hứa trong ký ức của Lym | Khớp. Thiếu: lời hứa với người khác ngoài anh; cam kết chưa được soát lại trước khi nói |
| 7. Ghép ngữ cảnh | System prompt, thẻ nhắc vai sát cuối, lịch sử | Đã là ba lớp, chỉ chưa gọi tên như vậy |
| 8. Làm gì rồi nói gì | Gần như chưa: model vừa chọn vừa nói. Riêng vài việc đã do code quyết (chào khách, né, im lặng). *Cập nhật 09/12: đã có lọc lệnh công cụ giả (2.1b) và quyết việc trước khi nói bằng Gemini Decision 1 (2.2M).* | Thiếu, và không nên làm đầy đủ (mục 6) |
| 9. Vòng chậm | Lượt nền viết lại "em hiện tại"; lịch sử tính cách khôi phục được | Thiếu bước **đề xuất – duyệt**: hiện lượt nền viết thẳng, không qua xét |

Tóm lại: bản thiết kế nhiều vai phủ khối 4, 5, 6 và một phần khối 2, 3, 7. Đợt 3 phủ khối 3. Ba chỗ hổng thật sự là **khối 1 (lõi mỏng)**, **khối 2 (tình huống chưa thống nhất)** và **khối 9 (tiến hoá chưa có duyệt)**.

---

## 6. Có làm được cho Lym không

**Được, theo kiểu "CAPS bằng code".** Ràng buộc quyết định là hạn mức: 15 lượt/phút, 500 lượt/ngày mỗi model, và model nhỏ. Các bài trong nhóm A dùng 3 lượt gọi trở lên cho mỗi câu trả lời; Lym chỉ có một.

> **Cập nhật 09/12/2026:** hạn mức 15/500 chỉ đúng với 3.5 và 3.1 Flash Lite. Gemini Decision 1 có 200/phút, 10.000/ngày; Gemma 4 có 30/phút, 14.400/ngày; Embedding 1.000/ngày. Mỗi câu giờ có một lần gọi model chat, cộng hai lần gọi nhỏ chạy song song, không làm chậm câu trả lời: chấm câu (chuỗi 3.1 Flash Lite → Gemma 26B → Gemma 31B → model chat sau cùng, `appraisalService`) và quyết việc (Decision 1, chặng 2.2M).

| Phần | Đánh giá | Lý do |
|---|---|---|
| Lõi ba lớp, viết kỹ, có phiên bản | **Làm được, đáng làm nhất** | Chỉ là nội dung và cách tổ chức; không tốn lượt gọi. Là chỗ có bằng chứng mạnh nhất |
| Tình huống do code nhận diện | **Làm được** | Phần lớn tín hiệu đã có, chỉ cần gom lại |
| Trạng thái tính bằng bảng luật | **Làm được** (đã làm ở đợt 3) | Không tốn lượt gọi |
| Trí nhớ có địa chỉ và quyền nghe | **Làm được** | Đã thiết kế |
| Người, quan hệ, đồ thị gia đình nhỏ | **Làm được** | Vài chục người, file JSON là đủ |
| Soát câu trước khi nói bằng luật | **Làm được** | Đã thiết kế; chỉ sinh lại tối đa một lần |
| Vòng chậm có duyệt | **Làm được ở mức nhẹ** | Chạy nền, thưa (theo buổi hoặc theo ngày). Người duyệt là anh, trong Cài đặt |
| Hồ sơ từng người dạng văn bản | **Làm được** | Một đoạn tóm tắt mỗi người, lượt nền viết |
| Suy trạng thái bằng model mỗi lượt (PersonaOS, SPIN) | **Không đáng** | Gấp 2–3 lần hạn mức, chậm tiếng nói, lợi ích đo được rất nhỏ. *Cập nhật 09/12: vẫn không suy nhiều bước; nhưng có một lần gọi chấm câu nhỏ chạy song song (Bổ sung 2 của 2.2I), không làm chậm câu trả lời* |
| Soát câu bằng model trước khi nói | **Không đáng** | Thêm một lượt gọi và độ trễ; luật bắt được phần quan trọng |
| Tách hẳn "chọn hành động" thành một bước model | **Không đáng** | Như trên. Chỉ giữ ý: vài việc quan trọng do code quyết. *Cập nhật 09/12: đưa lại vào kế hoạch và đã làm thành chặng 2.2M (Gemini Decision 1 chạy song song, hạn mức riêng, câu thường không chậm hơn)* |
| Trọng số kiểu Jung, điểm Big Five dạng số | **Không cần** | Lym có ba preset và hai thanh trượt; thêm số không thêm giá trị |
| Thử đề xuất sửa lõi trên bản sao đóng băng | **Quá sức** | Cần nhiều lượt gọi. Thay bằng: anh xem và duyệt, luôn khôi phục được |
| Cây mức riêng tư nhiều tầng, tự tiến hoá chính sách | **Quá sức, không cần** | Ba mức (chỉ anh, người nhà, ai cũng được) cộng ngoại lệ từng fact là đủ |
| Huấn luyện model, mô phỏng xã hội nhiều agent | **Ngoài tầm** | Lym dùng API, một nhân vật |
| Ước lượng tâm trí người kia đầy đủ | **Để sau, làm hẹp** | Bằng chứng yếu. Chỉ giữ vài tín hiệu rõ về anh (buồn, mệt, vui) |

> **Sửa 08/12/2026:** nguyên tắc dưới đây đã lệch nghiên cứu. Nghiên cứu nói **LLM đọc hiểu và chấm câu nói của anh, code giữ trạng thái**. Điều "không đáng" chỉ là *gọi thêm model* để suy trạng thái. Nay model chat tự chấm câu của anh trong chính lượt trả lời (nhãn `[anh:...]`), code giữ số và máy trạng thái. Xem mục "Bổ sung" trong thiết kế gói an toàn.
>
> Đã đổi (09/12, Bổ sung 2 của 2.2I): việc chấm câu tách sang chuỗi model riêng (appraisalService), model chat không còn ghi nhãn này.

Nguyên tắc rút ra: **model chỉ làm một việc là nói thành lời**. Mọi thứ khác (ai đang nghe, được nhớ gì, phải lễ phép tới đâu, đang giận hay không, lõi có đổi không) do code và dữ liệu quyết, rồi đưa cho model dưới dạng lời văn ngắn.

---

## 7. Các khối của bộ não Lym

Chín khối, xếp thành ba tầng theo tốc độ thay đổi.

**Tầng bền (đổi theo tháng, chỉ khi anh đồng ý)**

- **K1. Lõi nhân cách.** Lym là ai. Ba lớp: nét tính cách; điều Lym coi trọng, muốn gì, quen ứng xử ra sao; câu chuyện về bản thân. Kèm một bảng luật "gặp tình huống này thì thường làm thế kia". Có phiên bản, khôi phục được. Dùng chung cho mọi người nghe. *(PersonaOS, SPIN, Social Agents, PsyAgent)*
- **K2. Chuẩn mực và ranh giới.** Vai vế, lễ phép, điều không bao giờ làm, các khung quan hệ. Là luật trong code. *(Social Agents, NormBank, SOTOPIA)*

**Tầng trung (đổi theo ngày, theo buổi)**

- **K3. Người và quan hệ.** Ai là ai, là gì của nhau, Lym gọi họ thế nào, thân tới đâu, một đoạn tóm tắt về từng người. *(SOTOPIA, Agentopia, EP-Mem)*
- **K4. Trí nhớ có địa chỉ.** Điều đã biết và chuyện đã xảy ra, mỗi mẩu ghi rõ về ai, ai kể, ai đã biết, ai được nghe, nghe ở đâu. Gồm cả ký ức của chính Lym và lời hứa. *(EP-Mem, Collaborative Memory, Generative Agents)*
- **K5. Trạng thái của Lym.** Tâm trạng, cảm xúc vừa rồi, độ ấm với anh, đang dỗi hay đã làm lành. *(PersonaOS, Wang và cộng sự; đợt 3)*

**Tầng nhanh (mỗi lượt)**

- **K6. Tình huống.** Ai đang nghe, ai đang nói, chuyện gì đang diễn ra (chào, tạm biệt, tâm sự, xin lỗi, nhờ việc, có khách). Do code nhận diện. *(PersonaOS, Social World Model)*
- **K7. Ghép ngữ cảnh.** Lấy K1–K6, **lọc theo người nghe**, xếp thành ba lớp: vai (lõi), cảnh (tình huống, khung quan hệ, trạng thái, trí nhớ được phép), hội thoại. Thẻ nhắc vai đặt sát cuối. *(Agentopia, bản thiết kế nhiều vai)*
- **K8. Nói và soát.** Model viết câu. Luật soát xưng hô, lễ phép, độ dài, dấu hiệu lộ, lời hứa trái cam kết. Sai thì sinh lại một lần hoặc dùng câu an toàn. *(PersonaOS phần soát; EP-Mem phần chặn lúc sinh)*

**Vòng chậm (chạy nền)**

- **K9. Ghi nhớ và nhìn lại.** Sau lượt nói: ghi trí nhớ có nguồn gốc, cập nhật trạng thái và độ thân. Theo buổi hoặc theo ngày: tóm tắt, viết lại hồ sơ từng người, và **đề xuất** thay đổi cho lõi hoặc quan hệ. Đề xuất không tự có hiệu lực: chờ anh duyệt. *(PersonaOS, Generative Agents, Wang và cộng sự)*

Quan hệ giữa các khối, thành ba luật:

1. **Dòng chảy một chiều mỗi lượt:** K6 chọn ra phần liên quan của K1–K5 → K7 lọc và ghép → K8 nói và soát → K9 ghi lại.
2. **Tầng nhanh không sửa được tầng bền.** Một câu nói, một buổi chat, hay một người khách không đổi được lõi, chuẩn mực hay khung quan hệ. Chỉ K9 được đề xuất, và anh quyết.
3. **Quyền nghe đi trước mọi thứ.** Không khối nào đưa dữ liệu vào prompt mà không qua bước lọc theo người nghe ở K7.

---

## 8. Lộ trình: các vấn đề lớn để bẻ nhỏ dần

Mỗi vấn đề sẽ có thiết kế và kế hoạch riêng theo quy trình trong `CLAUDE.md`. Thứ tự theo phụ thuộc và theo sức nặng bằng chứng.

| # | Vấn đề lớn | Khối | Tình trạng | Câu hỏi phải trả lời khi bẻ nhỏ |
|---|---|---|---|---|
| V1 | Cảm xúc và quan hệ với anh | K5 | ✅ Xong ở đợt 3 (2.2H) | — |
| V2 | **Làm dày lõi nhân cách** | K1 | ✅ Xong cho sweet (giai đoạn 1, 2.2K) | Ba lớp viết gì cho từng preset? Luật "nếu–thì" gồm những dòng nào? Bao nhiêu chữ thì model nhỏ còn giữ được? Đo bằng `eval:persona` |
| V3 | **Tình huống thống nhất** | K6 | ✅ Xong ở giai đoạn 1 (2.2K) | Danh sách loại tình huống; gom các bộ phát hiện đang rải rác về một chỗ; tình huống chọn phần nào của lõi và trí nhớ |
| V4 | Người nghe và cổng lọc | K3, K6, K7 | Đã thiết kế (giai đoạn A–B của bản nhiều vai) | Các câu Q1–Q12 trong bản đó |
| V5 | Xưng hô, chuẩn mực, soát câu | K2, K8 | Đã thiết kế (giai đoạn C) | Bảng khung và ngưỡng, chỉnh bằng eval |
| V6 | Trí nhớ theo người và đồ thị gia đình | K3, K4 | Đã thiết kế (giai đoạn D, mục 19) | Mức chi tiết của bảng họ hàng |
| V7 | **Cam kết** | K4, K8 | Mới, nhỏ | Lời hứa với ai, hạn khi nào, soát thế nào để Lym không nói trái lời đã hứa |
| V8 | **Bản kể cho người ngoài** | K4, K9 | Mới | Lượt nền có được soạn sẵn "điều nói được về anh" để anh duyệt không? Có ghi Lym đã kể gì cho ai không? |
| V9 | **Tiến hoá có duyệt** | K9, K1 | Mới | Cái gì được đề xuất đổi (lõi, hồ sơ người, quan hệ)? Bao lâu một lần? Màn duyệt ra sao? |
| V10 | Hiểu người kia đang thế nào | K6 | Để sau | Chỉ làm khi V2–V9 ổn; bằng chứng hiện yếu |
| V11 | Live Mode cho tất cả các khối | K7, K8 | Để sau | Live không soát được trước khi nói; phụ thuộc kết quả eval |
| xuyên suốt | Đo lường | — | Có `eval:persona`; `eval:audience` đã thiết kế | Mỗi vấn đề thêm kịch bản của mình; luôn có cờ tắt để đo phần đóng góp |

Thứ tự đề xuất: V1 (xong nốt) → V4 → V5 → V2 và V3 (làm cùng, vì cùng sửa phần lõi của prompt) → V6 → V7 → V8 → V9 → V10, V11.

Lý do đặt V4–V5 trước V2: chuyện lộ bí mật và hỗn với người lớn là rủi ro thật ngay khi anh đưa máy cho mẹ, còn lõi mỏng chỉ làm Lym kém hay. Nếu anh chưa cần nói chuyện với người nhà sớm, đổi V2–V3 lên trước cũng hợp lý, vì đó là phần có bằng chứng mạnh nhất và rẻ nhất.

---

## 9. Điều chưa chắc

- Con số 4,48 so với 4,45 (PersonaOS) là trên một nhân vật phim, giám khảo là LLM. Nó cho thấy bộ máy trạng thái bằng model ít lợi, nhưng không chứng minh rằng trạng thái tính bằng code của Lym là đủ. Phải đo bằng eval của Lym.
- Không bài nào thử trên Gemini Flash-Lite, trên tiếng Việt, hay trên một bạn đồng hành nói chuyện với người nhà.
- Lõi dày hơn có thể làm model nhỏ loãng chú ý (đợt 3 đã ghi nhận model nhỏ kém đi khi gánh thêm). V2 phải tìm điểm cân bằng bằng thử nghiệm.
- Bốn trong mười bài là preprint 2026 chưa bình duyệt; một bài là khung khái niệm không có thí nghiệm.
- Mình đọc qua công cụ, với sáu bài chỉ tới khoảng nửa đầu. Các phần chưa đọc tới (kết quả cập nhật dài hạn của PersonaOS, phần sau của Agentopia) có thể có chi tiết làm đổi nhận định.

## 10. Câu hỏi cho anh

1. **Ưu tiên:** làm phần nói chuyện với người nhà trước (V4–V5), hay làm dày lõi nhân cách trước (V2–V3)?
2. **Lõi của Lym:** anh có muốn tự viết phần "Lym coi trọng điều gì, muốn gì, câu chuyện của Lym" không, hay để mình soạn bản nháp theo ba preset cho anh sửa?
3. **Tiến hoá:** anh có muốn Lym thay đổi dần theo thời gian (có đề xuất, anh duyệt) không, hay giữ Lym cố định và chỉ quan hệ thay đổi?
4. **Mức tự động của trí nhớ kể cho người ngoài:** chỉ dùng điều anh tự viết, hay cho lượt nền soạn sẵn để anh duyệt?
