# Thiết kế lại cửa sổ Cài đặt

Ngày: 2026-12-08 · Trạng thái: đã duyệt (bản nháp bấm thử trong hội thoại)

## Vì sao

Cài đặt đang rối: cùng một thứ nằm rải ở nhiều tab (model ở 5 nơi, giọng đọc
ở 3, nhận diện giọng nói ở 2). Tab "Hội thoại & Giọng nói" có 31 ô trộn 4 việc.
Người dùng không tìm thấy chỗ đổi model chính khi làm bài test.

## Mục tiêu

- Mỗi thứ chỉ ở đúng một chỗ, đặt theo việc người dùng muốn làm.
- Mỗi mục chỉ hiện phần hay dùng; thông số kỹ thuật gập vào "Nâng cao".
- Tìm được bất kỳ cài đặt nào bằng ô tìm kiếm.
- Tổng quan cho biết ngay dịch vụ nào ổn, dịch vụ nào lỗi.

Không làm: đổi logic lưu/đọc cấu hình, đổi tên khóa trong config.json,
viết lại bằng framework khác, đổi giao diện cửa sổ nhân vật.

## Cách làm (đã chọn)

Giữ nguyên mọi `id` của ô nhập và toàn bộ logic trong `settings.js`; chỉ
sắp xếp lại HTML, thêm CSS và một ít JS cho điều hướng, tìm kiếm, thanh Lưu.
Phương án viết lại toàn bộ bị loại vì rủi ro làm hỏng tính năng đang chạy.

## Bố cục

Thanh bên chia nhóm, có ô tìm ở trên:

- Tổng quan
- Bộ não: Model AI · Trí nhớ của Lym
- Giọng và nghe: Nghe (micro) · Giọng đọc · Live Mode
- Lym: Nhân vật và cửa sổ · Xem màn hình · Công cụ
- Hệ thống: Thống kê và nhật ký · Sao lưu

Nội dung từng mục:

- **Tổng quan**: thẻ trạng thái (bấm vào thì nhảy tới mục đó), độ trễ trung
  bình, tình trạng từng model Gemini (đã gọi bao nhiêu lượt từ lúc mở app,
  đang nghỉ hay hết lượt), 3 lỗi mới nhất kèm lối sang nhật ký đầy đủ.
- **Model AI**: nhà cung cấp + key + test, model chat chính, dự phòng, model
  xem màn hình, model trí nhớ và chuỗi 3 ưu tiên. Nâng cao: Base URL, key và
  URL riêng cho dự phòng, số lần thử lại.
- **Trí nhớ của Lym**: Lym đang nhớ gì, tâm trạng, Lym hiện tại, điều về anh,
  ký ức của Lym, nhật ký, hội thoại gần đây, lịch sử thay đổi. Nâng cao: tự
  nén, ngưỡng, số tin gửi kèm, giới hạn token.
- **Nghe**: micro, hands-free, ngắt lời, phím tắt, dịch vụ nhận diện + key,
  ngôn ngữ, dự phòng. Nâng cao: VAD, lọc loa, độ trễ ngắt lời, URL.
- **Giọng đọc**: nguồn, giọng MiniMax/Edge, tốc độ, nghe thử, dự phòng Edge,
  key MiniMax. Nâng cao: endpoint, Group ID, phát âm, từ điển.
- **Live Mode**: model, giọng, giọng phát ra, test. Nâng cao: key riêng, VAD,
  nén ngữ cảnh, tự nối lại, công cụ.
- **Nhân vật và cửa sổ**: giữ như cũ.
- **Xem màn hình**: chế độ, chọn màn hình. Nâng cao: chu kỳ, ngưỡng, nghỉ,
  thành phố thời tiết.
- **Công cụ**: quyền của Lym. Nâng cao: số bước tối đa, cấu hình kỹ thuật Opera.
- **Thống kê và nhật ký**: sử dụng và chi phí, bảng độ trễ, nhật ký lỗi.
- **Sao lưu**: xuất/nhập config.json.

Thanh Lưu chỉ hiện khi có thay đổi chưa lưu, kèm số thay đổi.

## Quyết định của người làm

- Tab cũ `character`, `memory`, `vision`, `tools`, `overview` giữ tên; tên cũ
  `providers`/`voice` được chuyển hướng sang mục mới.
- Bộ đếm của router được lưu ở data/router-state.json, nên số lượt hôm nay
  giữ qua các lần mở app. Nó chỉ đếm lượt do app này gọi, nên có thể thấp hơn
  bảng Google nếu cùng key được dùng ở nơi khác.
- Ô model xem màn hình cũng đổi thành ô sổ xuống như các ô model khác.
