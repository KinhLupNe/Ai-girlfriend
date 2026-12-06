# AI Girlfriend (Lym Companion)

Ứng dụng bạn gái ảo 3D VRM trên Desktop (Electron + Three.js VRM) với pipeline trò chuyện realtime, xem màn hình thông minh và cửa sổ cài đặt tách biệt.

## Tính năng chính (Giai đoạn Cơ bản)

- **Pipeline giọng nói mượt & ngắt lời (Barge-in):**
  - Tự nghe giọng nói qua Micro (**VAD**), hỗ trợ **Push-to-Talk** và **Whisper STT** (Groq / OpenAI / Local Whisper).
  - **LLM Streaming** tách câu theo thời gian thực (`SentenceChunker`), phát nối tiếp qua hàng đợi TTS (`MiniMax Speech` + tự fallback `Edge TTS`) kèm lip-sync VRM.
  - Tự động ngắt tiếng nhân vật và hủy request cũ ngay khi người dùng nói chen vào.
- **Xem màn hình thông minh (Vision Watch):**
  - Cho phép chọn màn hình hoặc cửa sổ cụ thể.
  - Lọc 2 tầng: **Local Frame Diff** tại chỗ (bỏ qua khi màn hình đứng yên) + **Vision Gatekeeper & Cooldown** (chỉ lên tiếng khi cần hoặc cần hỏi).
  - Hỗ trợ đính kèm ảnh màn hình ngay theo câu hỏi (On-demand).
- **Cửa sổ Settings độc lập:**
  - Tách riêng *Providers (API Keys)* và các *Modules* (Micro/VAD, Giọng nói, Xem màn hình, Nhân vật, Trí nhớ 2 lớp, Độ trễ & Nhật ký lỗi).

## Cài đặt & Chạy nhanh

```bash
npm install
npm run build
npm start
```

Sau khi mở ứng dụng, bấm biểu tượng bánh răng **⚙️** trên thanh điều khiển để nhập API Key (LLM, STT, MiniMax TTS) và chọn file `.vrm`.

## Bảo mật & Dữ liệu cá nhân

- Các file chứa API Key và dữ liệu hội thoại cá nhân (`data/config.json`, `data/memory.json`, `.env`) đã được đưa vào `.gitignore` và **không** được lưu trong Git.
- Chỉ file mẫu rỗng [data/config.example.json](data/config.example.json) được theo dõi để tham khảo cấu trúc.
