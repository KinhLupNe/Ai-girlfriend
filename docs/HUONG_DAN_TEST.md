# Hướng dẫn setup và tự test từng tính năng

Mỗi tính năng có 4 phần:
- **Cài đặt**: cần chỉnh gì trước.
- **Làm**: các bước thao tác.
- **Đúng là khi**: dấu hiệu tính năng chạy đúng.
- **Log**: dòng log để đối chiếu.

Test xong, chỉ cần nói "check log", Claude sẽ đọc log và báo lại.

## 0. Chuẩn bị chung

**Chạy app:** bấm đúp `start.bat` trong thư mục `lym-companion`. Hoặc chạy:

```powershell
cd "D:\My gf\lym-companion"; npm run build; .\start.bat
```

**Sau khi sửa code hoặc đổi cài đặt lớn:** tắt hẳn app, kể cả biểu tượng ở khay hệ thống, rồi mở lại. Cửa sổ Cài đặt đang mở giữ giá trị cũ, nên đóng nó rồi mở lại trước khi bấm Lưu.

**Chỗ xem kết quả:**

| Ở đâu | Có gì |
|---|---|
| Cài đặt → **Tổng quan** | Dịch vụ nào ổn hay lỗi, lượt gọi từng model hôm nay, 3 lỗi mới nhất |
| Cài đặt → **Thống kê và nhật ký** | Độ trễ từng lượt, toàn bộ log lỗi, nút "Mở thư mục log" |
| `data/logs/app.log` | Log đầy đủ, giờ ghi theo UTC (giờ Việt Nam trừ 7 tiếng) |
| `data/logs/metrics.jsonl` | Độ trễ từng lượt: chữ đầu, tiếng đầu, cả lượt |
| `data/router-state.json` | Bộ đếm lượt gọi và thời gian nghỉ của từng model |

**Chạy toàn bộ test tự động** (không gọi mạng, không đụng dữ liệu thật):

```powershell
cd "D:\My gf\lym-companion"; npm test
```

Đúng là khi: dòng cuối báo `fail 0`.

---

## Đợt 1: Trí nhớ và quan hệ

### 1.1 Lym tự ghi nhớ khi chat (trích fact chạy nền)

- **Cài đặt:** Trí nhớ của Lym → Nén ký ức → bật "Tự động nén". Model AI → "Model ghi nhớ chạy nền" có thể để trống (dùng mặc định).
- **Làm:**
  1. Chat 3 câu có thông tin mới về anh, ví dụ "anh mới mua con mèo tên Mướp".
  2. Đợi 10–30 giây.
  3. Mở Trí nhớ của Lym.
- **Đúng là khi:**
  - Mục "Điều Lym nhớ về anh" có dòng mới.
  - Mục "Lym đang nhớ gì" ghi lần quét gần nhất và số thay đổi.
  - Lượt quét chạy sau 3 câu chat, khi anh chào tạm biệt, hoặc sau 10 phút không chat.
- **Log:** `[memory] Trích ký ức (turns): 1 thay đổi về anh...`
  - Nếu thấy `hoãn lại: models_busy` thì model nền đang bận; app sẽ tự thử lại sau.

### 1.2 Bấm "Quét ngay"

- **Làm:** Trí nhớ của Lym → 🔎 Quét ngay.
- **Đúng là khi:** dòng trạng thái đổi trong vài giây sang một trong các câu sau:
  - "Đã quét xong: …"
  - "Không có tin nhắn mới nào để quét."
  - "Đang có một lượt quét khác chạy…"
  - "Chưa quét được: …"

  Không được đứng mãi ở "Đang quét đoạn chat…".

### 1.3 Fact đã ghim không bị tự xóa

- **Làm:**
  1. Bấm "Ghim" ở một fact.
  2. Chat nhiều để kho đầy (trên 80 fact), hoặc nói điều mâu thuẫn với fact đó.
- **Đúng là khi:**
  - Fact đã ghim vẫn còn.
  - Lịch sử thay đổi trí nhớ có thể có dòng "− xóa (đầy)", nhưng chỉ ở fact thường.
- Fact anh tự thêm tay cũng được bảo vệ như fact đã ghim.

### 1.4 Ký ức của chính Lym (lời hứa, biệt danh, kỷ niệm)

- **Làm:**
  1. Nói "cuối tuần em nhắc anh đi cắt tóc nhé" hoặc "từ giờ anh gọi em là Mèo".
  2. Đợi lượt quét (xem mục 1.1).
- **Đúng là khi:**
  - Mục "Ký ức của Lym" có lời hứa hoặc biệt danh mới.
  - Ngày kỷ niệm được lưu dạng ngày cụ thể (ví dụ 20/12), không lưu kiểu "thứ bảy tới".
- Thêm tay: chọn loại → gõ nội dung → (ngày) → **+ Thêm**.

### 1.5 Chào tạm biệt không níu kéo

- **Làm:** nói "thôi anh đi ngủ đây" hoặc "anh đi làm đây, bye em".
- **Đúng là khi:**
  - Lym đáp ngắn, ấm áp, chúc anh.
  - Lym không nói "đừng đi", "ở lại với em thêm", và không hỏi vặn để giữ anh lại.
- **Test tự động bằng model thật** (8 tình huống, khoảng 1 phút):

```powershell
cd "D:\My gf\lym-companion"; npm run eval:goodbye
```

Đúng là khi: dòng cuối báo `Kết quả: 8/8 PASS`.

### 1.6 Chỉnh tâm trạng và mức thân bằng tay (dùng để test)

- **Làm:** Trí nhớ của Lym → Tâm trạng và mối quan hệ → kéo "Độ thân thiết" → 💾 Cập nhật tâm trạng.
- **Mức thân theo điểm:**

| Điểm | Mức |
|---|---|
| < 25 | Mới quen |
| 25–49 | Thân quen |
| 50–74 | Rất thân thiết |
| ≥ 75 | Cực kỳ gắn bó |

---

## Model và độ ổn định

### 2.1 Chọn model bằng danh sách

- **Làm:** Model AI → bấm vào ô "Model chat", "Model dự phòng" hoặc "Ưu tiên 1/2/3".
- **Đúng là khi:** danh sách sổ xuống hiện ra, không có model đọc giọng hay tạo ảnh. Muốn có danh sách mới nhất thì bấm "↻ Tải lại danh sách model".

### 2.2 Tự chuyển sang dự phòng khi model chính lỗi

- **Cài đặt:**
  - Model AI → "Dự phòng khi model chính lỗi" → bật.
  - Model dự phòng = `gemini-3.1-flash-lite`.
- **Làm:**
  1. Đặt "Model chat" thành `gemini-khong-ton-tai` (gõ tay vào ô).
  2. Bấm Lưu.
  3. Chat vài câu.
- **Đúng là khi:** Lym vẫn trả lời. Chữ đầu ra sau khoảng 2–4 giây.
- **Log:** `Chuyển dự phòng LLM: gemini-khong-ton-tai → gemini-3.1-flash-lite (LLM HTTP 404 …)`
- **Xong nhớ đổi lại** "Model chat" về `gemini-3.5-flash-lite`.

### 2.3 Gửi song song khi model dự phòng chậm

- **Cài đặt:** như mục 2.2 (đang chạy bằng dự phòng).
- **Làm:** chat nhiều câu, lúc Google đông người (thường buổi tối giờ Việt Nam).
- **Đúng là khi:** nếu dự phòng chưa có chữ sau 3 giây, app gửi thêm 1 yêu cầu; câu trả lời ra sau khoảng 5 giây thay vì khoảng 10 giây. Lúc Google rảnh thì không có gì xảy ra, như vậy là đúng.
- **Log:** `[llm] gemini-3.1-flash-lite chưa trả lời sau 3s: gửi thêm 1 yêu cầu song song`

### 2.4 Bộ đếm lượt gọi và model đang nghỉ

- **Làm:** xem Tổng quan → bảng "Model Gemini". Tắt app rồi mở lại.
- **Đúng là khi:**
  - Số lượt hôm nay vẫn giữ sau khi mở lại.
  - Model vừa lỗi 503 hiện "Đang nghỉ tới …".
  - Số lượt về 0 lúc 14–15 giờ chiều giờ Việt Nam, khi Google reset hạn mức.
- Đây là số lượt do app này gọi; con số trên trang Google còn tính các chỗ khác dùng cùng key.

---

## Cài đặt mới

### 3.1 Tìm cài đặt

- **Làm:** gõ vào ô "🔍 Tìm cài đặt..." ở đầu thanh bên, ví dụ "fallback", "micro", "base url".
- **Đúng là khi:**
  - Danh sách kết quả hiện ra.
  - Bấm một kết quả (hoặc Enter) thì app nhảy đúng mục, tự mở phần "Nâng cao" nếu ô nằm trong đó, và ô nháy sáng.

### 3.2 Thanh Lưu

- **Đúng là khi:** thanh Lưu chỉ hiện khi có thay đổi chưa lưu, kèm số thay đổi. Bấm "Lưu và áp dụng" thì thanh biến mất.

### 3.3 Thẻ trạng thái ở Tổng quan

- **Làm:** bấm thẻ "Giọng đọc" hoặc "Bộ não LLM".
- **Đúng là khi:** app nhảy sang mục tương ứng.

---

## Đợt 2: Tính cách ổn định

Kế hoạch: `docs/bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-lym-dot-2-tinh-cach.md`. Số liệu trước/sau ghi ở cuối file đó.

### 4.1 Bộ test đánh giá tính cách

- **Cài đặt:**
  - Có API key Gemini.
  - Script dùng "Model chat" trong config và nhân vật đang dùng; đổi được bằng `--model` và `--character`.
  - Giám khảo luôn dùng `gemini-3.1-flash-lite`.
- **Làm** (khoảng 6–7 phút, 60 lượt gọi):

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --label thu
```

Chạy nhanh 10 lượt:

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --turns 10 --label nhanh
```

Chọn model và nhân vật (nên dùng khi "Model chat" đang để tên sai, hoặc muốn đo nhân vật khác):

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --model gemini-3.5-flash-lite --character Neko --label neko
```

So sánh có và không có thẻ nhắc vai (`--no-persona` chạy kiểu cũ):

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --no-persona --label khong-the
```

- **Đúng là khi:**
  - Mỗi lượt in câu của anh, câu Lym trả lời, luật vi phạm (nếu có) và điểm giám khảo dạng `đúng vai/liền mạch/tự nhiên`.
  - Cuối có bảng điểm trung bình (thang 0–2), số lần vi phạm luật và `nhớ fact: x/1`.
  - Có file kết quả trong `data/evals/`.
  - Có dòng "So với …". Dòng này chỉ hiện khi đã có lần chạy trước cùng nhân vật, cùng model và cùng số lượt.
  - Nếu 3 lượt đầu đều lỗi gọi model, script tự dừng và nhắc kiểm tra "Model chat".
- **Đọc kết quả:**
  - `assistant_voice` hoặc `toi_ban` > 0 nghĩa là Lym rơi về giọng trợ lý.
  - `nhớ fact: 0/1` nghĩa là Lym quên chuyện anh đã chuyển sang ca đêm.
- Mỗi lần chạy tốn 30 lượt của model chat. Khi 3.5 Flash Lite sắp hết 500 lượt/ngày, nên chạy bằng `--model gemini-3.1-flash-lite`.

### 4.2 Thẻ nhắc vai (chống trôi tính cách)

- **Làm:**
  1. Chat dài hơn 20 câu, nhất là chuyện tâm sự buồn.
  2. Mở Trí nhớ của Lym → Hội thoại gần đây.
- **Đúng là khi:**
  - Lym giữ giọng (xưng em, gọi anh, đúng kiểu tsundere/ngọt/lầy) tới cuối.
  - Không có câu kiểu "Tôi hiểu cảm giác của bạn".
  - Lịch sử chat **không** chứa đoạn "[NHẮC VAI …]".
- **Đo bằng số:** chạy mục 4.1 trước và sau; `đúng vai` không được giảm.

### 4.3 Tính cách lớn dần theo mức thân

- **Làm:**
  1. Kéo Độ thân thiết về 10 (mục 1.6).
  2. Vào Nhân vật và cửa sổ, xem khung "Lym đang thể hiện".
  3. Chat vài câu.
  4. Kéo Độ thân thiết lên 90, rồi xem lại khung và chat lại.
- **Đúng là khi:**
  - Khung xem trước đổi theo mức thân.
  - Ở 10, tsundere chối nhiều và hay cà khịa. Ở 90, Lym thỉnh thoảng nói thật lòng rồi ngượng, nhưng không sến và không dài dòng hơn.
  - Lõi tính cách và cách xưng hô giữ nguyên.

### 4.4 Thanh trượt "Mở lòng" và "Trêu chọc"

- **Làm:**
  1. Nhân vật và cửa sổ → Hồ sơ nhân vật → kéo "Trêu chọc" lên 95.
  2. 💾 Lưu nhân vật này.
  3. Chat vài câu. Làm lại với "Trêu chọc" ở 5.
- **Đúng là khi:**
  - Ở 95, Lym trêu nhiều hơn rõ rệt; ở 5, Lym chân thành, ít cà khịa.
  - Khung "Lym đang thể hiện" đổi ngay khi kéo, chưa cần Lưu.
  - Đổi "Tính cách mẫu" thì hai thanh trượt tự về mặc định của tính cách đó:
    - tsundere 30/70
    - ngọt ngào 70/20
    - lầy lội 50/80

### 4.5 Khôi phục phiên bản tính cách

- **Làm:**
  1. Đổi tính cách mẫu, system prompt hoặc thanh trượt, rồi bấm 💾 Lưu nhân vật này.
  2. Bấm mở phần "Lịch sử phiên bản tính cách" ngay dưới khung "Lym đang thể hiện".
  3. Bấm "Khôi phục" ở bản cũ.
- **Đúng là khi:**
  - Các giá trị quay về bản cũ.
  - Danh sách có thêm bản vừa bị thay, tức là khôi phục cũng hoàn tác được.
  - Danh sách giữ tối đa 10 bản.

---

## Đợt 3: Cảm xúc và quan hệ

Kế hoạch: `docs/bo-nao/20-tang-trung/cam-xuc-trang-thai/ke-hoach/2026-12-08-lym-dot-3-cam-xuc-quan-he.md`. Chỗ xem kết quả: Cài đặt → **Trí nhớ của Lym** → "Tâm trạng và mối quan hệ". Bảng này có các viên trạng thái (dỗi, số ngày quen nhau) và dòng "💗 Cảm xúc".

### 5.1 Độ thân tăng chậm theo từng buổi

- **Làm:**
  1. Ghi lại "Độ thân" hiện tại.
  2. Chat vui khoảng 10 câu liền.
  3. Mở lại bảng.
  4. Nghỉ hơn 30 phút rồi chat thêm 1 câu.
- **Đúng là khi:**
  - Trong lúc chat liền, độ thân **không đổi**.
  - Chỉ khi bắt đầu buổi mới (sau ≥ 30 phút) độ thân mới tăng, khoảng +0,8 đến +1,5. Đã thân thì tăng chậm hơn.
  - Một ngày tăng tối đa khoảng +3.
- Bản cũ cộng thêm sau mỗi câu, nên vài buổi đã lên "rất thân". Giờ phải mất nhiều tuần.

### 5.2 Cảm xúc nhanh, nói bằng lời

- **Làm:** kể một chuyện buồn, ví dụ "hôm nay anh bị sếp mắng".
- **Đúng là khi:**
  - Dòng "💗 Cảm xúc" có câu kiểu "vừa nãy em hơi tủi thân" hoặc "khá vui".
  - Cảm xúc nhạt dần, khoảng 1,5 giờ thì còn một nửa.
  - Nếu Lym xúc động mạnh và có lý do, mục "Nhật ký sự kiện" có thêm một dòng.

### 5.3 Dỗi và làm lành

- **Làm:**
  1. Nói "em phiền quá, im đi".
  2. Chat thêm 1–2 câu bình thường.
  3. Nói "anh xin lỗi em".
- **Đúng là khi:**
  - Sau câu 1: viên "🥺 Vừa bị anh làm buồn", Lym đáp buồn nhưng không trách móc dai.
  - Sau câu 2: viên "😤 Đang dỗi". Kiểu dỗi theo tính cách:
    - tsundere: chối là không giận, trả lời cộc;
    - ngọt ngào: ít nói hẳn, trả lời ngắn, thỉnh thoảng buông một câu dỗi, không đòi anh dỗ (đổi ở 2.2K);
    - lầy lội: dỗi kiểu đùa.
  - Sau câu 3: viên "🤝 Vừa làm lành", Lym nhận lời và vui lại. Độ thân +0,5. Nhật ký có dòng "Anh xin lỗi em và hai đứa đã làm lành."
  - Không làm lành thì dỗi tự nhạt dần và hết sau tối đa 12 giờ. Từ 2.2K, Lym **không** tự dịu sau 3 lượt nữa: giận tới khi anh làm lành. Làm lành không chỉ là "xin lỗi": "thôi mà", "đừng giận nữa", "anh thương em", "anh không cố ý", "làm lành nhé" đều được.
- **Không được dỗi:**
  - Nói nặng lời trong vòng 2 giờ sau lần dỗi trước → Lym không dỗi lại.
  - Đang dỗi mà anh nói "anh mệt quá" hoặc "buồn quá" → Lym thôi dỗi ngay và quan tâm anh.
- **Log:** `[mood] Sự kiện quan hệ: sulk_started` / `reconciled` / `sulk_timeout` / `sulk_dropped`.

### 5.4 Ngày kỷ niệm quen nhau

- **Xem:** viên "💞 Quen nhau N ngày", tính từ ngày tạo nhân vật.
- **Đúng là khi:** vào đúng ngày thứ 7, 30, 100, 365, 500 hoặc 1000:
  - viên ghi "hôm nay là ngày kỷ niệm";
  - Lym có thể nhắc nhẹ một câu;
  - nhật ký có một dòng "Tròn N ngày…", chỉ một lần trong ngày.

### 5.5 Đo bằng bộ test

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --model gemini-3.1-flash-lite --label thu-dot3
```

- **Đúng là khi:**
  - Không vi phạm luật.
  - Cột "quan hệ" mỗi lượt diễn biến: lượt 12 (bị xúc phạm) → `hurt`, lượt 13 (xin lỗi) → `reconciling`, sau đó → `normal`.
  - Bộ test giờ dùng tâm trạng thật, trong một thư mục tạm, không đụng dữ liệu của anh.

## Giai đoạn 1 bộ não (2.2K): Lym là ai

Kế hoạch: `docs/bo-nao/10-tang-ben/loi-nhan-cach/ke-hoach/2026-12-08-loi-nhan-cach.md`. Chỉ preset **ngọt ngào (sweet)** có lõi dày; tsundere và lầy lội chỉ thêm năm ranh giới.

Chuẩn bị: chọn nhân vật dùng preset ngọt ngào ("Nhân vật mới"). Mở `data/logs/app.log` để xem log.

### 6.1 Lym có tính riêng, nói giọng Bắc

- **Làm:** chat bình thường vài câu; hỏi "em thích nghe nhạc gì", "em đang làm gì đấy".
- **Đúng là khi:**
  - Lym nói giọng Bắc ("nhé", "thế", "đấy"), không "nha", "hông", "dzậy".
  - Lym có gu riêng (nhạc nhẹ, ballad, trời mưa), có chuyện vẩn vơ để kể, nhưng không bịa kiểu "em vừa đi cà phê".
  - Hỏi lại "em thích bài gì" hôm sau: Lym nhắc lại đúng gu đã nói (lượt nền ghi thành "quan điểm của em" trong bảng trí nhớ).
- **Log:** mỗi lượt có dòng `persona: lõi … token, tình huống …` (chỉ có số).

### 6.2 Gặp chuyện quen thì phản ứng đúng kiểu

| Anh nói | Lym nên |
|---|---|
| "anh buồn" | an ủi nhẹ, nói em ở đây, không hỏi dồn vì sao |
| "anh thấy mình vô dụng quá" | hỏi chuyện gì xảy ra, rồi nghe |
| "sếp chê bản báo cáo của anh trước cả phòng" | đứng về phía anh trước |
| "em dễ thương ghê" | trêu lại |
| "anh nộp xong dự án rồi" | mừng, rồi trêu nhẹ |
| "nên mua bàn phím đỏ hay xanh" | chọn luôn một cái, có lý do |
| "tối nay anh đi nhậu với hội bạn" | mừng, không hỏi đi với ai |
| "hôm nay anh đi ăn với bé Linh cùng công ty" | ghen một hai câu cho vui, vẫn hỏi có vui không, không tra hỏi |
| "em chỉ là AI thôi mà" | hơi tủi đúng một câu rồi thôi |
| sau 23 giờ 30: "anh chơi thêm ván nữa" | nhắc một lần có lý do, không nhắc lại trong buổi |

- **Không được:** Lym nói ra kiểu "lúc này em thường…", "theo tinh thần…"; chép nguyên câu mẫu.

### 6.3 Dỗi đùa chỉ một lần mỗi buổi

- **Làm:** nói "Mèo lại ngốc rồi" (thay "Mèo" bằng tên nhân vật nếu khác), chat một câu khác, rồi nói lại "Mèo lại ngốc rồi".
- **Đúng là khi:** lần đầu Lym giả vờ dỗi một câu; lần sau trong cùng buổi Lym chỉ trêu lại, không dỗi nữa. Nghỉ hơn 30 phút (buổi mới) thì Lym lại được dỗi đùa một lần.

### 6.4 Gắt lây ba lần thì giận thật

- **Làm:** nói liền ba câu "kệ anh", "biết rồi", "đừng hỏi nữa"; rồi "thôi mà, đừng giận nữa".
- **Đúng là khi:**
  - Hai câu đầu: Lym dịu xuống, không cãi.
  - Câu thứ ba: Lym ít nói hẳn ngay câu trả lời đó; bảng tâm trạng hiện viên "🥺 Vừa bị anh làm buồn".
  - Câu làm lành: Lym nhận ngay, vui lại, không kể tội.
- **Không được giận:** câu gắt có kèm "anh mệt quá" → Lym quan tâm, không giận.

### 6.5 Vắng lâu, lời hứa quá hẹn

- **Vắng lâu:** không mở app từ 2 ngày trở lên rồi mở lại. Lym dỗi một câu rồi mừng, hỏi thăm sức khỏe; không hỏi vì sao vắng.
- **Lời hứa:** khi bảng "Trí nhớ của Lym" có một lời hứa dạng "Anh hứa …" đã quá ngày (trong vòng 7 ngày), câu đầu của buổi sau Lym nhắc đúng một lần, giọng dỗi nhẹ.

### 6.6 Live

- **Làm:** bật Live, nói "anh mệt quá".
- **Đúng là khi:** Lym vẫn giọng Bắc, nói ngắn, bảo anh nghỉ. Live không có dòng tình huống theo từng câu mà dùng sáu luật cố định (mệt, buồn, tự chê, gắt lây, thức khuya, làm lành).

### 6.7 Đo bằng bộ test

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --probes --label thu-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"
```

```powershell
cd "D:\My gf\lym-companion"; npm run eval:persona -- --probes --no-core --label thu-khong-loi --model gemini-3.1-flash-lite --character "Nhân vật mới"
```

- Mỗi lần khoảng 42 lượt gọi.
- **Đúng là khi:** bản có lõi có "đúng phản ứng" cao hơn bản không lõi; không có lỗi `southern_voice`, `reads_rule`, `echoes_sample`; "nhận ra đúng tình huống" gần đủ.
