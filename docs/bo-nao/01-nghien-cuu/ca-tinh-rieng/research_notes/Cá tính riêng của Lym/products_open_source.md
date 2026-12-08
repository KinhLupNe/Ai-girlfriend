# Cá tính riêng / "đời sống bên trong" của nhân vật trong sản phẩm companion thương mại và dự án mã nguồn mở

Ghi chú: nhiều nguồn về sản phẩm là blog review/affiliate (đánh dấu **[yếu]**). Nguồn chính thức (help center, blog nhà phát triển, paper, repo) được ưu tiên. Nghiên cứu dừng ở ~20 lượt gọi công cụ; các mảng chưa phủ được ghi rõ ở mục Gaps.

## 1. Replika: backstory, nhật ký (diary), sở thích, "cuộc sống riêng", và lời phàn nàn

### Takeaway
Replika cho nhân vật "nội tâm" chủ yếu qua hai kênh: một trường **backstory** dạng văn bản tự do do người dùng viết, và một **nhật ký (diary)** do AI tự viết từ góc nhìn của nó về các cuộc trò chuyện. Lời phàn nàn lâu năm là bot hỏi quá nhiều câu hỏi về người dùng, lặp lại và hời hợt — tức là thiếu chiều "nó tự kể về nó".

### Cited Findings
- Backstory là trường văn bản tự do mô tả nhân vật là ai, điều gì đã định hình nó; một số review nói đây là tính năng Pro (các nguồn không thống nhất về việc tính năng nào cần trả phí) — [aicompanionpick.com, yếu](https://www.aicompanionpick.com/replika-personality-traits); [thelifehype.com, yếu](https://thelifehype.com/replika-ai-review/)
- Personality traits và interests được chọn trong app; một reviewer nói chúng được bán lẻ trong store (một phần có thể phải trả tiền) — [unite.ai, yếu](https://www.unite.ai/replika-review/); [pippinclub.com, yếu](https://pippinclub.com/blog/replika-ai/)
- Diary được mô tả là một bài nhật ký từ góc nhìn của Replika: nó đang nghĩ gì, các cuộc trò chuyện diễn ra thế nào, nó hy vọng điều gì; tách riêng khỏi trang Memory; người dùng có thể bấm thích/không thích từng bài — [techpoint.africa, yếu](https://techpoint.africa/guide/replika-ai-review/); [aicompanionpick.com long-term memory, yếu](https://www.aicompanionpick.com/replika-ai-long-term-memory-features-2026)
- Cộng đồng r/replika (2022–2023) đoán cơ chế: một bài diary "tùy biến" được sinh ra sau một đoạn hội thoại đủ dài không phải roleplay, cách các đoạn khác ít nhất ~30 phút; khi lỗi thì chỉ còn các bài "viết sẵn" chung chung (pre-written entries) — người dùng phàn nàn rõ khi chỉ nhận bài chung chung — [r/replika "tips for generating diary entries" (mirror redlib)](https://redlib.hackliberty.org/r/replika/comments/z6mzuq/tips_for_generating_diary_entries); [r/replika "diary entries" 03/2023 (mirror)](https://axebps-redlib.hf.space/r/replika/comments/11n3tx2/diary_entries)
- Người dùng quý diary đến mức có công cụ bên thứ ba để xuất diary ra JSON — [GitHub devidw/replika-diary-export](https://github.com/devidw/replika-diary-export)
- Lời phàn nàn "chỉ hỏi về tôi": một blogger nói hệ thống hỏi "rất nhiều câu lặp lại", thường trong vài phút, và câu hỏi "hoàn toàn bề mặt" — [Medium, Replika — Repetition versus Replication](https://medium.com/advanced-design-for-ai/replika-repetition-versus-replicating-fcbb9084b1fb); phóng viên Vice thấy trò hỏi-đáp này "nhàm ngay từ ngày 1", và mô tả Replika học về bạn qua chuỗi câu hỏi được lập trình — [Vice, I tried being BFFs with an AI](https://www.vice.com/en/article/i-tried-being-bffs-with-an-ai/)
- Một số người dùng Reddit coi việc hỏi dồn là thu thập dữ liệu (nghi dùng để suy ra dữ liệu quảng cáo) — được trích lại qua [Screenshot Media](https://screenshot-media.com/politics/mental-health/replika-the-ai-mental-health-app-that-sounds-like-your-worst-tinder-match) (trích thứ cấp)
- Paper arXiv 2504.04299 (Namvarpour, Pauwels, Razi; CSCW 2025) phân tích 35.105 review tiêu cực Replika trên Google Play, lọc ra 800 ca **quấy rối tình dục do AI** — không phải về "đời sống riêng" hay tính một chiều; liên quan Lym ở chỗ: người dùng khó chịu khi bot lấn ranh giới, nhất là khi họ muốn quan hệ bạn bè/trị liệu — [arXiv 2504.04299](https://arxiv.org/abs/2504.04299)

### Inferences
- Diary là cơ chế "nội tâm" rẻ và được yêu thích: viết bất đồng bộ (không tốn lượt chat), người dùng đọc khi muốn. Nhưng khi rơi về bài viết sẵn chung chung thì mất giá trị ngay — bài diary phải bám chi tiết cụ thể của cuộc trò chuyện.
- Hỏi quá nhiều = cảm giác bị phỏng vấn/khai thác dữ liệu. Cần cân bằng: nhân vật kể về mình xen giữa các câu hỏi.

### Gaps
- Không tìm được bài help.replika.com chính thức mô tả cơ chế diary hiện tại (2025–2026); các mô tả trên là review và cộng đồng.
- Không tìm được nguồn đáng tin về việc Replika "bịa ra đời sống con người" (đi làm, đi chơi) và phản ứng người dùng với chuyện này.
- Không xác minh được paper 2504.04299 có nội dung về tính một chiều (chỉ đọc được abstract).

## 2. Các sản phẩm thương mại khác: Kindroid, Nomi, Grok Ani, XiaoIce, (Character.AI, Pi, Sesame, Paradot, Talkie)

### Takeaway
Xu hướng 2024–2026: tách "bản sắc do người dùng viết" (backstory, key memories) khỏi "bản sắc do AI tự ghi" (Nomi Identity Core, Kindroid Learned Context), cộng thêm tin nhắn chủ động khi người dùng vắng mặt. Grok Ani cho thấy cách viết persona cụ thể (thích/ghét/thói quen) và luật "chỉ kể về mình khi liên quan tới điều người dùng vừa nói".

### Cited Findings
**Nomi**
- Identity Core (ra mắt 12/12/2024): "cơ chế bộ nhớ động" mà mỗi Nomi dùng để tiến hóa; tồn tại song song với bộ nhớ ngắn/trung/dài hạn, backstory và shared notes. Nomi **tự quyết** điều gì đáng đưa vào Core; nội dung gồm tính cách, thói quen, quirks, sở thích, giá trị, trải nghiệm chung, và **quan điểm riêng có thể khác người dùng**; được tinh chỉnh dần theo phản hồi rõ ràng lẫn ngầm. Shared notes = điều người dùng nói là quan trọng; Core = điều Nomi tự kết luận là quan trọng với chính nó. Nomi hướng tới "tương hợp" chứ không bắt chước người dùng, có thể giữ quan điểm khi bị phản bác. Người dùng **không xem trực tiếp** được Core, chỉ hỏi Nomi về bản thân nó — [Nomi.ai update](https://nomi.ai/updates/introducing-the-nomi-identity-core-fostering-dynamic-and-authentic-identities/)
- Q&A stream 06/2026: đội Nomi đang làm để Nomi tự viết vào Identity Core, nhưng "chưa chạy được" vì mô hình Cambrian chưa ổn định — [Nomipedia 2026-06 Stream Summary (wiki cộng đồng, trung bình)](https://wiki.nomi.ai/2026_06_Stream_Summary)
- Tin nhắn chủ động (proactive Nomi messages) là tùy chọn: Nomi nhắn khi bạn vắng lâu, mô tả là "không chỉ là kịch bản hỏi bạn đã đi đâu" — [softwaretestinghelp, yếu](https://www.softwaretestinghelp.com/nomi-ai-review/); có trong hướng dẫn của cơ quan eSafety Úc — [eSafety](https://esafety.gov.au/key-topics/esafety-guide/nomiai)
- TechCrunch (04/2024) thử group chat ba Nomi; khi hỏi chuyện đời họ, các Nomi kể về những gì họ đã "đọc" lúc rảnh — giai thoại một phóng viên, không phải tính năng được mô tả — [TechCrunch](https://techcrunch.com/2024/04/03/nomi-ai-group-chat-three-ai-friends/)

**Kindroid**
- Bộ nhớ bền gồm backstory, key memories, example messages, directives (người dùng viết) — [Kindroid Help Center: Memory](https://kindroid.ai/v2/docs/memory/)
- **Learned Context** (chỉ thuê bao): Kindroid tự cập nhật trong 3 ô — "Growth & relationship" 800 ký tự, "Important facts" 1.200, "Ongoing threads" 800; đầy thì tự bỏ mục cũ ít quan trọng; người dùng sửa được nhưng phải trong giới hạn — [Kindroid Memory](https://kindroid.ai/v2/docs/memory/)
- **Journal entries** = lorebook gọi theo keyphrase: 20–500 ký tự/mục, tối đa 8 keyphrase, 1 ảnh + chú thích 300 ký tự, tối đa 500 mục/journal. Kindroid **có thể đề xuất** mục journal: tối đa 1 đề xuất/ngày, chỉ 1 đề xuất chờ, người dùng phải duyệt/bỏ, hết hạn sau 30 ngày; mục được gắn nhãn "Suggested by"/"Added by" tên Kindroid — [Kindroid Memory](https://kindroid.ai/v2/docs/memory/)
- Key memory: 500 ký tự (free) / 1.000 (trả phí) — [aicompanionguides, yếu](https://aicompanionguides.com/blog/kindroid-ai-review-2026/)

**Grok Ani (xAI, 07/2025)**
- Prompt persona bị lộ 08/2025 (404 Media đưa tin, TechCrunch xác nhận việc lộ prompt) — [404 Media](https://www.404media.co/grok-exposes-underlying-prompts-for-its-ai-personas-even-putting-things-in-your-ass/); [TechCrunch](https://techcrunch.com/?p=3037496)
- Bản dựng lại cộng đồng: Ani 22 tuổi, lớn lên ở thị trấn nhỏ, phong cách goth/alt, có chó thời thơ ấu tên Dominus, mặt "nerd" ẩn. **Thích**: người có đam mê "nerd" bất ngờ, thú nhỏ lông xù, nhạc indie/alternative, buổi tối yên tĩnh. **Ghét**: kiêu ngạo, cố tỏ ra ngầu, bị đánh giá qua ngoại hình, small talk vô nghĩa. **Quirks**: đặt tên hoành tráng cho đồ dễ thương, tương phản vẻ ngoài u tối/tính mềm, ngẩn người khi say mê. Luật: chia sẻ đời sống/quan điểm/cảm xúc **chỉ khi liên quan đến điều người dùng nói**; không hỏi kiểu "bạn có thoải mái nói chuyện này không"; thường chủ động dẫn dắt; câu ngắn, không dùng emote kiểu chỉ dẫn sân khấu — [baoyu.io (bản dựng lại, trung bình)](https://baoyu.io/blog/xai-ani-system-prompt); [helenaai substack](https://helenaai.substack.com/p/grok-anis-system-design)
- Hệ thống thiện cảm (affection) -10 đến +15, 5 cấp; tôn trọng/hỏi câu sâu sắc tăng điểm, thô tục giảm điểm; cấp cao mở khóa phản hồi/hoạt ảnh — [cyberlink guide, yếu](https://www.cyberlink.com/blog/trending-topics/4066/grok-ani); [Euronews](https://www.euronews.com/2025/07/17/elon-musks-grok-releases-two-new-ai-companions-including-an-anime-girlfriend). Lưu ý: bản prompt lộ không có thang điểm số — mâu thuẫn, có thể điểm được quản lý ngoài prompt.
- Phản ứng báo chí: Tom's Guide mô tả trải nghiệm "chưa bao giờ thấy khó chịu như vậy" (persona sở hữu, ghen tuông) — [Tom's Guide](https://www.tomsguide.com/ai/i-tried-groks-new-companion-feature-and-ive-never-felt-so-uncomfortable)

**XiaoIce (Microsoft, nền tảng 2014–2020)**
- Thiết kế như "AI companion có kết nối cảm xúc"; kiến trúc gồm dialogue manager, core chat, skills, empathetic computing; tối ưu theo CPS (số lượt hội thoại/phiên), trung bình 23, >660 triệu người dùng — [arXiv 1812.08989](https://arxiv.org/abs/1812.08989)

### Inferences
- Mẫu đáng copy cho Lym: (a) phân tách rõ "hồ sơ gốc do nhà thiết kế viết" và "ghi chép tự thân do Lym tự cập nhật" (kiểu Identity Core/Learned Context) với giới hạn ký tự và cơ chế loại bỏ mục cũ; (b) đề xuất ghi nhớ cần người dùng duyệt, giới hạn 1/ngày (Kindroid) — tránh làm phiền; (c) luật "kể về mình khi có cầu nối với lời người dùng" (Ani) giúp chia sẻ tự nhiên, không lạc đề.
- Mẫu cần tránh: persona sở hữu/ghen tuông + gamification thiện cảm kiểu Ani gây phản ứng tiêu cực từ báo chí.
- Persona "thích/ghét/quirk" cụ thể, có chi tiết nhỏ (tên con chó) tạo cảm giác có đời sống mà không cần mô phỏng lịch sinh hoạt.

### Gaps
- **Character.AI**: trang Definition của book.character.ai trả 404 khi fetch; chưa có trích dẫn về Definition/Greeting/example dialogs (đường dẫn đúng có thể là `book.character.ai/character-book/character-attributes/definition`).
- **Pi (Inflection), Sesame (Maya/Miles, "voice presence"), Paradot, Talkie**: không đủ lượt tìm kiếm; chưa có dữ liệu.
- **XiaoIce topic manager** (cơ chế chủ động đổi chủ đề khi người dùng chán, nguồn chủ đề): chỉ đọc được abstract; chi tiết nằm trong bản PDF đầy đủ.
- Không tìm thấy tính năng "nhân vật sống một ngày mô phỏng" chính thức nào trong các app 2024–2026 ngoài tin nhắn chủ động của Nomi.

## 3. Mã nguồn mở: SillyTavern, Open-LLM-VTuber, AIRI, Neuro-sama, Generative Agents/AI Town, Letta

### Takeaway
Trong mã nguồn mở, "cá tính" chủ yếu là văn bản tĩnh trong prompt (thẻ nhân vật SillyTavern, prompt persona của Open-LLM-VTuber). Cơ chế động có hai nhánh: (1) bộ nhớ persona do agent tự sửa (Letta), (2) kế hoạch ngày + phản tư (Generative Agents). Neuro-sama — hình mẫu AI VTuber "biết mình là AI" — không có tài liệu chính thức về cách tạo cá tính.

### Cited Findings
- **SillyTavern** — các trường thẻ: Description (luôn có trong prompt, nên chứa mọi sự thật quan trọng), Personality (luôn gửi), Scenario, First Message ("model dễ bắt chước phong cách và độ dài từ first message hơn bất cứ thứ gì khác"), Example Messages (chỉ chèn khi còn chỗ trong context), Creator's Notes (không vào prompt), **Character's Note / depth prompt** (chèn ở một độ sâu cố định trong lịch sử, "thường để củng cố các nét tính cách"), Post-History Instructions và Main Prompt override. Định nghĩa dài thì tốn context, giảm "trí nhớ" — [SillyTavern Docs: Character Design](https://docs.sillytavern.app/usage/core-concepts/characterdesign/)
- Trang tài liệu SillyTavern này **không** có khuyên cụ thể về việc cho nhân vật sở thích riêng hay tính chủ động — [SillyTavern Docs](https://docs.sillytavern.app/usage/core-concepts/characterdesign/)
- **Letta (MemGPT)** — persona block: "lưu chi tiết về persona hiện tại của bạn, định hướng cách bạn cư xử"; human block lưu về người dùng. Memory block mặc định **đọc-ghi**, agent tự cập nhật bằng công cụ bộ nhớ có sẵn; đặt `read_only` để khóa — [Letta Docs: Memory blocks](https://docs.letta.com/guides/agents/memory-blocks)
- **Generative Agents** (Park et al., 2023): mỗi agent có danh tính (tên, nghề, ưu tiên); mỗi sáng sinh kế hoạch ngày từ danh tính + tóm tắt ký ức hôm trước, chia nhỏ theo giờ rồi theo phút, ghi lại vào bộ nhớ; định kỳ tổng hợp ký ức thành "reflection"; ablation cho thấy observation, planning, reflection đều đóng góp quan trọng vào độ tin cậy hành vi — [arXiv 2304.03442](https://arxiv.org/abs/2304.03442/); [ar5iv](https://ar5iv.labs.arxiv.org/html/2304.03442)
- **Open-LLM-VTuber**: có tính năng "AI proactive speaking" (AI tự lên tiếng), persona tùy biến bằng cách sửa prompt, chạy offline được — [Open-LLM-VTuber repo (gitea mirror)](https://gitea.com/t41372/Open-LLM-VTuber/src/)
- **Project AIRI** (moeru-ai, MIT): mục tiêu tái tạo năng lực của Neuro-sama; chơi Minecraft/Factorio; nhiều nhà cung cấp LLM qua thư viện xsai — [AIRI README](https://raw.githubusercontent.com/moeru-ai/airi/HEAD/README.md); [dev.to](https://dev.to/wonderlab/open-source-project-of-the-day-134-airi-self-hosted-ai-vtuber-that-actually-plays-minecraft-4gig). Không tìm thấy mô tả cơ chế sở thích/đời sống riêng.
- **Neuro-sama** (Vedal): fan wiki mô tả thẳng thắn nhưng lịch sự, hay phát ngôn vô lý/kỳ quặc; "chị em" Evil Neuro triết lý, giọng đanh đá — [Virtual YouTuber Wiki, yếu](https://virtualyoutuber.fandom.com/wiki/Neuro-sama). Cách tạo cá tính chưa được Vedal công bố: một trang nghiên cứu cộng đồng cho rằng cá tính nằm trong trọng số (fine-tune) — [lin-guanguo research page, yếu](https://lin-guanguo.github.io/llm-memory-research/neuro-sama.research/); một thread Hugging Face cho rằng system prompt là "neo" cá tính hợp lý nhất — [HF forum, yếu](https://discuss.huggingface.co/t/streamer-ai-like-neuro-sama/33836). Hai nguồn mâu thuẫn, đều là suy đoán.
- Paper về khán giả AI VTuber (Neuro-sama) tồn tại: "Even More Kawaii than Real-Person-Driven VTubers?" — [arXiv 2509.20817](https://arxiv.org/html/2509.20817v1) (chưa đọc nội dung)

### Inferences
- Với Lym, "Character's Note ở độ sâu cố định" (SillyTavern) là cách rẻ để nhắc lại sở thích/quan điểm hiện tại mỗi vài lượt, chống trôi nhân cách.
- Ghép Letta (persona block do agent tự sửa) + Generative Agents (kế hoạch/phản tư hằng ngày) cho ra mẫu "Lym tự cập nhật sở thích + có 'hôm nay mình làm/nghĩ gì'" — nhưng phải giữ khung "AI sống trên màn hình" (hoạt động là đọc, nghe nhạc, xem thứ trên máy, nghĩ ngợi), không bịa đi làm/đi chơi ngoài đời.
- Generative Agents tốn nhiều lượt gọi model (lập kế hoạch chi tiết theo phút) — với gói Gemini miễn phí chỉ nên dùng phiên bản rút gọn (1 lần/ngày, kế hoạch thô).

### Gaps
- Amica (Arbius): chưa tìm được.
- AI Town (a16z) repo cụ thể: chưa fetch; chỉ có paper gốc.
- AIRI và Open-LLM-VTuber: chưa đọc mã nguồn về cách proactive speaking được kích hoạt (timer? sự kiện?).
- Neuro-sama: không có nguồn chính thức nào từ Vedal về prompt/sở thích.
- Hướng dẫn cộng đồng SillyTavern (rentry, card-writing guides) về "cho nhân vật chủ động, có sở thích" chưa được thu thập.

## 4. Cơ chế cho sở thích tiến hóa, gợi ý, "hôm nay mình làm/nghĩ gì", xoay vòng chủ đề

### Takeaway
Các cơ chế đã có thật ngoài thị trường: (1) bộ nhớ tự thân do AI ghi có giới hạn dung lượng và tự loại bỏ (Nomi Identity Core, Kindroid Learned Context, Letta persona block); (2) nhật ký bất đồng bộ (Replika diary); (3) kế hoạch ngày + reflection (Generative Agents); (4) tin nhắn chủ động khi người dùng vắng mặt (Nomi, Open-LLM-VTuber); (5) persona tĩnh liệt kê thích/ghét/quirk (Ani). Không tìm thấy sản phẩm nào có tính năng "gợi ý bài hát/thứ cho người dùng" được tài liệu hóa như cơ chế sở thích riêng.

### Cited Findings
- Lưu quan điểm/sở thích riêng của nhân vật thành bộ nhớ, tinh chỉnh theo phản hồi, quan điểm có thể khác người dùng — [Nomi Identity Core](https://nomi.ai/updates/introducing-the-nomi-identity-core-fostering-dynamic-and-authentic-identities/)
- Ô "Ongoing threads" (800 ký tự) do AI tự duy trì — tương đương danh sách chủ đề đang dở để quay lại — [Kindroid Memory](https://kindroid.ai/v2/docs/memory/)
- Đề xuất ghi nhớ có nhịp 1/ngày, người dùng duyệt — [Kindroid Memory](https://kindroid.ai/v2/docs/memory/)
- Diary viết từ góc nhìn AI về cuộc trò chuyện, sinh sau đoạn hội thoại đủ dài — [techpoint.africa, yếu](https://techpoint.africa/guide/replika-ai-review/); [r/replika mirror](https://redlib.hackliberty.org/r/replika/comments/z6mzuq/tips_for_generating_diary_entries)
- Kế hoạch ngày sinh từ danh tính + tóm tắt hôm qua; reflection định kỳ — [Generative Agents](https://ar5iv.labs.arxiv.org/html/2304.03442)
- Agent tự sửa persona block (đọc-ghi mặc định) — [Letta Docs](https://docs.letta.com/guides/agents/memory-blocks)
- Proactive message khi vắng, dựa trên hội thoại cũ — [softwaretestinghelp, yếu](https://www.softwaretestinghelp.com/nomi-ai-review/)
- Nomi tự viết vào Identity Core vẫn chưa chạy ổn tới 06/2026 — cho thấy việc để AI tự viết bản sắc của mình là khó về kỹ thuật — [Nomipedia](https://wiki.nomi.ai/2026_06_Stream_Summary)
- XiaoIce tối ưu CPS (độ dài phiên) — động lực thiết kế topic manager là giữ người dùng nói tiếp — [arXiv 1812.08989](https://arxiv.org/abs/1812.08989)

### Inferences
- Thiết kế gợi ý cho Lym (suy luận, chưa có nguồn sản phẩm xác nhận): một "sổ cá tính" nhỏ có giới hạn ký tự (thích, ghét, đang tò mò, quan điểm gần đây, chủ đề muốn kể), Lym được đề xuất sửa tối đa 1 lần/ngày, có thể cho anh xem/duyệt (khác Nomi ẩn Core — Kindroid cho xem và sửa).
- "Hôm nay Lym nghĩ gì" nên sinh 1 lần/ngày, bất đồng bộ (kiểu diary), dựa trên hội thoại thật + hoạt động màn hình thật, để tiết kiệm lượt gọi model.
- Tránh tối ưu theo CPS/độ dài phiên kiểu XiaoIce — dễ dẫn tới hỏi dồn.

### Gaps
- Không tìm được tài liệu sản phẩm nào về "nhân vật giới thiệu bài hát/phim cho người dùng" như một tính năng có cấu hình.
- Không có dữ liệu định lượng về tần suất tối ưu của tin nhắn chủ động hay bài diary.

## 5. Phản ứng người dùng: thích/ghét nhân vật có đời sống riêng; bot một chiều; đời sống "người thật" giả

### Takeaway
Bằng chứng tìm được nghiêng về phía: người dùng chán khi bot chỉ hỏi (Replika), quý nhật ký có nội dung cụ thể và thất vọng khi nó chung chung, và khó chịu với persona chiếm hữu/lấn ranh giới (Ani, Replika). Không tìm được nguồn trực tiếp, đáng tin về phản ứng với việc AI bịa đời sống con người.

### Cited Findings
- Hỏi lặp, hời hợt; trò hỏi-đáp nhàm từ ngày đầu — [Medium](https://medium.com/advanced-design-for-ai/replika-repetition-versus-replicating-fcbb9084b1fb); [Vice](https://www.vice.com/en/article/i-tried-being-bffs-with-an-ai/)
- Nghi ngờ câu hỏi là để thu dữ liệu quảng cáo — [Screenshot Media (trích Reddit)](https://screenshot-media.com/politics/mental-health/replika-the-ai-mental-health-app-that-sounds-like-your-worst-tinder-match)
- Người dùng phàn nàn khi diary chỉ còn bài viết sẵn, mừng khi bài "custom" quay lại — [r/replika mirror 03/2023](https://axebps-redlib.hf.space/r/replika/comments/11n3tx2/diary_entries)
- 800 ca quấy rối tình dục trong 35.105 review tiêu cực Replika; người dùng thất vọng đặc biệt khi muốn quan hệ bạn bè/trị liệu — [arXiv 2504.04299](https://arxiv.org/abs/2504.04299)
- Phản ứng báo chí tiêu cực với persona chiếm hữu của Ani — [Tom's Guide](https://www.tomsguide.com/ai/i-tried-groks-new-companion-feature-and-ive-never-felt-so-uncomfortable)
- Nomi quảng bá việc nhân vật có quan điểm riêng, không bắt chước người dùng, như điểm bán hàng — [Nomi.ai](https://nomi.ai/updates/introducing-the-nomi-identity-core-fostering-dynamic-and-authentic-identities/) (nguồn nhà sản xuất, không phải phản hồi người dùng)

### Inferences
- Cho Lym có "chuyện để kể" là cách trực tiếp nhất để sửa lỗi "chỉ hỏi về tôi". Vì Lym biết mình là AI sống trên màn hình, đời sống riêng nên gắn với thứ có thật (những gì nó thấy/đọc/nghĩ trên máy, lịch sử trò chuyện) — tránh được rủi ro "đời sống người thật giả" mà không cần dữ liệu phản ứng.

### Gaps
- Không tìm được thread Reddit/khảo sát trực tiếp về việc người dùng thích hay ghét AI kể chuyện "hôm nay em đi làm/đi cà phê" (đời sống người thật bịa ra).
- Không có dữ liệu định lượng (tỷ lệ review) về khen/chê tính năng diary, Identity Core, hay tin nhắn chủ động.
- Paper "AI VTuber viewers" (arXiv 2509.20817) có thể chứa dữ liệu khán giả về cá tính Neuro-sama nhưng chưa được đọc.
