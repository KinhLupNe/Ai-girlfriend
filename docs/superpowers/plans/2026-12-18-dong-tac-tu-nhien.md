# 2.3k: Lym tự dùng động tác (file hoạt họa .vrma)

> Trạng thái: ✅ **code xong 18/12**, chờ anh thử ([báo cáo](../../bao-cao/2026-12-18-2.3k-dong-tac.md)). Anh duyệt nguyên kế hoạch ngày 18/12. Anh yêu cầu ngày 18/12/2026, sau khi tải 4 bộ động tác. Bản này gộp thiết kế và kế hoạch vào một file.
> Nền: nhánh `feat/nhan-vat-tu-nhien` (2.3j, chưa merge). 2.3k làm tiếp trên nhánh mới `feat/dong-tac` tách từ nhánh đó.

## Vì sao

2.3j đã cho nhân vật đứng chờ tự nhiên. Nhưng 16 động tác anh tải về hiện chỉ chạy khi anh tự nạp qua menu. Anh muốn Lym tự dùng chúng khi nói chuyện, sao cho tự nhiên.

## Số đo các động tác

Em đo từng file: độ dài, hông di chuyển bao xa (quy về model có hông cao 90 cm), và khung cuối có khớp khung đầu không. Script đo nằm ngoài repo. Cửa sổ Lym mặc định chỉ khung **từ eo trở lên**, nên động tác chủ yếu bằng chân sẽ khó thấy, còn động tác làm hông chạy xa thì dễ trôi ra khỏi khung.

| File | Dài | Hông di chuyển | Khớp đầu/cuối | Nguồn, giấy phép |
|---|---|---|---|---|
| `idle_loop` | 10,4 s | gần như không | ✅ | ChatVRM, MIT (đã có trong repo) |
| `005_smartphone` | 10,4 s | ~1 cm | ✅ | rerofumi, **CC0** |
| `006_drinkwater` | 23,7 s | ngang 22 cm | ✅ | CC0 |
| `007_gekirei` (cổ vũ) | 21,5 s | cúi 16 cm | ✅ | CC0 |
| `008_gatan` (giật mình) | 11,4 s | lên xuống 31 cm | ✅ | CC0 |
| `002_dogeza` (quỳ lạy) | 7,3 s | xuống 17 cm | ✅ | CC0 |
| `003_humidai` (bước bậc) | 2,3 s, lặp được | lên xuống 20 cm | ✅ | CC0 |
| `001_motion_pose`, `004_hello_1` | 20 s, 15,8 s | quay lưng | ❌ (`004` kết thúc quay lưng) | CC0, **không dùng** |
| VRoid `03` chữ V | 11,7 s | ~2 cm | ✅ | VRoid: dùng được, phải ghi nguồn, **không phân phối lại file** |
| VRoid `06` tạo dáng | 7,5 s | ~2 cm | ✅ | VRoid |
| VRoid `04` bắn súng | 9,6 s | ~1 cm | ✅ | VRoid |
| VRoid `02` chào hỏi | 7,3 s | 63 cm | ❌ | VRoid, phải thử trên app trước |
| VRoid `01` khoe toàn thân, `05` xoay | 11,8 s, 9,3 s | quay một vòng | ~ | VRoid |
| VRoid `07` nhún chân | 11,5 s | xuống 23 cm | ✅ | VRoid |
| Aitsutsumi Dance Hall | 32,7 s | trước sau 57 cm | ❌ | Maron: dùng trong app được, **cấm phân phối lại** |

## Mục tiêu

- **Đứng chờ** thỉnh thoảng đổi dáng: nghịch điện thoại, uống nước.
- **Phản ứng ngắn** theo câu chuyện, thưa thớt: được khen thì giơ chữ V, trêu thì bắn tim, anh buồn thì cổ vũ, bất ngờ thì giật mình.
- **Biểu diễn** khi anh bảo rõ: nhảy, xoay một vòng, khoe đồ, tập thể dục.
- Không tốn thêm lượt gọi model chat.

## Không làm

- Không tự sinh động tác mới.
- Không phát nhạc cho bài nhảy, vì bài hát có bản quyền.
- Không đưa file VRoid và bài nhảy vào repo hay bộ cài.
- Không thêm thư viện.

## Thiết kế

### Ô động tác

Mỗi việc Lym có thể làm là một **ô**. Mỗi ô gắn một file và có các thông số: thuộc nhóm nào, có được tự phát không, chuyển vào/ra bao lâu, lặp mấy lần.

| Ô | Nhóm | File mặc định | Khi nào chạy |
|---|---|---|---|
| `dung_cho` | A | `idle_loop` | Luôn chạy, như 2.3j |
| `dung_cho_phu` | A | `005_smartphone`, `006_drinkwater` | Anh im lâu: 2–4 phút không ai nói, không đang chạy động tác khác |
| `vui` | B | VRoid `03` (anh chọn) | Lym vui hoặc phấn khích, **và** tình huống `khen_em` |
| `khoe` | B | VRoid `06` (anh chọn) | Tình huống `khoe` |
| `treu` | B | VRoid `04` (anh chọn) | Lym đang trêu, tình huống `treu_em` |
| `co_vu` | B | `007_gekirei` | Tình huống `buon`, `met`, `bi_che`, `tu_che` (không dùng khi `buon_im`, vì anh muốn yên) |
| `giat_minh` | B | `008_gatan` | Lym ngạc nhiên mạnh |
| `chao` | B | VRoid `02` (anh chọn) | Lời chào lúc anh mở app |
| `nhay` | C | Bài nhảy (anh chọn) | Anh bảo "nhảy đi", "múa cho anh xem" |
| `xoay`, `khoe_do` | C | VRoid `05`, `01` (anh chọn) | "xoay một vòng", "cho anh xem đồ" |
| `tap` | C | `003_humidai` lặp 4 lần, hoặc VRoid `07` | "tập thể dục với anh" |
| `xin_loi` | C | `002_dogeza` | Anh bảo đùa "quỳ xuống xin lỗi đi" |

- **File CC0** được chép vào `public/animations/cc0/` kèm README nguồn, nên đi theo app.
- **File VRoid và bài nhảy** anh chọn trong Cài đặt → Nhân vật → thẻ mới **"Động tác"**. Mỗi ô có nút chọn file và nút xem thử. Đường dẫn lưu trong `motionSlots`. Khoá này thêm vào danh sách khoá chỉ đúng trên máy của 2.3i, nên không đi theo file chia sẻ cấu hình.
- Ô chưa có file thì Lym chỉ dùng cử chỉ đầu như hiện nay.

### Luật cho tự nhiên

- **Thưa:** động tác nhóm B tối đa một lần mỗi khoảng 2,5 phút, và mỗi ô không lặp lại trong 10 phút.
- Nhóm B chỉ chạy khi **cả cảm xúc lẫn tình huống** cùng chỉ về một hướng. Chỉ có một trong hai thì không chạy. Như vậy Lym không giơ chữ V ở mọi câu vui.
- **Không chen ngang:** đang biểu diễn (nhóm C) thì bỏ qua phản ứng nhóm B. Anh bảo động tác C khác thì chuyển mượt sang.
- **Chuyển mượt:** vào 0,5 giây. Ra 0,5 giây, riêng file có khung cuối lệch thì ra 1 giây.
- **Lúc đang chạy động tác:** tắt lớp đầu quay theo chuột (tránh vặn cổ lúc xoay người). Nét mặt, miệng và chớp mắt vẫn chạy.
- **Lúc nhảy:** tạm thu nhỏ nhân vật khoảng 0,75 lần để không trôi khỏi khung. Nhảy xong thì trả lại cỡ cũ.
- Có khách nghe (2.2L) thì không biểu diễn, chỉ phản ứng nhẹ.

### Lấy tín hiệu, không tốn thêm lượt chat

| Chế độ | Nguồn tín hiệu |
|---|---|
| Thường | Thẻ cảm xúc có sẵn, cộng `situationIds` mà bộ não đã tính (2.2K), đưa thêm vào kết quả lượt gửi xuống giao diện. Chào lúc mở app dùng `isGreeting` |
| Lời anh bảo (nhóm C) | Thêm một câu hỏi đóng `bieu_dien` vào **cùng lượt gọi Decision 1** đang có (2.2M/2.3g). Lượt này tính vào hạn mức riêng 10.000/ngày, không đụng 500 lượt chat. Decision tắt hoặc lỗi thì dùng luật dự phòng bằng từ khoá ("nhảy", "múa", "xoay một vòng", "tập thể dục"…) |
| Live | Thêm tham số `dong_tac` (danh sách ô) vào công cụ `vrm_action`. Live không giới hạn lượt theo ngày |

## Kế hoạch

Nhánh `feat/dong-tac` (tách từ `feat/nhan-vat-tu-nhien`). Mỗi task có test viết trước và commit riêng.

1. **`src/motionLibrary.js`** (hàm thuần): bảng ô, `chooseReaction({ emotion, situationIds, isGreeting, guest, now, history })` trả về ô cần chạy hoặc không, `chooseIdleVariant`, `matchPerformRequest(text)` (luật dự phòng). Test các luật: thưa, cần cả hai tín hiệu, không chen biểu diễn, có khách.
2. **`vrmStage.playMotion(buffer, opts)`**: gom chung với nạp `.vrma` bằng tay. Có cache clip theo model, lặp N lần, chuyển ra theo thông số của ô, cờ tắt đầu quay theo chuột, thu nhỏ lúc nhảy.
3. **File và Cài đặt**: chép 6 file CC0 kèm README, IPC đọc file theo ô (chỉ đọc trong `public/animations/cc0` hoặc đúng đường dẫn đã lưu trong `motionSlots`), thẻ "Động tác" trong Cài đặt, thêm `motionSlots` vào danh sách khoá chỉ đúng trên máy.
4. **Tín hiệu chế độ Thường**: đưa `situationIds` và `isGreeting` xuống giao diện, `turnManager` gọi `chooseReaction`, đứng chờ phụ chạy theo hẹn giờ lúc im lâu.
5. **Decision và Live**: câu hỏi `bieu_dien` trong Decision kèm luật dự phòng; tham số `dong_tac` trong `vrm_action`.
6. Rà soát bằng một agent, báo cáo, hướng dẫn test.

**Kiểm:**
- Chạy `npm test` và build.
- Xem trên bản giả lập (đã nạp được VRM ở 2.3j).
- Anh thử trên app thật.
- Tốn Gemini: **0 lượt chat**. Thử thật câu "nhảy cho anh xem" thì tốn 2–3 lượt Decision.

## Anh cần chốt

1. Gán file VRoid và bài nhảy cho các ô như bảng trên được không? Ví dụ khen thì chữ V, trêu thì bắn tim, chào lúc mở app thì `02` (nếu thử thấy đẹp).
2. Dùng thêm câu hỏi Decision để nhận lời anh bảo biểu diễn (không tốn lượt chat), hay chỉ dùng luật từ khoá?
3. Có làm luôn phần Live (`vrm_action` có thêm động tác) trong đợt này không?
