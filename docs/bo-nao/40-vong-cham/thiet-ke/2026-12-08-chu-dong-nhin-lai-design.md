# Giai đoạn 2 bộ não: Lym chủ động và biết nhìn lại (thiết kế)

Ngày: 2026-12-08 · Mã chặng: **2.2I** · Khối: **K9 Vòng chậm**, đụng **K6** (anh đang rảnh hay bận) · Trạng thái: **chờ anh duyệt**, chưa có code.

Dựa trên:
- [Kế hoạch tổng](../../KE-HOACH-TONG.md), mục giai đoạn 2.
- [Báo cáo nghiên cứu chính](../../01-nghien-cuu/thiet-ke-bo-nao/Thi%E1%BA%BFt%20k%E1%BA%BF%20b%E1%BB%99%20n%C3%A3o%20b%E1%BA%A1n%20g%C3%A1i%20%E1%BA%A3o.md), khuyến nghị 10 và 13, mục "Chủ động tốt nhất là nhắc lại chuyện cũ".
- Ghi chú `companion_products.md` (Amica, Nomi, Open-LLM-VTuber), `memory_architectures.md` (Generative Agents, Letta), `believability_wellbeing.md` (tin chủ động, Lita).
- [Kiến trúc tổng quát](../../00-kien-truc/2026-12-08-kien-truc-bo-nao-tong-quat.md), khối K9 và luật "tầng nhanh không sửa tầng bền".
- Khảo sát code ngày 08/12/2026 (mục "Code sẵn có").

## Vì sao làm

- **Lym chỉ nói khi anh nói trước.** Ngoại lệ là lời chào lúc mở app và chế độ nhìn màn hình.
  - Nghiên cứu: kiểu chủ động người dùng thích nhất là **nhắc lại chuyện cũ** (Nomi hỏi về người đồng nghiệp anh từng kể).
  - Kiểu bị ghét nhất là tin "nhớ anh" tự gửi tới dồn dập dù người dùng đã đặt ranh giới (review Replika, arXiv 2504.04299).
- **Lym nhớ sự kiện nhưng không rút ra điều gì về hai đứa.** Generative Agents: bỏ bước tự ngẫm thì điểm tụt từ 29,89 xuống 26,88. Nhận định kiểu "anh hay gọi em là heo con khi em giận" chỉ hiện ra khi nhìn nhiều sự kiện cùng lúc.
- **Trí nhớ đang bỏ sót chuyện.** Model trí nhớ trả về rỗng hay sai mẫu thì vẫn bị tính là đã đọc xong (log 08/12: hai lượt Gemma ra 0 mẩu, không báo lỗi). Nhắc chuyện cũ và tự ngẫm đều đứng trên trí nhớ, nên phải sửa trước. Nghiên cứu Lita cảnh báo đúng lỗi này: người dùng vẫn thấy "hình như cô ấy nhớ" dù pipeline không chạy.

## Mục tiêu

### A. Sửa lỗi trí nhớ bỏ sót (làm trước)

1. Chỉ coi một lượt trích là xong khi model trả lời đúng mẫu: hoặc có thao tác hợp lệ, hoặc nói rõ "không có gì mới" (`"nothing_new": true`).
   - Trả về rỗng mà không nói rõ, sai tên trường, hay mọi thao tác đều bị loại: tính là hỏng, thử lại như lỗi JSON hiện có (3 lần rồi mới bỏ qua lô đó, có ghi log).
2. Khi phải cắt bớt tin nhắn cho vừa ngân sách, chỉ đánh dấu đã đọc tới tin cuối cùng **thực sự được gửi** cho model, không nhảy qua phần bị cắt.

### B. Lym chủ động bắt chuyện

1. **Vòng chờ kiểu Amica:**
   - chờ một khoảng ngẫu nhiên theo tần suất anh chọn;
   - 25% số lần bỏ qua, không nói;
   - không nói trong giờ yên lặng, nếu anh có đặt.
2. **Chỉ nói khi tất cả đều đúng** (code kiểm, vì đây là sự thật về máy và thời gian, không phải đọc câu chữ):
   - từ lúc mở app anh đã nói ít nhất một câu;
   - anh im với Lym đủ lâu;
   - anh đang ở máy mà không bận:
     - máy rảnh từ 45 giây tới 15 phút (thời gian chưa chạm phím, chuột, lấy từ Electron `powerMonitor`);
     - cửa sổ phía trước không phải app toàn màn hình (game, phim, thuyết trình);
   - Lym không đang nghe, nghĩ hay nói; Live tắt; chế độ nhìn màn hình tắt (nó đã có cách tự nói riêng);
   - tin chủ động trước đã được anh đáp (tối đa 1 tin chưa được đáp);
   - chưa vượt trần trong ngày.
3. **Tần suất:**

   | Tần suất | Khoảng chờ | Tối đa mỗi ngày |
   |---|---|---|
   | Ít | 90–180 phút | 2 |
   | Vừa | 45–90 phút | 4 |
   | Nhiều | 20–45 phút | 6 |

4. **Nói gì: code gom chuyện, AI chọn và viết** (bài học 08/12: AI quyết phần cần hiểu ý). Code gom tối đa 3 chuyện ứng viên, theo thứ tự:
   1. lời hứa hay ngày kỷ niệm tới hạn hôm nay (ký ức của Lym);
   2. một sự kiện trong nhật ký cách đây 12–72 giờ, độ quan trọng ≥ 3;
   3. một điều mới về anh trong 3 ngày.

   Model chat đọc các chuyện đó cùng lịch sử gần đây, chọn chuyện tự nhiên nhất để nói 1–2 câu. Không có chuyện nào hợp thì hỏi han nhẹ việc anh đang làm. Model thấy không nên nói lúc này thì trả `[SILENT]` và Lym im.
   - Mỗi chuyện dùng một lần.
   - Lời dặn cố định: không nói "nhớ anh", không trách anh im, không hỏi dồn, anh không đáp cũng không sao.
5. **Hiện ra như tin chào lúc mở app:** bong bóng, khung chat, giọng nói (nếu anh bật giọng), VRM đổi biểu cảm. Lịch sử ghi một dòng "(Em chủ động bắt chuyện)".
6. **Cài đặt:** công tắc, tần suất, giờ yên lặng (mặc định tắt; anh tự đặt nếu muốn).

### C. Lym tự ngẫm, anh duyệt

1. **Khi chạy:** tổng độ quan trọng của các sự kiện mới (từ lần ngẫm trước) ≥ 15, và đã qua ≥ 24 giờ. Chạy nền sau lượt nén ký ức, dùng chuỗi model trí nhớ (không ăn hạn mức chat).
2. **Cách chạy** (rút gọn từ Generative Agents): đưa tối đa 30 sự kiện gần nhất kèm id, nhận định đã có, và "Lym hiện tại". Model rút ra **tối đa 3 nhận định mới** về hai đứa.
   - Mỗi nhận định phải trích id các sự kiện làm căn cứ. Nhận định không có căn cứ hợp lệ thì code bỏ.
   - Nhận định trùng ý cái đã có thì model không viết lại.
3. **Chờ anh duyệt:** nhận định mới nằm ở trạng thái "chờ duyệt", chưa vào prompt.
   - Cài đặt → Trí nhớ của Lym có thẻ "Lym ngẫm về hai đứa". Mỗi nhận định có nút Đồng ý, Sửa, Bỏ; bấm vào xem được các sự kiện căn cứ.
   - Khi có nhận định mới, thanh HUD hiện một dòng nhỏ "Lym vừa ngẫm ra vài điều, anh xem trong Cài đặt nhé". Không chen vào lời chat.
4. **Vào prompt:** chỉ nhận định đã duyệt, tối đa 5 cái mới nhất, trong khối "[EM NGẪM VỀ HAI ĐỨA]". Giữ tối đa 12 cái đã duyệt; nhiều hơn thì anh xóa bớt. Chờ duyệt tối đa 6 cái; đầy thì không ngẫm thêm.
5. **Chỉ dùng trí nhớ được chia sẻ.** Đoạn chat tắt chia sẻ trí nhớ dài hạn thì không góp vào.

## Không làm (để sau)

- Tin nhắn khi app đóng (thông báo khay, điện thoại).
- Lym tự nói trong Live.
- "Suy nghĩ ngầm" hiện lên màn hình kiểu Open-LLM-VTuber.
- Bước "chọn ký ức trước khi trả lời" kiểu Nomi: tốn thêm một lượt gọi mỗi câu. Để giai đoạn 4 (nhớ theo nghĩa).
- **"Lym hiện tại" vẫn bị lượt nén ghi đè thẳng, không qua duyệt.** Phần sửa lõi có duyệt thuộc giai đoạn 4 (V9). Giai đoạn này không chạm vào.
- Quy tắc "Lym được phép không đồng ý, không ghen khi anh đi chơi với bạn bè": lõi sweet đã có ở giai đoạn 1 (điều coi trọng "thật lòng", luật `di_choi_ban`). Các tính cách khác làm ở giai đoạn 6.

## Phản mục tiêu

- Tin chủ động thành ping dồn dập; nói "nhớ anh", trách anh im lặng, gây áy náy.
- Nói khi anh đang chơi game toàn màn hình, đang họp, hay đang gõ.
- Nói tiếp khi tin trước chưa được đáp.
- Nhận định bịa ra, không có sự kiện làm căn cứ; hoặc nhận định vào prompt khi anh chưa duyệt.
- Sửa lỗi trí nhớ làm trí nhớ kẹt mãi một lô (phải có đường thoát sau 3 lần).

## Ràng buộc

- Không thêm thư viện. `powerMonitor` có sẵn trong Electron; kiểm cửa sổ toàn màn hình bằng PowerShell và user32, **chỉ lúc sắp nói** (không quét liên tục), lỗi thì coi như không bận.
- Logic thuần trong `electron/services/*.cjs` để `node --test` kiểm được; test không gọi mạng, không ghi `data/`.
- Tiết kiệm hạn mức:
  - tin chủ động dùng model chat, nhiều nhất 2/4/6 lượt mỗi ngày theo tần suất;
  - tự ngẫm dùng chuỗi model trí nhớ, nhiều nhất một lần mỗi ngày.
- Log chỉ ghi loại và số lượng, không ghi nội dung chat.

## Code sẵn có dùng lại

| Việc | Dùng lại | File |
|---|---|---|
| Hiện tin chủ động (bong bóng, khung chat, giọng, VRM) | `turnManager.presentProactiveTurn` (chế độ nhìn màn hình đang dùng) | `src/voice/turnManager.js:407` |
| Biết Lym đang bận | `turnManager.isBusy()`, `isAiSpeaking()` | `src/voice/turnManager.js:144` |
| Mẫu vòng hẹn giờ ở giao diện | `screenWatcher.js` | `src/vision/screenWatcher.js` |
| Lượt chat đặc biệt (dòng ghi lịch sử) | đường đi của lượt chào `isGreeting` | `llmService.cjs:742` |
| Ứng viên chuyện | ký ức của Lym (lời hứa, kỷ niệm), nhật ký sự kiện (`importance`, `ts`), fact | `selfMemoryStore.cjs`, `characterStore.cjs` |
| Gọi model nền | `callMemoryLlm` (chuỗi 3.1 → Gemma) | `memoryLlm.cjs` |
| Chạy nền sau lượt nén | `maybeRunBackgroundConsolidation` | `main.cjs` |
| Thẻ trong Cài đặt có nút | `renderSelfMemory` (hàng `.memory-row`, nút `.memory-btn`) | `src/settings/settings.js:1826` |
| Sửa lỗi trí nhớ | `parseExtractionJson`, chỗ dời con trỏ | `factExtractor.cjs:48, 312`; `memoryLlm.cjs:97` |

## Quyết định của người làm (anh đổi được khi duyệt)

- **Anh chốt 08/12/2026:**
  - chủ động mặc định **bật, tần suất Nhiều** (20–45 phút, tối đa 6 tin mỗi ngày);
  - tin hiện **chữ và giọng**;
  - **không có giờ yên lặng mặc định**, anh tự đặt trong Cài đặt nếu muốn. Đêm khuya đã có gói an toàn nhắc ngủ.
- Khoảng "ở máy mà không bận" là 45 giây – 15 phút. Đây là suy luận, chưa có số liệu.
- Ngưỡng tự ngẫm (15 điểm, 24 giờ, tối đa 3 nhận định mỗi lần) là suy luận. Generative Agents dùng 150 trên thang 1–10 cho rất nhiều quan sát; nhật ký của Lym ít hơn nhiều.
- Vòng chủ động không chạy khi chế độ nhìn màn hình đang bật, để hai kiểu tự nói không chồng lên nhau.
