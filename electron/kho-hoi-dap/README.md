# Kho hỏi đáp về Lym (2.2N Task 0)

Anh hỏi về chính Lym ("em sợ gì", "em từ đâu ra"…) thì app lấy **1 câu trả lời đã duyệt** ở đây đưa cho Lym, Lym nói lại bằng lời của mình. Kho không nằm trong prompt. Chỉ chạy khi bật công tắc `naturalVoice` (đang tắt).

- `lym-qa.jsonl`: kho, 124 mục nháp bậc 1, 13 mặt, tất cả đang `chua` (chưa duyệt).
- `lym-qa-duyet.csv`: bản để anh duyệt, mở bằng Excel.

**Cách duyệt:**
1. Mở `lym-qa-duyet.csv`.
2. Cột `duyet`: ghi `dat` (dùng) hoặc `bo` (bỏ). Để `chua` là chưa xem.
3. Muốn đổi câu trả lời: viết câu mới vào cột `sua`.
4. Muốn thêm câu của anh: thêm dòng, để trống `id`, điền `mat` (một trong 13 mặt), `cau_hoi`, `tra_loi`, `tu_khoa` (cách nhau bằng dấu `|`), `duyet` = `dat`.
5. Lưu CSV, rồi chạy: `node scripts/kho-hoi-dap.cjs nhap`.

13 mặt: `nguon_goc`, `nhin_minh`, `tinh_cach`, `gia_tri`, `quan_diem`, `thich_ghet`, `dieu_ngai`, `uoc_mo`, `tat`, `to_mo`, `ve_hai_dua`, `biet_khong_biet`, `nguoi_nha`.

Mặt sâu (`nhin_minh`, `uoc_mo`, `ve_hai_dua`) có `than_toi_thieu` = 60: chỉ mở khi mức thân từ 60 trở lên.
