# Lym Companion

Bạn gái ảo 3D chạy trên desktop Windows. Nhân vật VRM tên **Lym** nói chuyện hai chiều bằng giọng nói tiếng Việt, có trí nhớ dài hạn, tâm trạng, tính cách ổn định, biết xem màn hình và điều khiển một số việc trên máy (YouTube, Zalo, Messenger, tìm web).

Ứng dụng viết bằng Electron 45, giao diện build bằng Vite, nhân vật dựng bằng Three.js và `@pixiv/three-vrm`. Phần "bộ não" chạy bằng Gemini (gói miễn phí).

---

## Lym làm được gì

| Mảng | Có gì |
|---|---|
| **Trò chuyện** | Chat bằng chữ hoặc giọng nói. Lym trả lời từng câu ngay khi model viết ra (streaming), nhép miệng theo giọng. Anh nói chen thì Lym dừng ngay. |
| **Live Mode** | Gọi trực tiếp với Gemini Live: rất nhanh, ngắt lời tự nhiên. Có thể cho app đọc lại bằng giọng Fish hoặc MiniMax. |
| **Giọng đọc** | Thứ tự dự phòng: **Fish Audio** → **MiniMax** → **VieNeu-TTS** (chạy trên máy, giọng Trúc Ly). Fish nhận chỉ đạo cách đọc như `[thở dài khẽ]`, `<whisper>…</whisper>`. Clone giọng VieNeu ngay trong Cài đặt. |
| **Nghe** | STT qua Groq Whisper hoặc Gemini, VAD Silero tự nhận lúc người dùng nói, hoặc giữ phím để nói. |
| **Bộ não** | Trí nhớ 4 tầng (gần đây, tóm tắt, hồ sơ, nhật ký), tự trích ký ức chạy nền. Tâm trạng, mức thân, dỗi và làm lành. Lõi nhân cách có ranh giới an toàn. Chủ động bắt chuyện. Quyết có cần dùng công cụ trước khi nói. Nói chuyện được với người nhà (nhiều người nghe). |
| **Xem màn hình** | Chọn màn hình hoặc cửa sổ. Bật "con mắt" thì câu nào Lym cũng nhìn màn hình. |
| **Công cụ** | YouTube, Zalo Web, Messenger qua extension Opera (`browser-extension/`), tìm và đọc web, PowerShell (có hộp xác nhận). |
| **Gỡ lỗi** | Cửa sổ luồng xử lý (nút ⧉): xem từng bước của mỗi lượt, model nào chạy, mất bao lâu, công cụ nào lỗi và vì sao. Không hiện nội dung riêng khi bật "Ẩn nội dung". |

**Đang làm:** chặng 2.2N, Lym nói chuyện tự nhiên hơn. Gồm kho hỏi đáp về chính Lym (đã code, chờ duyệt dữ liệu) và kho mẫu thoại lấy từ phim, truyện tiếng Việt. Xem `docs/ROADMAP.md`, mục "Đang làm".

---

## Cài đặt để chạy từ mã nguồn

**Cần có:** Windows 10/11, Node.js 20 trở lên, Git.

```powershell
git clone https://github.com/KinhLupNe/Ai-girlfriend.git lym-companion
cd lym-companion
npm install
npm run build
start.bat
```

Lần đầu mở app:
1. Bấm bánh răng ⚙️ để vào Cài đặt.
2. Nhập **key Gemini** (lấy miễn phí ở Google AI Studio). Đây là key duy nhất bắt buộc.
3. Chọn file nhân vật `.vrm` (Cài đặt → Nhân vật).
4. Không bắt buộc:
   - key Fish Audio hoặc MiniMax cho giọng đọc;
   - key Groq cho nghe giọng nói.

**VieNeu-TTS** (giọng đọc chạy trên máy, dùng làm dự phòng) là một repo riêng. App tìm nó ở thư mục `../VieNeu-TTS`, cạnh thư mục `lym-companion`. Không có thì app vẫn chạy, chỉ thiếu giọng dự phòng.

**Extension Opera** (cho công cụ Zalo, Messenger, YouTube): nạp thư mục `browser-extension/` dạng "unpacked" trong Opera, rồi bật công cụ trong Cài đặt → Công cụ.

---

## Lệnh hay dùng

| Việc | Lệnh |
|---|---|
| Chạy app | `start.bat` (Electron chạy thẳng từ mã nguồn) |
| Build giao diện (sau khi sửa `src/` hay `*.html`) | `npm run build` |
| Chạy toàn bộ test | `npm test` |
| Đánh giá bằng model thật (**tốn lượt gọi Gemini**) | `npm run eval:persona -- --model gemini-3.1-flash-lite`, `npm run eval:goodbye` |
| Duyệt kho hỏi đáp về Lym | `node scripts/kho-hoi-dap.cjs xuat`, sửa CSV, rồi `node scripts/kho-hoi-dap.cjs nhap` |

Test (`node --test tests/`, hơn 1.300 test) **không gọi mạng và không ghi vào `data/`**. Test mới cũng phải giữ đúng như vậy.

---

## Cấu trúc thư mục

```
electron/
  main.cjs              IPC, cửa sổ, nối các dịch vụ
  preload.cjs           API cho giao diện (window.lymAPI)
  services/*.cjs        các dịch vụ: llmService, ttsService, sttService, liveService,
                        memory, mood, persona, tools… (CommonJS, phần lớn là hàm thuần)
  kho-hoi-dap/          kho hỏi đáp về Lym (2.2N)
src/                    giao diện (ESM, build bằng Vite): nhân vật VRM, giọng, chat, HUD, cửa sổ luồng
  settings/             cửa sổ Cài đặt
browser-extension/      extension Opera điều khiển Zalo, Messenger, YouTube
tests/                  test node:test
scripts/                bài đánh giá bằng model thật, công cụ kho dữ liệu
docs/
  ROADMAP.md            kế hoạch tổng, trạng thái từng chặng, việc đang làm
  HUONG_DAN_TEST.md     hướng dẫn thử từng tính năng bằng tay
  bo-nao/               thiết kế "bộ não" của Lym: kiến trúc, nghiên cứu, thiết kế, kế hoạch, báo cáo
  superpowers/          thiết kế và kế hoạch các tính năng ngoài bộ não
  bao-cao/              báo cáo hoàn thành từng chặng
data/                   cấu hình, trí nhớ, log trên máy (KHÔNG có trong Git)
```

---

## Cách làm việc trong dự án

Quy trình đầy đủ ở `CLAUDE.md` (viết cho AI trợ lý, người cũng nên đọc). Tóm tắt:

1. **Đọc `docs/ROADMAP.md` trước**, mục "Đang làm", để biết việc gì đang dở, ở nhánh nào.
2. **Mỗi tính năng:**
   - viết thiết kế, rồi kế hoạch chia task;
   - chủ dự án duyệt xong mới code.
3. **Code trên nhánh riêng** `feat/<tên>`, không code thẳng trên `main`.
4. **Viết test trước**, thấy test hỏng rồi mới code. Mỗi task một commit.
5. **Xong việc thì:**
   - rà soát toàn nhánh;
   - viết báo cáo vào `docs/bao-cao/`;
   - cập nhật `ROADMAP.md` và `HUONG_DAN_TEST.md`.
6. **Merge vào `main` và push** chỉ khi chủ dự án đồng ý.
7. **Phần bộ não** đặt tài liệu trong `docs/bo-nao/<khối>/thiet-ke|ke-hoach|bao-cao/`. Mọi quyết định phải dựa trên tài liệu nghiên cứu trong `docs/bo-nao/01-nghien-cuu/`.

**Quy ước:**
- Tài liệu và lời nhắn trong app viết bằng tiếng Việt. Lym xưng "em", gọi người dùng là "anh".
- File trong repo dùng xuống dòng CRLF. Script sửa file phải giữ nguyên kiểu xuống dòng.
- Không thêm thư viện khi chưa hỏi.
- **Tiết kiệm lượt gọi Gemini:** gói miễn phí khoảng 500 lượt/ngày mỗi model, và đó cũng là hạn mức chủ dự án dùng để chat hằng ngày. Bài đo bằng model thật chỉ chạy vài câu. Chạy lớn thì hỏi trước.

---

## Bảo mật và dữ liệu riêng

- `data/` (key API, lịch sử chat, trí nhớ, log) và `.env` nằm trong `.gitignore`, **không bao giờ commit**.
- Chỉ `data/config.example.json` được lưu để tham khảo cấu trúc cấu hình.
- Không in key, không đưa nội dung chat hay trí nhớ thật vào issue, log, ảnh chụp hay tài liệu.
- Log công cụ và cửa sổ luồng chỉ ghi độ dài và loại việc, không ghi nội dung tin nhắn hay tên người.
