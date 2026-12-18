# 2.3i: Giao diện gọn, Cài đặt phân cấp lại, chia sẻ cấu hình

> Trạng thái: ✅ **code xong 18/12**, chờ anh thử ([báo cáo](../../bao-cao/2026-12-18-2.3i-giao-dien-gon.md)). Anh duyệt 18/12, giữ LIVE và DUPLEX là hai nút riêng vì hai chế độ xử lý khác nhau. Anh đề xuất ngày 18/12/2026. Bản này gộp thiết kế và kế hoạch vào một file cho gọn, để tiết kiệm lượt Claude.
> Nền: `main` sau khi merge `feat/live-duplex` (18/12, chưa push). Nhánh làm: `feat/giao-dien-gon`.

## Vì sao

Anh đưa ra ba điểm:
1. Giao diện ngoài màn hình rối và không đẹp.
2. Cài đặt cần phân cấp lại cho dễ tìm.
3. Cần xuất một file cấu hình để đưa người khác. Người nhận nhập vào là dùng được ngay, có cả API key. Không kèm ký ức.

Về việc trùng tu: anh chốt **không làm đợt trùng tu riêng**, để tiết kiệm lượt Claude. Chỉ dọn code ở đúng những chỗ ba việc này chạm tới.

## Không làm

- Không viết lại `llmService.cjs`, `main.cjs` hay bộ não.
- Không đổi tên khoá trong `config.json` và không đổi `id` của các ô trong Cài đặt. Logic `gatherForm` và `fillForm` giữ nguyên, chỉ dời ô sang chỗ khác.
- Không thêm thư viện. Không có file zip, chỉ một file JSON.
- Không kèm file VRM và giọng clone VieNeu (anh chốt).

## Việc A: Chia sẻ cấu hình (làm trước)

**Hiện trạng** (`electron/main.cjs` dòng 1557–1585): nút Xuất ghi nguyên `config.json` ra file. Có ba vấn đề:
- File chứa cả thông tin chỉ đúng trên máy anh. Ví dụ `defaultVrmPath`, `vieneuDir`, `micDeviceId`, `visionSourceId`, kích thước cửa sổ, `activeCharacterId`, `operaBridgeToken`.
- Không kèm tính cách nhân vật.
- Khi nhập, file ghi đè toàn bộ cấu hình của người nhận, gồm cả đường dẫn trên máy họ.

**Làm:**
- Tạo file mới `electron/services/configShare.cjs` gồm các hàm thuần (không tự đọc hay ghi file), để test được:
  - `buildShareFile(config, characterProfile)`: trả về `{ format: 'lym-share', version: 1, exportedAt, config, character }`.
    - `config` là toàn bộ cấu hình, **có API key**, bỏ các khoá chỉ đúng trên máy (danh sách `MACHINE_KEYS` viết rõ trong code).
    - `character` là hồ sơ nhân vật đang dùng, gồm tên, tính cách, `systemPrompt`, giọng riêng, hai thanh trượt biểu cảm. Bỏ `vrmPath`, `activeConversationId`, `personaHistory`, `id`.
  - `applyShareFile(currentConfig, shareFile)`: trộn cấu hình nhận được vào cấu hình hiện có, giữ nguyên các khoá chỉ đúng trên máy người nhận. File sai định dạng hay sai phiên bản thì báo lỗi dễ hiểu.
  - `summarizeShareFile(shareFile)`: liệt kê cho hộp xác nhận: tên nhân vật, model chat, có những key nào (chỉ ghi tên dịch vụ, không hiện key).
- Ký ức, chat, người thân, tâm trạng, nhận định và thống kê **không bao giờ** nằm trong file, vì chúng ở các file khác trong `data/`. Có test khẳng định điều này.
- Nhân vật nhập vào được tạo thành **nhân vật mới** qua `characterStore.createCharacter`, không ghi đè nhân vật đang có.
- Sửa IPC `config:export` / `config:import` trong `main.cjs` để gọi các hàm trên. Tên file mặc định: `lym-cau-hinh.json`.
- Mục Sao lưu đổi tên thành **"Sao lưu và chia sẻ"**:
  - Khi xuất, có dòng cảnh báo: "File có API key của anh. Ai có file này là dùng được hạn mức của anh."
  - Khi nhập, hiện tóm tắt từ `summarizeShareFile` rồi mới áp dụng.

**Test viết trước** (`tests/configShare.test.cjs`):
- File xuất có key, không có khoá máy, không có trường ký ức.
- Nhập vào thì giữ khoá máy của người nhận.
- File lạ hoặc sai phiên bản thì báo lỗi.
- Tóm tắt không chứa key.

## Việc B: Cài đặt phân cấp lại

**Hiện trạng:** 12 mục nằm phẳng một hàng, mục nào cũng có emoji (`settings.html`, 146 ô nhập). Key đặt rải rác theo từng dịch vụ: model chat ở Model AI, STT ở Nghe, MiniMax/Fish ở Giọng đọc, key riêng ở Live, mã Opera ở Công cụ. Phần "Chủ động bắt chuyện" lại nằm trong "Nhân vật và cửa sổ".

**Cây mới** (thanh bên có hai tầng: tiêu đề nhóm, mục con thụt vào):

| Nhóm | Mục | Lấy từ |
|---|---|---|
| — | Tổng quan | giữ |
| **Kết nối** | Key và model AI | Model AI + mọi ô key/địa chỉ dịch vụ của Nghe, Giọng đọc, Live, Opera |
| **Lym** | Nhân vật | phần nhân vật và tính cách của "Nhân vật và cửa sổ" |
| | Trí nhớ | giữ |
| | Người thân | giữ |
| | Chủ động bắt chuyện | tách khỏi "Nhân vật và cửa sổ" |
| **Trò chuyện** | Nghe (micro) | giữ, phần key đã dời đi |
| | Giọng đọc | giữ, phần key đã dời đi |
| | Live và Duplex | giữ |
| **Khả năng** | Xem màn hình | giữ |
| | Công cụ | giữ |
| **Hệ thống** | Cửa sổ và hiển thị | phần cửa sổ của "Nhân vật và cửa sổ" |
| | Thống kê và nhật ký | giữ |
| | Sao lưu và chia sẻ | Sao lưu + việc A |

- Dùng bộ icon nét (cùng kiểu thanh nổi) thay cho emoji.
- Chỉ dời khối HTML, giữ nguyên `id`. Cập nhật chỉ mục ô tìm kiếm và `onSettingsNavigate` (các chỗ mở Cài đặt thẳng tới một mục) cho khớp tên mục mới.
- `settings.js` không tách ra file nhỏ, trừ khi phải sửa phần điều hướng mục.

**Kiểm:** test hiện có phải qua hết. Thêm một test nhỏ: mọi `id` ô cấu hình trước khi dời vẫn còn đủ trong `settings.html`. Chụp trước/sau bằng bản giả lập.

## Việc C: Giao diện ngoài màn hình

Ảnh chụp hiện tại (bản giả lập, 18/12) cho thấy các vấn đề sau:
- **Thanh trên có 11 nút**, trộn hai kiểu: nút chữ (Kéo, LIVE, DUPLEX) và icon. Có icon khó đoán: tay cầm game, mắt gạch chéo, mũi tên bốn chiều.
- **Trùng chức năng:** nút chỉnh model và mục "Chỉnh kích thước…" trong menu; nút bánh răng và mục "Cài đặt AI…" trong menu.
- **Menu dùng emoji**, khác với kiểu icon nét của thanh trên. Công tắc hiện bằng chữ "Bật" ở cuối dòng. Dòng đầu menu hiện tên file VRM bằng chữ Trung.

**Đề xuất:**
- **Thanh trên giảm từ 11 còn 7 nút:**
  1. Kéo: chỉ icon, bỏ chữ.
  2. LIVE và 3. DUPLEX: **giữ hai nút riêng** (anh chốt 18/12: hai chế độ xử lý khác nhau), chỉ làm gọn kiểu dáng.
  4. Loa.
  5. Menu ⋯
  6. Thu gọn.
  7. Đóng.
- **Menu ⋯ chia ba nhóm có tiêu đề**, cùng bộ icon nét, công tắc hiện dạng gạt:
  - *Nhân vật*: đổi model VRM, nạp hoạt họa, cử chỉ ngẫu nhiên, chỉnh vị trí và kích thước.
  - *Cửa sổ*: đổi góc, ghim trên cùng, nhìn theo chuột, mờ khi rê chuột, hiện khung chat, xem game cùng nhau.
  - *Cài đặt…*
  - Dòng đầu menu hiện tên nhân vật thay cho tên file VRM.
- **Thanh chat dưới:** giữ nguyên bố cục (mic, con mắt, lịch sử, ô gõ, Gửi). Chỉ chỉnh khoảng cách và màu cho đồng bộ với thanh trên.
- Giữ nguyên mọi `id` nút để logic trong `src/main.js` chạy như cũ. Các nút bị dời vào menu thì ẩn đi hoặc chuyển thành mục menu gọi cùng hàm.

**Kiểm:**
- Sửa `tests/barsCollapse.test.cjs` nếu nó đếm nút.
- Chụp trước/sau gửi anh.

## Thứ tự và cách làm cho đỡ tốn lượt

1. Việc A → commit. 2. Việc B → commit. 3. Việc C → commit.
- Em tự làm trực tiếp, **không dựng đội agent**. Chỉ dùng **một agent rà soát** ở cuối, theo quy trình trong `CLAUDE.md`.
- Một báo cáo chung: `docs/bao-cao/2026-12-18-2.3i-giao-dien-gon.md`, kèm cập nhật `HUONG_DAN_TEST.md`.
- Không gọi model Gemini nào. Merge và push chỉ khi anh đồng ý.

## Anh cần chốt

- ~~Duyệt cây Cài đặt ở việc B~~: anh duyệt 18/12.
- ~~Duyệt thanh nút ở việc C~~: anh duyệt 18/12, LIVE và DUPLEX tách riêng.
