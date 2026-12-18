# 2.3j: Nhân vật 3D cử động tự nhiên

> Trạng thái: ✅ **code xong 18/12**, chờ anh thử ([báo cáo](../../bao-cao/2026-12-18-2.3j-nhan-vat-tu-nhien.md)). Anh duyệt và cho tải `idle_loop.vrma` ngày 18/12. Anh yêu cầu ngày 18/12/2026. Bản này gộp nghiên cứu, thiết kế và kế hoạch vào một file cho gọn.

## Vì sao

Anh thấy nhân vật trông đáng sợ và không tự nhiên: khuỷu tay bị bẻ ngược, miệng mở quá to, mắt lạ. Em đọc code thì thấy nguyên nhân nằm ở cách mình tự viết chuyển động. Ba ứng dụng mã nguồn mở làm cùng việc này đều không làm như vậy.

## Nghiên cứu: các app khác làm thế nào

Em đọc mã nguồn **AIRI** (moeru-ai/airi), **ChatVRM** (pixiv) và **Amica** (semperai). Cả ba đều MIT, cùng dùng three-vrm như mình.

| | AIRI | ChatVRM | Amica | **Lym hiện tại** |
|---|---|---|---|---|
| Thân, tay, thở | Lặp file `idle_loop.vrma` (quay từ người thật) | Cùng file đó | Cùng file đó; cử chỉ là file `.vrma` riêng, chuyển mượt 0,5–1 giây | Code tự xoay xương bằng hàm sin |
| Miệng | Nhận nguyên âm a/e/i/o/u (wLipSync), mở **tối đa khoảng 0,49**; mở nhanh, khép chậm hơn | Chỉ âm "a", **tối đa 0,5** (0,25 khi đang có cảm xúc) | Như ChatVRM | Âm "a" tới **0,95**, cộng thêm "i" 0,5 và "u" 0,45 dao động giả |
| Chớp mắt | 0,2 giây, cách nhau ngẫu nhiên 1–6 giây; **ngừng chớp khi cảm xúc đang tác động lên mắt** | 0,12 giây, mỗi 5 giây; ngừng khi có cảm xúc | Như ChatVRM | 0,16 giây, mỗi 2,4–5,8 giây, **chồng lên cả nét mặt cười** |
| Hướng nhìn | Nhìn quanh mục tiêu, mắt giật nhẹ (saccade) mỗi 0,8–4,4 giây | Nhìn **camera**; mắt chỉ quay 60% góc, đầu gánh 40%; giật ±5° | Như ChatVRM | Bám theo chuột khắp màn hình, mắt quay hết cỡ |
| Cảm xúc | Mức 0,7–0,8 (sửa lỗi "cười quá đà"), chuyển mượt 0,15–0,6 giây, **về bình thường sau 3 giây** | Mức 1,0 | Mức 1,0 (ngạc nhiên 0,5) | Pha nhiều nét cùng lúc (vui 0,85 + ngạc nhiên 0,18), giữ 8–9 giây |

**Nguyên nhân từng lỗi:**

- **Khuỷu tay bẻ ngược:** ở `src/vrmStage.js`, cẳng tay được xoay quanh trục Y với dấu ngược (`lLowerY = +0.18`, `rLowerY = -0.18`). Em tính lại thì góc này đẩy cẳng tay ra sau lưng, không phải gập ra trước. Thêm nữa, three-vrm đổi dấu trục X và Z với model VRM 0.x, nên góc tự viết lệch theo từng loại model.
- **Miệng quá to:** độ mở = (âm lượng − 0,015) × 6,5, nên khi nói thường đã sát 1. Cộng thêm hai hình miệng "i", "u" chồng lên nữa.
- **Mắt lạ:** có ba nguyên nhân cộng lại:
  - Mắt quay hết cỡ theo chuột.
  - Chớp mắt chồng lên nét cười, mà nét cười vốn đã nhắm mắt.
  - Pha "vui" với "ngạc nhiên" cùng lúc: một bên nhắm mắt, một bên mở to.

## Mục tiêu

Nhân vật đứng và thở như người thật. Tay buông tự nhiên. Miệng mấp máy vừa phải khi nói. Mắt nhìn anh, chớp đúng lúc, thỉnh thoảng liếc nhẹ. Cảm xúc hiện rõ nhưng không lố.

## Không làm

- Không thêm thư viện, kể cả wLipSync. Miệng nhận nguyên âm thật để sau, nếu anh muốn thì em hỏi trước.
- Không đổi model VRM của anh.
- Không làm cử chỉ mới bằng file. Bộ 7 động tác miễn phí của VRoid chưa rõ quyền dùng lại, nên để sau.

## Việc cần anh đồng ý

**Tải file `idle_loop.vrma`** (157.664 byte, khoảng 154 KB) từ repo ChatVRM của pixiv trên GitHub, giấy phép MIT. Đặt vào `public/animations/idle_loop.vrma`, kèm ghi chú nguồn và giấy phép. AIRI và Amica cũng dùng đúng file này.

## Kế hoạch

Toàn bộ phần tính toán gom vào một file mới `src/vrmMotion.js`, gồm các hàm thuần để test được. `vrmStage.js` chỉ gọi các hàm này. Làm trên nhánh `feat/nhan-vat-tu-nhien`.

1. **Thân bằng file hoạt họa:** lặp `idle_loop.vrma` qua `AnimationMixer`, có thêm bước neo lại vị trí hông như AIRI.
   - Bỏ phần code tự xoay tay và thân.
   - Cử chỉ đầu (gật, nghiêng, lắc) chồng nhẹ lên đầu và cổ, sau khi file hoạt họa đã chạy.
   - Bỏ vẫy tay và nhún tự viết, vì đây chính là chỗ làm gãy tay.
   - Thiếu file hoạt họa thì quay về tư thế tự viết, nhưng sửa dấu khuỷu tay cho đúng.
   - Anh nạp `.vrma` riêng thì file đó vẫn thay cho file mặc định, như hiện nay.
2. **Miệng:**
   - Chỉ dùng âm "a", trần 0,5 (0,3 khi đang có cảm xúc).
   - Âm lượng qua đường cong chữ S kiểu ChatVRM. Âm nhỏ thì coi là im.
   - Mở nhanh, khép chậm hơn (khoảng 50 và 30 mỗi giây). Giữ khoảng 0,15 giây trước khi khép.
   - Bỏ phần "i", "u" dao động giả.
3. **Chớp mắt:**
   - Mỗi lần 0,15 giây, cách nhau ngẫu nhiên 2–6 giây.
   - Ngừng chớp khi nét mặt đang làm mắt nhắm hoặc mở to (vui, thư giãn, ngạc nhiên trên khoảng 0,3).
4. **Hướng nhìn:**
   - Mắt quay tối đa khoảng 60% góc, đầu gánh khoảng 40%. Góc giới hạn khoảng ±20° ngang, ±12° dọc. Chuyển động có giảm tốc.
   - Liếc nhẹ ±3–5° mỗi 0,8–4 giây.
   - Chuột đứng yên lâu thì từ từ về nhìn camera, tức là nhìn anh.
   - Công tắc "Nhìn theo chuột" vẫn giữ.
5. **Cảm xúc:**
   - Mỗi cảm xúc chỉ dùng **một** nét chính, mức 0,6–0,75. Ví dụ "phấn khích" là vui 0,75, không pha ngạc nhiên; "ngại" là thư giãn 0,5 + vui 0,25.
   - Chuyển mượt khoảng 0,4 giây. Giữ khoảng 4 giây rồi về nét mặt nền.
   - Nét mặt nền theo tâm trạng giảm nhẹ (tối đa khoảng 0,15).

**Test viết trước** (`tests/vrmMotion.test.cjs`, nạp ESM như các test hiện có):
- Miệng không vượt trần, âm nhỏ thì về 0, khép chậm hơn mở.
- Bộ hẹn chớp mắt nằm trong khoảng giờ đã định, và không chớp khi mắt đang cười.
- Góc nhìn luôn trong giới hạn, liếc nằm trong ±5°.
- Mỗi cảm xúc có tổng mức ≤ 0,8, không pha vui với ngạc nhiên.
- Dấu khuỷu tay của tư thế dự phòng gập cẳng tay ra trước, cả với VRM 0.x lẫn 1.0.

**Kiểm:**
- Chạy `npm test` và build.
- Bản giả lập không nạp được VRM, nên **anh phải xem trên app thật**. Thử với 2–3 model, trong đó có một model VRM 0.x.
- Em viết hướng dẫn test ngắn (mục 2.21).

**Không tốn lượt Gemini.** Khoảng 6 commit, một agent rà soát ở cuối.

## Anh cần chốt

1. Cho tải `idle_loop.vrma` (154 KB, MIT, từ GitHub pixiv/ChatVRM) không?
2. Bỏ vẫy tay và nhún tự viết (tạm thời chỉ còn gật, nghiêng, lắc đầu) được không?
