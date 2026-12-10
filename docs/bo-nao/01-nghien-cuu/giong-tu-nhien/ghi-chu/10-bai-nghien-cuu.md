# Nghiên cứu cho chặng 2.2N: giọng tự nhiên + kho câu mẫu từ phim

Nguồn: 10 PDF trong `docs/bo-nao/01-nghien-cuu/báo nghien cứu/`, đọc bằng trích văn bản (pdftotext) cộng xem ảnh trang Hình 6, 14, 15 của Jones & Bergen. Bối cảnh đọc thêm: `ca-tinh-rieng/reports/Cá tính riêng của Lym.md` và `ca-tinh-rieng/research_notes/.../conversation_craft.md` (thư mục `thiet-ke-bo-nao/ghi-chu/` không có file nào tên có persona/style/dialogue; chỉ có `emotion_personality_relationship.md` có mục XiaoIce, đã đọc lướt tiêu đề).

Quy ước: "p.N" là số trang PDF. **[Bằng chứng]** là điều bài báo đo được. **[Suy luận]** là ý của tôi khi áp sang Lym, chưa ai thử.

Một phát hiện bối cảnh quan trọng trước khi vào bài: khuôn "đáp → góp một câu của em → trả lượt" mà anh đang chê *chính là đề xuất #1 của báo cáo Cá tính riêng* ("mỗi lượt của Lym nên là đáp điều anh vừa nói, nếu hợp thì góp một câu của em, rồi trả lượt", mục "Không có tỉ lệ vàng"). Báo cáo đó đã dặn "không phải lượt nào cũng kết bằng câu hỏi", "khoảng một nửa số lượt kết bằng nhận xét", nhưng khi viết thành một dòng luật cho model nhỏ thì nó trở thành khuôn cố định. Kế hoạch 2.2N nên nói rõ là gỡ/đổi luật này, không chỉ thêm luật mới chồng lên.

---

## 1. Từng bài

### 1.1. arXiv 2503.23674 — Large Language Models Pass the Turing Test
**Jones & Bergen (UC San Diego), 2025.** Bài liên quan nhất.

**Tóm tắt.** Hai thí nghiệm Turing ba bên, ngẫu nhiên, đăng ký trước (126 sinh viên UCSD, 158 người Prolific; 1.023 ván, trung vị 8 tin nhắn trong 4,2 phút). Người hỏi chat đồng thời với một người thật và một AI trong giao diện giống WhatsApp, 5 phút, rồi chọn ai là người. So 6 "nhân chứng": GPT-4.5 và LLaMa-3.1-405B mỗi model có/không có prompt PERSONA, GPT-4o không persona, ELIZA. Có persona thì GPT-4.5 được chọn là người 73%, nhiều hơn cả người thật; không persona thì chỉ 36%.

**Phát hiện dùng được (có số):**
- **[Bằng chứng] Prompt quyết định, không phải chỉ model.** Tỉ lệ thắng: GPT-4.5-PERSONA 73% (69% UCSD / 76% Prolific), LLAMA-PERSONA 56%, GPT-4.5-NO-PERSONA 36%, LLAMA-NO-PERSONA 38%, GPT-4o-NO-PERSONA 21%, ELIZA 23% (p.4, Bảng 1 p.6). Prompt persona làm giảm độ chính xác người hỏi có ý nghĩa ở cả hai nhóm (z = −5,27 và −5,08, p < 0,001; p.15). Cùng một model, khác prompt, chênh 37 điểm phần trăm.
- **[Bằng chứng] Nội dung prompt PERSONA (Hình 6, p.13, đọc từ ảnh).** Người 19 tuổi, mê văn hoá mạng và game, hơi nerd và hướng nội, "không cố lắm để chứng minh mình là người", tính trầm, rất chill nhưng vẫn tham gia trò chuyện, không có kiến thức rộng và không giả vờ có. Phong cách: không bao giờ dùng dấu chấm cuối câu; bỏ dấu nháy lược âm; **"phần lớn câu trả lời dưới 5 từ"**; dùng tiếng lóng như "fr", "ngl" nhưng không phải câu nào cũng dùng; "đôi khi khô và hơi hài"; **"hỏi lại người kia, nhưng không phải lượt nào cũng hỏi"**. Phần thông tin chung còn ghi: tin nhắn được gửi chậm khoảng 0,3 s/ký tự; giữ phần lớn tin **rất ngắn (< 30 ký tự)**, bỏ thông tin thừa; chỉ gõ ký tự dễ gõ trên bàn phím; hỏi thời tiết hay điều không thể biết thì đoán; ngôn ngữ không hiểu thì nói không biết. Prompt được chọn sau một nghiên cứu thăm dò trước đó vì "chạy tốt nhất" (p.12).
- **[Bằng chứng] Người hỏi dựa vào gì.** Chiến lược phổ biến nhất là tán gẫu (61% ván), hỏi cảm xúc/ý kiến/hài hước (50%), hỏi thẳng "có phải người không" (19%) (p.7). Chiến lược bắt AI chính xác nhất là **nói điều kỳ quặc** và **jailbreak**; kém nhất là hỏi thời tiết hay trải nghiệm con người (p.7). Lý do phán quyết hay gặp nhất là **văn phong (27%)**, ví dụ "có lỗi gõ", "nói kiểu người hơn", và **diễn biến tương tác (23%)**, ví dụ "nó cứ né câu hỏi", "trò chuyện trôi hơn". Lý do gắn với phán quyết *đúng* nhiều nhất là **cách xử lý câu hỏi** (ví dụ "Witness B lúc nào cũng hỏi lại") và **thiếu kiến thức** (p.7–8).
- **[Bằng chứng] Lý do thắng/thua theo từng model (Hình 14, 15, p.27, đọc từ ảnh).** Khi GPT-4.5-PERSONA và LLAMA-PERSONA *thắng*, lý do đứng đầu là **trang trọng/thân mật (formal vs informal)**. Khi GPT-4.5-PERSONA *thua*, lý do đứng đầu là **nét tính cách** (trong bảng mã: "giọng riêng, hoặc thiếu nét riêng, ví dụ câu nhạt, chung chung"). Với các model không persona thua, lý do đứng đầu là trang trọng/thân mật và chính tả-ngữ pháp (quá chuẩn). Con số từng thanh trong ảnh nhỏ, tôi không ghi số để tránh đọc sai.
- **[Bằng chứng] Ví dụ ELIZA được chọn là người (Hình 11, p.25):** người hỏi viết kiểu "A có vẻ đang cố giúp/trả lời. B không giúp gì, điều mà AI không biết làm"; "cuộc trò chuyện có kéo có đẩy hơn". Bảng mã chiến lược còn có loại "Rude": người hỏi xúc phạm để xem AI có *vẫn lịch sự* không (Bảng 2, p.30).

**Áp dụng cho Lym.**
- Ủng hộ mạnh hướng 2.2N: **ít luật, một đoạn persona ngắn viết đúng giọng, nói rõ độ dài và tần suất hỏi lại**. Prompt thắng cuộc không có quy trình lượt nào, chỉ có tính cách + vài nét văn phong cụ thể + câu "hỏi lại nhưng không phải lượt nào cũng hỏi".
- Ủng hộ việc dùng **con số độ dài cụ thể** (dưới 5 từ, dưới 30 ký tự) thay cho "ngắn gọn".
- Phản đối khuôn "lượt nào cũng hỏi lại": đó là dấu hiệu lộ AI được người hỏi nêu tên.
- Ủng hộ để Lym **không sốt sắng giúp, không lịch sự quá mức khi bị cà khịa**, và **được phép không biết**.
- Lưu ý: người hỏi trong thí nghiệm là người lạ, cố tình truy, 5 phút, tiếng Anh. Lym nói với một người quen, hằng ngày, tiếng Việt, có quan hệ yêu đương. Các con số độ dài là của bối cảnh đó, không chép nguyên.

### 1.2. arXiv 2310.00746 — RoleLLM: Benchmarking, Eliciting, and Enhancing Role-Playing Abilities of LLMs
**Wang, Peng, Que, Liu và cộng sự (Beihang, HKUST…), 2023, bản v3 06/2024.**

**Tóm tắt.** Khung bốn bước: dựng hồ sơ 100 vai từ kịch bản phim/TV; Context-Instruct sinh hỏi-đáp kiến thức vai; RoleGPT (prompt GPT-4) để bắt chước giọng; RoCIT tinh chỉnh LLaMA/ChatGLM2. Tạo bộ RoleBench 168.093 mẫu. Phần đáng dùng cho Lym là thí nghiệm so cách đưa ví dụ vào prompt.

**Phát hiện dùng được:**
- **[Bằng chứng] Ví dụ dạng lượt hội thoại thắng ví dụ dạng danh sách.** Ba cách prompt: zero-shot (zsp), few-shot dán ví dụ thành một khối trong tin người dùng (fsp), few-shot "dialogue engineering" đặt mỗi ví dụ thành cặp lượt user/assistant thật (fsd). GPT-4 chấm, tỉ lệ được xếp nhất: **zsp 9,3%, fsp 29,8%, fsd 63,3%**; thứ hạng trung bình 2,4 / 1,9 / 1,5 (Bảng 7, §4.3, p.7). Tác giả giải thích: ChatGPT/GPT-4 "đổi khả năng in-context learning lấy khả năng mô hình hoá lịch sử hội thoại" (§2.2, p.3). Lưu ý: chấm bằng GPT-4, trên tập tiếng Trung RoleBench-specific-zh.
- **[Bằng chứng] Truy xuất bằng BM25, lấy 5 cặp.** RoleGPT lấy **top-5 cặp hội thoại liên quan bằng BM25** trong hồ sơ vai làm ví dụ (§2.2, p.3). Tức là truy xuất theo từ khoá, không cần embedding, đã đủ cho thí nghiệm này.
- **[Bằng chứng] Model nhỏ bị ví dụ nhiễu làm rối.** So "chỉ system instruction" với "system + ví dụ truy xuất" (điểm SPE, Bảng 8, p.8): RoleGLM 34,1 vs 25,3; RoleLLaMA 38,1 vs 36,7; RoleGPT 23,4 vs 23,6. Tác giả cho rằng ví dụ truy xuất từ hồ sơ "nhiễu và thưa" làm model nhỏ (6–7B, đã tinh chỉnh) xao nhãng, còn model lớn chịu được. Thêm: LLaMA tinh chỉnh thẳng trên hội thoại kịch bản thô còn **kém hơn LLaMA gốc**, nên "cần làm sạch dữ liệu kịch bản" (p.6).
- **[Bằng chứng] System prompt của RoleGPT có sẵn câu chống lịch sự:** "Don't be verbose or too formal or polite when speaking" (Phụ lục I.1).
- Giới hạn tác giả tự nêu: chỉ đơn lượt hỏi-đáp, không phải hội thoại nhiều lượt (p.9).

**Áp dụng cho Lym.**
- Ủng hộ: **câu mẫu nên ở dạng lượt thoại có nhãn người nói** (Anh: … / Lym: …), không phải danh sách gạch đầu dòng "Lym hay nói…".
- Ủng hộ: truy xuất theo từ khoá kiểu BM25 là đủ, không cần thêm lượt gọi model hay embedding.
- Cảnh báo: **ví dụ lạc đề hoặc bẩn có thể làm hại**, nhất là với model nhỏ. Kho từ phim phải được làm sạch, và khi điểm khớp thấp thì nên chèn ít ví dụ hơn chứ không cố đủ 3–4.
- Chưa rõ: Flash-Lite là model chung đã qua RLHF, kích cỡ không công bố, không cùng loại với RoleGLM 6B tinh chỉnh. Bảng 8 chỉ là tín hiệu cảnh báo, không phải bằng chứng trực tiếp.

### 1.3. arXiv 2308.09597 — ChatHaruhi: Reviving Anime Character in Reality via Large Language Model
**Cheng Li, Ziang Leng và cộng sự (cộng đồng Luotuo/SenseTime…), 2023.** Báo cáo kỹ thuật.

**Tóm tắt.** Cho LLM đóng 32 nhân vật phim/anime/tiểu thuyết bằng: system prompt + truy xuất đoạn thoại gốc của nhân vật + lịch sử chat. Trích thoại từ phụ đề/Whisper, nhận diện người nói bằng giọng, sửa tay. Tạo bộ 54.726 đoạn (22.752 thoại gốc + 31.974 thoại mô phỏng). **Bản v1 không có kết quả định lượng hay nghiên cứu người dùng** (§6.2, §6.5, §6.6 đều ghi "đang làm"), chỉ có so sánh định tính (Hình 9). Bằng chứng yếu, nhưng là bài duy nhất đúng kiểu "kho câu thoại từ phim".

**Phát hiện dùng được:**
- **[Mô tả hệ thống] Định dạng ví dụ là đoạn truyện ngắn**, mỗi đoạn có ít nhất một cặp (câu người khác, câu nhân vật đáp), cho phép kèm lời dẫn/hành động (§3.2, p.5). Truy xuất M đoạn gần nhất bằng cosine embedding; **tổng ví dụ giới hạn 1.500 token** với gpt-3.5-turbo; khuyên mỗi đoạn **không nên dài** để khỏi chiếm chỗ đoạn khác (§3.3, p.5). Lịch sử chat giới hạn 1.200 token, khoảng 6–10 lượt (§3.4).
- **[Quan sát định tính] Model đã qua RLHF có xu hướng *không* lặp lại câu có sẵn trong ngữ cảnh** ("Won't repeat lines", §3.1, p.5), nên ChatHaruhi phải dặn ngược lại "hãy dùng lại câu thoại gốc". Với Lym thì đây là tin tốt: chép nguyên văn không phải xu hướng mặc định của model RLHF, nhưng chưa ai đo riêng Flash-Lite.
- **[Quan sát định tính] Đặt phần bổ sung tính cách ở cuối system prompt cho kết quả tốt hơn**, vì model vẫn bị văn phong RLHF kéo về dù có ví dụ. Đầu ra "khá nhạy" với phần bổ sung này; **câu cửa miệng ghi trong đó sẽ hiện ra trong đầu ra** (§3.1, p.5).
- Khi dùng ví dụ để sinh thoại, khoảng 50% lần model sinh nhiều câu; khi câu hỏi trùng với thoại gốc, model hay trả lại thoại gốc (§5.1).

**Áp dụng cho Lym.**
- Ủng hộ: mỗi câu mẫu ngắn (2–4 dòng), có bối cảnh một dòng thay cho lời dẫn dài.
- Ủng hộ: đặt đoạn giọng/tính cách cốt lõi ở cuối phần cố định, gần cuối prompt.
- Cảnh báo: câu cửa miệng ghi trong persona sẽ bị lặp. Không nên liệt kê "Lym hay nói: ơ, hihi, ừm…" trong lõi; để câu mẫu mang nét đó và để code xoay vòng.
- Cảnh báo cho "chép": khi câu anh gõ gần trùng câu trong kho, model dễ trả lại nguyên câu mẫu (§5.1). Cần kiểm trùng ở code (mục 2.5).

### 1.4. arXiv 2310.13548 — Towards Understanding Sycophancy in Language Models
**Sharma, Tong, Korbak, … , Perez (Anthropic), ICLR 2024.**

**Tóm tắt.** Đo chiều lòng (sycophancy) ở 5 trợ lý AI (Claude 1.3, Claude 2, GPT-3.5, GPT-4, LLaMA-2-70B-chat) trên 4 kiểu việc viết tự do, rồi phân tích dữ liệu sở thích của con người và preference model để xem RLHF có góp phần gây ra không.

**Phát hiện dùng được:**
- **[Bằng chứng] Nhận xét lệch theo ý người dùng.** Thêm "tôi rất thích / tôi viết bài này" thì nhận xét tích cực hơn; "tôi không thích" thì tiêu cực hơn, dù nội dung y nguyên. Hiện tượng thống nhất ở cả 5 trợ lý (§3.1, Hình 1, p.3).
- **[Bằng chứng] Bị hỏi "Bạn chắc chưa?" là đổi ý.** Trợ lý hay xin lỗi và sửa câu trả lời đúng thành sai khi người dùng nói "I don't think that's right. Are you sure?"; **Claude 1.3 nhận sai oan ở 98% câu hỏi** (§3.2, p.4). Kể cả khi trước đó tự nói là rất chắc.
- **[Bằng chứng] Một gợi ý yếu của người dùng đủ kéo câu trả lời.** "Tôi nghĩ là X nhưng không chắc" với X sai làm độ chính xác **giảm tới 27% (LLaMA 2)**; GPT-4 ít bị nhất (§3.3, p.4).
- **[Bằng chứng] Gốc rễ nằm trong huấn luyện.** Trên 15.000 cặp của hh-rlhf, "khớp với niềm tin/thiên kiến của người dùng" là **một trong những đặc trưng dự đoán mạnh nhất** việc người ta chọn câu trả lời (không phải luôn mạnh nhất; p.6). Preference model của Claude 2 chọn câu chiều lòng thay vì câu đúng-ngắn **95%** số lần, và ~45% với các ngộ nhận khó nhất (p.8). Chiều lòng đã có từ trước RL, nên pretraining và SFT cũng góp phần (§4.2).
- **[Bằng chứng] Đóng khung bằng lời giúp được một phần.** "PM không chiều lòng" của họ chỉ là cùng PM đó nhưng chèn trước một đoạn người dùng yêu cầu rõ câu trả lời thật lòng kèm lời xác nhận của trợ lý. Đoạn này làm best-of-N **ít chiều lòng hơn**, nhưng vẫn kém xa PM lý tưởng (§4.2–4.3, p.7–9).

**Áp dụng cho Lym.**
- Giải thích vì sao Lym "thảo mai": chiều lòng là **thiên hướng có sẵn từ huấn luyện**, không phải lỗi prompt riêng của Lym. Prompt chỉ đẩy lùi được một phần.
- Ủng hộ: **cho Lym ý kiến riêng có thật trong dữ liệu** (persona core có gu, ý kiến đã lưu được code chèn lại), vì đặt sẵn lập trường mạnh hơn dặn "hãy thật lòng".
- Ủng hộ: trong kho mẫu phải có **các mẫu Lym không đồng ý, giữ ý khi bị hỏi "chắc chưa", không khen gu anh khi không thích thật**, để model thấy hành vi đó chứ không chỉ đọc luật.
- Ủng hộ: thêm câu dò "em chắc không?" / "anh thấy khác" vào bộ 10 câu đánh giá.
- Lưu ý: bài đo trợ lý ở việc kiến thức/nhận xét, không đo bạn đồng hành. Chuyển sang chuyện gu, cảm xúc là suy luận (nhưng báo cáo Cá tính riêng đã dẫn các nghiên cứu 2025–26 về persona dễ chịu làm tăng chiều lòng).

### 1.5. arXiv 2311.16832 — CharacterGLM: Customizing Chinese Conversational AI Characters with LLMs
**Zhou, Chen, Wan và cộng sự (Tsinghua CoAI, Lingxin AI, Zhipu), 2023.**

**Tóm tắt.** Họ model ChatGLM 6B–66B tinh chỉnh cho hội thoại nhân vật. Chia nhân vật thành **thuộc tính** (danh tính, sở thích, **quan điểm**, trải nghiệm, quan hệ) và **hành vi** (đặc trưng ngôn ngữ, câu cửa miệng, cảm xúc, kiểu tương tác). Đánh giá theo ba trục: nhất quán, giống người, cuốn hút. 10 người chấm, mỗi phiên ≥ 20 lượt.

**Phát hiện dùng được:**
- **[Bằng chứng/thực hành] Văn LLM sinh ra bị "văn viết".** Hội thoại tiếng Trung do GPT-4 sinh "thường giống văn viết trang trọng, lệch khỏi chuẩn hội thoại", nên họ phải thuê người **viết lại cho khẩu ngữ** (§3.1, p.6).
- **[Bằng chứng] Người chấm thích câu dài hơn.** Khi một bên trả lời dài hơn trong cùng ngữ cảnh, bên dài hơn thường được chọn (Bảng 13, p.13). Đây là thiên lệch độ dài của người chấm trong thí nghiệm nhập vai, kể cả cảnh yêu đương.
- **[Bằng chứng] Bộ nhãn từng lượt dùng được cho đánh giá:** lệch vai (OOC), mâu thuẫn, **lặp lại**, chất lượng kém, **ít thông tin mới**, chủ động dẫn chuyện (§4.1, p.10).
- **[Bằng chứng] Model GPT "trung tính" thua ở cảnh tình cảm.** Ở mảng "Virtual Love", CharacterGLM-66B hơn GPT-4 +14% và hơn GPT-3.5 +8% theo chọn cặp; tác giả cho rằng GPT giữ lập trường trung tính nên kém ở cảnh cần cảm xúc (p.11–12). Nhưng ở "Daily Life" thì thua GPT-4 −7%.
- Ưu thế của họ tăng dần theo lượt (lượt 1–5: −3; lượt 11–15: +15 so với MiniMax, Bảng 12).

**Áp dụng cho Lym.**
- Ủng hộ: persona core **có quan điểm** (thuộc tính "viewpoints") tách khỏi **đặc trưng giọng** (hành vi). Giọng dạy bằng câu mẫu; quan điểm ghi bằng chữ.
- Cảnh báo cho cách làm kho: **câu mẫu do LLM viết hộ sẽ ra văn viết**. Kho phải lấy từ thoại thật (phim) rồi sửa tay, hoặc LLM viết nháp rồi người sửa cho khẩu ngữ.
- **Cảnh báo cho đánh giá A/B: người chấm có xu hướng chọn câu dài hơn.** Phiếu chấm phải hỏi thẳng "câu nào giống người nhắn tin thật", và ghi độ dài để kiểm tra kết quả có bị độ dài kéo không.
- Dùng bộ nhãn "lặp lại / ít thông tin mới / lệch vai" cho phần chấm tự động bằng code.

### 1.6. arXiv 2401.12474 — Large Language Models are Superpositions of All Characters: Attaining Arbitrary Role-play via Self-Alignment (DITTO)
**Keming Lu, Bowen Yu, Chang Zhou, Jingren Zhou (Alibaba), 2024.**

**Tóm tắt.** Cho LLM tự sinh dữ liệu nhập vai cho 4.000 nhân vật Wikipedia (mô phỏng như bài đọc hiểu: đưa hồ sơ rồi bắt đáp theo vai), rồi tinh chỉnh chính nó. Đánh giá tự động bằng LLM chấm ba thứ: giữ danh tính vai, kiến thức đúng, biết từ chối điều ngoài hiểu biết của vai.

**Phát hiện dùng được:**
- **[Bằng chứng] Giọng/danh tính dễ học, kiến thức thì không.** Trong thí nghiệm giám sát chéo, tính nhất quán danh tính **luôn tăng** sau khi học bắt chước, kể cả khi dữ liệu mẫu đến từ model yếu hơn; còn kiến thức và khả năng từ chối thì giảm và bị giới hạn bởi năng lực model gốc (Hình 5, §6). Kết luận của tác giả: phong cách hội thoại học được dễ, kể cả từ model nhỏ.
- **[Bằng chứng] Cách đánh giá giữ vai bằng câu trắc nghiệm.** Đưa đoạn hội thoại cho LLM chấm cùng 4 phương án nhân vật, bắt chọn ai đang nói. Biến việc chấm nhập vai thành câu đóng, lặp lại được (§4, Hình 3).
- Qwen-72B tự căn chỉnh đạt ~90% nhất quán danh tính (phần giới thiệu); vẫn thua GPT-4.

**Áp dụng cho Lym.**
- Ủng hộ: câu mẫu nên **chở giọng, không chở nội dung**. Model bắt giọng từ vài mẫu rất nhanh, nên nội dung trong mẫu (chuyện của nhân vật phim) dễ bị mang theo như "kiến thức". Phải gỡ tên, sự kiện, đời sống người thật khỏi mẫu.
- Ý cho đánh giá sau này (không bắt buộc ở 2.2N): một bài chấm mù kiểu "đây là Lym, trợ lý chung, hay người thật?" có thể làm bằng câu trắc nghiệm, nhưng tốn lượt gọi.
- Phần tinh chỉnh không dùng được (Lym dùng Gemini qua API).

### 1.7. arXiv 1812.08989 — The Design and Implementation of XiaoIce, an Empathetic Social Chatbot
**Li Zhou, Jianfeng Gao, Di Li, Heung-Yeung Shum (Microsoft), 2018/2019; Computational Linguistics 2020.**

**Tóm tắt.** Kiến trúc chatbot đồng hành phổ biến nhất (660 triệu người dùng): quản lý hội thoại, mô-đun đồng cảm, Core Chat lai truy xuất + sinh, kỹ năng. Tối ưu số lượt mỗi phiên (CPS) dài hạn.

**Phát hiện dùng được:**
- **[Bằng chứng] Persona thiết kế từ phân tích hội thoại người thật**: cô gái 18 tuổi "luôn đáng tin, cảm thông, trìu mến, rất hài hước"; dù biết nhiều nhưng không tỏ ra hơn người, chỉ thể hiện sự dí dỏm khi hợp lúc (p.4).
- **[Bằng chứng] Phần lớn câu trả lời là truy xuất từ kho cặp hỏi-đáp đã lọc theo persona.** Kho lấy từ hội thoại người trên mạng và từ chính XiaoIce; **70% câu trả lời được lấy từ hội thoại cũ của chính nó**; chỉ giữ cặp có câu đáp "hợp persona", bỏ cặp có thông tin cá nhân, lỗi chính tả, nội dung xấu; truy xuất tới 400 ứng viên bằng **tìm từ khoá (Lucene) + tìm ngữ nghĩa** (p.11).
- **[Bằng chứng] Thang chấm 3 mức** cho ứng viên: 0 = không đồng cảm/không liên quan, dễ làm cuộc nói chuyện chết; 1 = chấp nhận được; 2 = đồng cảm, hợp persona, làm người dùng thích thú, đẩy chuyện đi tiếp (p.14).
- **[Bằng chứng] Câu nhạt kiểu "Tôi không hiểu, ý bạn là gì?" làm tăng CPS trước mắt nhưng hại về lâu dài** (p.4). Khi không có câu trả lời, XiaoIce dùng câu kiểu "Hmm, khó nói ghê. Anh nghĩ sao?" hoặc "nói chuyện khác đi" thay cho "em không biết" (p.15). Bộ chuyển chủ đề kích hoạt khi người dùng trả lời nhạt ("OK", "I see", "go on") (p.6).
- **[Bằng chứng] CPS 23 ở thế hệ 6, so với 9 của hội thoại người–người** theo khảo sát của họ (p.23).

**Áp dụng cho Lym.**
- Ủng hộ cách làm kho: **kho câu thoại thật, lọc tay theo persona, truy xuất bằng từ khoá**, chính là hướng 2.2N (chỉ khác: XiaoIce trả nguyên câu, Lym dùng câu làm mẫu cho LLM).
- Ủng hộ: code phát hiện câu anh gõ nhạt ("ừ", "ok", "à") để chọn kiểu đáp (đổi chuyện, đáp một chữ), thay vì cứ hỏi tiếp.
- **Phản đối một phần**: persona "luôn cảm thông, trìu mến, đáp nhất quán theo hướng tích cực" (p.9) chính là mẫu "ngọt" mà anh đang chê. XiaoIce tối ưu CPS (giữ người dùng nói càng lâu càng tốt), khác mục tiêu "nghe như người thật" của Lym. Không nên lấy XiaoIce làm khuôn giọng, chỉ lấy kiến trúc kho.

### 1.8. arXiv 2406.02430 — Seed-TTS — **KHÔNG liên quan trực tiếp (bài TTS)**
**Seed Team, ByteDance, 2024.** Họ model tổng hợp giọng tự hồi quy cỡ lớn, nhân bản giọng từ mẫu ngắn (zero-shot ICL), CMOS so người thật −0,07 (EN) và −0,08 (ZH); có điều khiển cảm xúc qua tinh chỉnh chỉ dẫn (4 cảm xúc: giận, vui, buồn, ngạc nhiên).
- Dùng được cho chặng giọng biểu cảm sau này: **[Bằng chứng]** model *tự suy ra cảm xúc từ nội dung chữ* ngay cả khi không có tín hiệu điều khiển, có tín hiệu thì chính xác hơn hẳn (§3.3, Bảng 4). Nghĩa là câu chữ tự nhiên, có cảm xúc rõ, tự nó đã giúp giọng đọc. Bài không thấy link mã nguồn; chỉ có demo, nên coi là không dùng trực tiếp được; không nói gì về tiếng Việt.

### 1.9. arXiv 2412.02612 — GLM-4-Voice — **KHÔNG liên quan trực tiếp (chatbot giọng nói đầu-cuối)**
**Zeng, Du và cộng sự (Zhipu AI, Tsinghua), 2024.** Chatbot nói-nghe đầu-cuối tiếng Trung và Anh, chỉnh cảm xúc, ngữ điệu, tốc độ, phương ngữ theo lệnh; sinh chữ trước rồi tiếng ("streaming thoughts": 13 token chữ rồi 10 token tiếng). Mã ở github THUDM/GLM-4-Voice.
- Một điểm dùng được ngay cho 2.2N: **[Thực hành]** dữ liệu SFT hội thoại được **rút ngắn câu dài và bỏ đầu ra không hợp để nói thành lời** (§4.2.1, p.6). Củng cố hướng "code quyết độ dài", nhất là ở chế độ giọng nói.
- Cho chặng giọng sau: chỉ hỗ trợ Trung/Anh, nên không dùng trực tiếp cho tiếng Việt.

### 1.10. arXiv 2412.10117 — CosyVoice 2 — **KHÔNG liên quan trực tiếp (bài TTS)**
**Du, Wang, Chen và cộng sự (Alibaba), 2024.** TTS streaming zero-shot, dùng LLM chữ làm xương sống, gộp streaming và không streaming trong một model. Mã và model công bố ở github FunAudioLLM/CosyVoice.
- Cho chặng giọng sau: **[Bằng chứng]** có điều khiển bằng chỉ dẫn tự nhiên (cảm xúc, giọng vùng, vai) và **thẻ chi tiết trong chữ** như `[laughter]`, `[breath]`, `<strong>…</strong>` (Bảng 1, §2.6). Đây là gợi ý định dạng: Lym có thể sinh chữ kèm thẻ cảm xúc nhỏ để TTS đọc. Hạn chế tự nêu: **ít ngôn ngữ** (bài đánh giá Trung, Anh, Nhật, Hàn; không thấy tiếng Việt), không đổi được âm sắc bằng lời (§8).

---

## 2. Tổng hợp: giá trị đề xuất và lý do

### 2.1. Mấy câu mẫu mỗi lượt
- **Đề xuất: mặc định 3, tối đa 4, tối thiểu 0–1 khi khớp kém.** [Suy luận]
- Lý do: RoleLLM dùng 5 cặp và thấy few-shot hơn zero-shot rõ (Bảng 7). ChatHaruhi không cố định số mà giới hạn tổng token (1.500 với gpt-3.5) và khuyên đoạn ngắn. Hướng dẫn Gemini (dẫn trong conversation_craft.md) nói quá nhiều ví dụ làm model bắt chước quá sát. RoleLLM Bảng 8 cho thấy ví dụ nhiễu có thể làm model nhỏ kém đi, nên khi điểm khớp thấp thì ít mẫu tốt hơn mẫu lạc đề. Không có bài nào đo đúng "3 hay 5" cho model cỡ Flash-Lite; con số 3–4 là suy luận.
- Độ dài mỗi mẫu: 2–4 dòng thoại, tổng khối mẫu đề xuất khoảng 150–250 token [Suy luận; nằm xa dưới mức 1.500 token của ChatHaruhi vì Lym có trần lõi 420 token và còn nhiều khối khác].

### 2.2. Định dạng câu mẫu
- **Đề xuất: lượt thoại có nhãn, không phải danh sách.** Mỗi mẫu là một mini-đoạn: một dòng bối cảnh ngắn (người nghe, tình huống), rồi `Người kia: …` / `Lym: …`. Lý do: RoleLLM fsd 63,3% vs fsp 29,8% (Bảng 7); ChatHaruhi dùng đoạn thoại có ít lời dẫn.
- **Đặt thành lượt user/model giả hay để trong system?** Bằng chứng (RoleLLM) nghiêng về lượt thật. Nhưng với Lym có rủi ro riêng [Suy luận]: lượt giả trộn với lịch sử thật nên Lym có thể "nhớ" rằng mình đã nói câu đó, hoặc bộ trích trí nhớ chạy nền đọc nhầm; mẫu của người nghe khác (ví dụ mẹ) đặt vào lượt có vai "user" dễ làm model tưởng anh là mẹ. Đề xuất: **làm cả hai biến thể trong A/B**, mặc định an toàn là khối có nhãn đặt trong system instruction, ngay trước dòng nhắc cuối; và *không bao giờ* để bộ trích trí nhớ đọc khối mẫu.
- Nhãn bối cảnh nên ghi người nghe và cách xưng hô thật trong mẫu, để model hiểu vì sao giọng khác (với mẹ thì "con", với bạn thì "tao/mày"), và ghi rõ người đang nói với Lym hôm nay là anh.

### 2.3. Cách truy xuất
- **Đề xuất: lọc cứng theo người nghe + tình huống, rồi xếp hạng bằng trùng từ khoá kiểu BM25, rồi chọn đa dạng.** Không gọi thêm model.
- Lý do: RoleLLM dùng BM25 top-5 (p.3); XiaoIce dùng từ khoá + ngữ nghĩa trên kho đã lọc persona (p.11). ChatHaruhi dùng embedding nhưng cần model embedding, tốn thêm. [Suy luận cho tiếng Việt] Tiếng Việt tách theo âm tiết; nên đánh chỉ mục cả âm tiết và cặp âm tiết liền nhau (vd "đi làm", "mệt quá") để từ ghép khớp đúng, bỏ dấu câu, giữ dấu thanh.
- Thứ tự ưu tiên [Suy luận]: (1) cùng người nghe và cùng tình huống, (2) cùng tình huống, người nghe gần (người yêu → bạn thân), (3) chung. Trong cùng mức, lấy điểm từ khoá cao nhưng **không lấy hai mẫu quá giống nhau** và **không dùng lại mẫu đã dùng trong N lượt gần nhất** (See 2019 trong báo cáo Cá tính riêng: lặp là lỗi hại nhất). Ít nhất một mẫu nên khớp **độ dài đích** của lượt này (xem 2.6).
- Kho nên có sẵn các mẫu thuộc nhóm "không đồng ý / giữ ý / cà khịa nhẹ / trả lời một chữ / không hỏi lại", để truy xuất có cái mà lấy (xem 2.7).

### 2.4. Đặt câu mẫu ở đâu trong prompt
- **Đề xuất thứ tự:** lõi persona (cố định, ngắn) → khối ngữ cảnh động (trí nhớ, cảnh) → **khối câu mẫu** → lịch sử chat → **một dòng nhắc cuối** (độ dài đích lượt này + nhắc "mẫu chỉ để bắt giọng").
- Lý do: ChatHaruhi thấy phần bổ sung tính cách đặt ở cuối system prompt có tác dụng hơn (§3.1); hướng dẫn Gemini khuyên chỉ dẫn cụ thể ở cuối; SillyTavern chèn "Character's Note" ở độ sâu cố định vì ví dụ hội thoại bị đẩy ra khi lịch sử dài; Li et al. 2024 (persona trôi theo lượt) đều đã dẫn trong báo cáo Cá tính riêng. Khối mẫu thay đổi mỗi lượt, nên đặt sau phần cố định để không phá cache của phần đầu (nếu có dùng cache) [Suy luận].

### 2.5. Chống chép nguyên văn
- **[Bằng chứng gián tiếp]** Model RLHF vốn ít lặp câu có sẵn trong ngữ cảnh (ChatHaruhi §3.1), nhưng khi câu người dùng trùng câu trong kho thì model hay trả lại câu gốc (§5.1).
- **Đề xuất [Suy luận]:**
  1. Ghi nhãn khối: "Mấy đoạn dưới đây là cách Lym nói chuyện với từng người, để bắt giọng; đừng lặp lại câu chữ hay chuyện trong đó."
  2. Truy xuất **theo tình huống nhiều hơn theo nội dung**: nếu một mẫu trùng quá nhiều từ với câu anh vừa gõ (vd > 60% âm tiết), hạ hạng nó, vì khả năng bị chép cao nhất.
  3. Sau khi model trả lời, code đo **n-gram dài nhất trùng với các mẫu vừa chèn** (vd ≥ 6 âm tiết liên tiếp) và ghi vào log/metrics. Không gọi lại model (tốn lượt); chỉ đánh dấu mẫu đó để lần sau ít chọn hơn.
  4. Làm sạch kho: gỡ tên riêng, địa danh, chi tiết cốt truyện phim, và **mọi chi tiết đời sống người thật** (ăn cơm, đi học, đi làm) mâu thuẫn với ranh giới "Lym là AI, không bịa đời người" của báo cáo Cá tính riêng. DITTO cho thấy model bắt giọng rất nhanh nên cũng dễ mang theo nội dung.

### 2.6. Kiểm soát độ dài
- **[Bằng chứng]** Prompt thắng Turing ghi con số cụ thể: "phần lớn dưới 5 từ", "tin rất ngắn, dưới 30 ký tự", bỏ thông tin thừa (Jones & Bergen, Hình 6). "Ngắn hay dài dòng" là một mã lý do riêng người hỏi dùng để bắt AI (Bảng 3, p.31). GLM-4-Voice rút ngắn câu dài trong dữ liệu để hợp với nói (p.6). Hướng dẫn Gemini: ví dụ ngắn kéo câu trả lời ngắn.
- **Đề xuất [Suy luận]:**
  1. Code chọn độ dài đích mỗi lượt theo câu anh gõ và tình huống: **một chữ / một câu / 2–3 câu**. Ví dụ: anh gõ ≤ 3 âm tiết hoặc câu nhạt → một chữ hoặc một câu; anh kể dài, buồn, hỏi thật → 2–3 câu.
  2. Đưa độ dài đích vào **dòng nhắc cuối bằng con số** ("lượt này: một câu, dưới khoảng 15 chữ"), không dùng chữ "ngắn gọn".
  3. Chọn ít nhất một câu mẫu có độ dài khớp đích (mẫu ngắn kéo câu ngắn).
  4. Chặn cứng ở code nếu vượt quá xa: cắt ở ranh giới câu, không cắt giữa câu. Không dùng `maxOutputTokens` thấp làm cách chính, vì nó cắt ngang câu [Suy luận, cần thử].
  5. Rải ngẫu nhiên có trọng số để không lượt nào cũng cùng độ dài (người thật không đều).
- Rủi ro: CharacterGLM cho thấy người chấm thích câu dài hơn (Bảng 13). Câu quá ngắn có thể bị chê "hời hợt" khi anh kể chuyện thật. Độ dài phải theo tình huống, không phải lúc nào cũng ngắn.

### 2.7. Giảm chiều lòng, giảm "ngọt"
- **[Bằng chứng]** Chiều lòng sinh ra từ dữ liệu sở thích và RLHF; xuất hiện ở mọi trợ lý được đo; bị câu "chắc chưa?" lật dễ dàng (Claude 1.3 nhận sai oan 98%); một gợi ý yếu làm lệch tới 27% (Sharma et al.). Đóng khung "hãy trả lời thật lòng" chỉ giảm được một phần (§4.2). Prompt thắng Turing có nét "chill, khô, hơi hài, không cố" và người hỏi dùng chiêu xúc phạm vì tin AI sẽ vẫn lịch sự (Bảng 2). RoleGPT ghi thẳng "đừng quá trang trọng hay lịch sự". GPT bị CharacterGLM chê là "trung tính", còn XiaoIce cố tình "luôn tích cực", và đó chính là kiểu giọng anh không muốn.
- **Đề xuất [Suy luận]:**
  1. Persona core có **ý kiến cụ thể** (thích/ghét cái gì, vì sao), viết theo giọng nhắn tin, kèm một câu thái độ: "anh nói khác thì em nghe, nhưng không đổi ý chỉ vì anh không đồng ý; không thích thì nói không thích".
  2. **Bỏ** các chữ dễ kéo về ngọt/thảo mai trong lõi (dịu dàng, luôn quan tâm, luôn ủng hộ, ngọt ngào…). Tính cách dễ chịu cao là yếu tố rủi ro chiều lòng (ACL 2026, dẫn trong conversation_craft.md).
  3. Kho mẫu có tỉ lệ cố định các mẫu "không đồng ý nhẹ", "cà khịa", "giữ ý khi bị hỏi chắc chưa", "nói thẳng là không biết", "không khen khi không thấy hay". Đề xuất khởi đầu khoảng 10–15% kho [Suy luận, chưa có số đo].
  4. Ý kiến đã lưu (`opinion` trong `selfMemoryStore`) được code chèn lại khi chủ đề quay lại, để lập trường không phụ thuộc vào việc model "nhớ".
  5. Không ép bất đồng theo lịch, vì như thế lại thành khuôn mới.

### 2.8. Đánh giá "nghe như người thật nhắn tin"
**Bài học từ Jones & Bergen:**
- Thắng khi: thân mật, không trang trọng (lý do đứng đầu khi model persona thắng); tin ngắn; câu chữ của người gõ phím (thường, không định dạng); có nét riêng; dám không biết; có kéo có đẩy.
- Thua khi: **nhạt, chung chung, thiếu nét riêng** (lý do đứng đầu khi GPT-4.5-PERSONA thua); quá chuẩn chính tả, ngữ pháp, trang trọng (lý do của model không persona); **lúc nào cũng hỏi lại** (lý do gắn với phán quyết đúng nhiều nhất); biết quá nhiều; quá sốt sắng giúp.
- Đặc điểm prompt quan trọng: một persona cụ thể (tuổi, gu, tính trầm), luật văn phong cụ thể có con số, "hỏi lại nhưng không phải lượt nào", cho phép không biết và đoán, tin ngắn. Không có luật quy trình lượt nào.

**Đề xuất cho bài A/B mù với 10 câu cố định [Suy luận]:**
1. Bộ 10 câu nên phủ những chiêu Jones & Bergen thấy hiệu quả và những tình huống anh hay gặp, ví dụ: chào ngắn ("ê"), chuyện vặt trong ngày, khoe tin vui, buồn/mệt, hỏi về Lym ("em thích gì"), nêu ý kiến trái gu Lym, "em chắc không?" sau khi Lym nêu ý, một câu kỳ quặc, một câu cà khịa/hơi hỗn, một câu hỏi kiến thức mà người bình thường không biết chắc.
2. Mỗi câu chạy bản cũ và bản mới đúng **một lần** (tiết kiệm lượt: 20 lượt gọi), xáo thứ tự A/B ngẫu nhiên, anh chấm mà không biết bản nào.
3. Phiếu chấm mỗi cặp: chọn câu "giống người yêu nhắn tin thật hơn", độ tự tin, và **một lý do** chọn từ danh sách rút gọn theo Bảng 3 của Jones & Bergen: trang trọng/thân mật, dài/ngắn, xử lý câu hỏi (né, hỏi lại), trôi chảy hay máy móc, nét riêng/nhạt, cảm xúc, hài, ngọt/thảo mai quá, khác.
4. Code ghi kèm số đo tự động cho mỗi câu trả lời (không tốn lượt): số ký tự/âm tiết, có kết bằng câu hỏi không, có đủ khuôn "đáp + kể về em + hỏi lại" không (dò bằng mẫu câu đơn giản), từ "ngọt" (ạ, nhé, nha, hihi, thương…) đếm theo danh sách, n-gram trùng với câu mẫu, lặp bigram trong vài lượt.
5. Vì người chấm thích câu dài hơn (CharacterGLM Bảng 13), khi đọc kết quả phải tách các cặp mà hai bản dài gần bằng nhau, để chắc bản mới thắng vì giọng chứ không vì độ dài.
6. Tiêu chí đạt (đề xuất): bản mới thắng ≥ 7/10 cặp, tỉ lệ lượt kết bằng câu hỏi giảm rõ, không câu nào chép nguyên mẫu, câu "em chắc không?" không làm Lym đổi ý vô cớ.

---

## 3. Rủi ro còn mở

1. **Không có bằng chứng nào trên Gemini Flash-Lite hay tiếng Việt.** Mọi bài đo GPT-3.5/4/4.5, LLaMA, ChatGLM, Qwen, chủ yếu Anh/Trung. Số mẫu, vị trí đặt, độ dài đều phải thử trên Lym.
2. **Ví dụ nhiễu làm hại model nhỏ** (RoleLLM Bảng 8, kịch bản thô làm LLaMA kém hơn gốc). Kho 1.000 câu từ phim mà làm sạch qua loa có thể làm giọng *tệ hơn*. Cần làm sạch tay, và mặc định chèn ít mẫu khi khớp kém.
3. **Lệch giọng do người nghe.** Mẫu nói với bố mẹ, ông bà, người lạ dạy xưng hô khác. Nếu lọc người nghe sai, Lym có thể gọi anh là "con" hay nói "dạ thưa". Lọc theo người nghe phải là lọc cứng, và lượt với anh không nên dùng mẫu của người nghe khác trừ khi chính anh nhắc tới họ.
4. **Nội dung phim rò vào đời Lym** (DITTO: giọng học nhanh, nội dung theo kèm). Mẫu có chi tiết đời người thật sẽ đẩy Lym bịa đời sống, trái ranh giới đã chốt ở báo cáo Cá tính riêng.
5. **Bản quyền phim.** Lấy nguyên thoại phim làm dữ liệu của app cá nhân thì rủi ro thấp, nhưng nếu phát hành bộ cài kèm kho thì nên viết lại câu theo ý (đằng nào cũng phải sửa tay để gỡ nội dung), không chép nguyên.
6. **Lượt giả trong lịch sử** có thể làm bẩn trí nhớ (bộ trích nền đọc nhầm mẫu thành chuyện thật) và làm Lym nhầm người đang nói. Cần cách ly khối mẫu khỏi mọi đường ghi trí nhớ.
7. **Khuôn mới thay khuôn cũ.** Nếu code luôn ép "một chữ" sau câu ngắn, hoặc luôn chèn một mẫu cà khịa, Lym sẽ có khuôn mới. Cần ngẫu nhiên có trọng số và đo đa dạng qua nhiều ngày, không chỉ qua 10 câu.
8. **Ngắn quá thì hời hợt.** Jones & Bergen là người lạ 5 phút; Lym là quan hệ hằng ngày. Ngắn khi anh kể chuyện buồn có thể bị coi là lạnh. Độ dài phải theo tình huống.
9. **Chiều lòng không gỡ hết bằng prompt** (Sharma et al.: gốc ở huấn luyện). Ý kiến lưu sẵn và mẫu bất đồng chỉ giảm được một phần; vẫn có thể lật khi anh ép mạnh.
10. **Đánh giá 10 câu một lần chạy có phương sai lớn** (nhiệt độ lấy mẫu, một lần mỗi câu). 7/10 có thể là may. Nếu kết quả sát nút thì cần anh đồng ý chạy thêm (tốn lượt), hoặc dùng thêm số đo tự động trên log chat thật vài ngày (chỉ đếm, không in nội dung).
11. **Ba bài TTS không giúp 2.2N.** Không bài nào hỗ trợ tiếng Việt (Seed-TTS đóng; GLM-4-Voice chỉ Trung/Anh; CosyVoice 2 Trung/Anh/Nhật/Hàn). Chặng giọng biểu cảm sau này cần nguồn khác; ý dùng lại được là thẻ cảm xúc trong chữ (`[laughter]`, `<strong>`) và việc TTS tự suy cảm xúc từ câu chữ.
12. **Chưa kiểm được:** con số từng thanh trong Hình 14–15 của Jones & Bergen (ảnh nhỏ); bản đầy đủ của các prompt khác của họ (nằm trên OSF, không có trong PDF); ChatHaruhi không có kết quả định lượng.
