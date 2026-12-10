# Khảo sát dữ liệu cho chặng 2.2N (kho mẫu ~1.000 mẩu)

Ngày khảo sát: 10/12/2026. Chỉ đọc, không sửa file nào, không dùng mạng, không mở `lym-companion/data/`.

---

## 1. `D:\My gf\phim-dataset\`

### 1.1 Cây thư mục và dung lượng

```
phim-dataset\                                   (~155 MB, gần hết là movie.mp4)
├─ .claude\skills\TextFilm\        skill TextFilm: SKILL.md, 7 file bước 1–6, scripts\ (xem mục 2)
├─ .venv\                          môi trường Python cục bộ (uv)
├─ Sua phu de - Tinh yeu ngay tho.bat   1 KB: cd vào scripts\ rồi chạy `python sua_tay.py --phim tinh_yeu_ngay_tho`
├─ label_5p.py                     16 KB: bản nhãn ĐẦU TIÊN cho 5 phút đầu, viết trước khi có skill
├─ label_5p_v2.py                  16 KB: "vòng soát 2" của bản trên (đọc thêm phụ đề Anh, ánh xạ giọng SPK02=T, SPK01/03=Q, SPK05=B)
├─ kaggle_kernel\                  61 KB: kernel chạy 2 đoạn đầu (kinhlup/lym-phim-asr-diar-5p): run_pipeline.py (START_SEC=300, 900 s) + .v3.bak
├─ kernels\                        169 KB: 5 kernel cho các đoạn sau: tyynt_1200 / 2100 / 3000 / 3900 / 4800
│   └─ chay_lan_luot.sh            đẩy lần lượt (tối đa 2 phiên GPU), tải kết quả về kaggle_output\tinh_yeu_ngay_tho\
├─ kaggle_output\                  5,3 MB: kết quả máy
│   ├─ raw_5min.json, raw_00000s.json, dump.txt, frames\(+zip), debug_full_*.jpg, *.log   ← đoạn 00:00–05:00
│   └─ tinh_yeu_ngay_tho\raw_00300s.json, dump.txt, frames\ (ảnh mỗi ~12 s), log        ← đoạn 05:00–20:00
├─ labels\tinh_yeu_ngay_tho\       199 KB: NGUỒN NHÃN
│   ├─ doan_00000s.py, doan_00300s.py   nhãn Claude viết (tuple Python theo cảnh)
│   ├─ nhan_vat.py                bảng ký hiệu nhân vật dùng chung cả phim (25 ký hiệu)
│   ├─ sua_tay.json               34 KB: 170 mục anh sửa tay trên trang sửa phụ đề (anh luôn thắng)
│   ├─ SO_PHIM.md                 sổ tiến độ + quan hệ nhân vật + bài học từ phần anh sửa
│   ├─ ho_so\B.md, Q.md, T.md     hồ sơ nhân vật (xưng hô theo người nghe, giọng, dẫn chứng)
│   └─ thoai_doc\<ký hiệu>.txt    20 file: toàn bộ thoại từng nhân vật để đọc làm hồ sơ
├─ output\                         684 KB: DỮ LIỆU ĐÃ XUẤT (xem 1.2)
└─ upload_dataset\                 148 MB: movie.mp4 (154,5 MB) + dataset-metadata.json (kinhlup/lym-phim-tinh-yeu-ngay-tho, private)
```

Ghi chú từng phần:
- **kaggle_kernel / kernels**: script Kaggle (GPU T4). Pipeline: Demucs tách giọng → Silero VAD cắt câu → `openai/whisper-large-v3` + `PhoWhisper-large` (2 bản chép) → tách người nói (sherpa-onnx) → OCR phụ đề Anh đốt sẵn (EasyOCR) → ảnh khung cảnh. Các kernel `tyynt_1200…4800` là 5 đoạn 900 s còn lại (20:00 → hết phim 92:13). **Chưa có `raw_01200s.json` trên máy**, sổ phim ghi đoạn 01200s "chưa".
- **raw_XXXXXs.json** (đầu ra máy): `meta`, `utterances` (mỗi câu: `id, start, end, text_whisper_v3, text_phowhisper, agreement, speaker_raw, speaker_share, overlap_speakers, noi_chong_auto, sub_en, words…`), `diarization_segments`, `sub_en_segments`.
- **label_5p.py / label_5p_v2.py**: bản cũ, trước khi có skill; đọc `kaggle_output/raw_5min.json`, ghi ra `output/tinh_yeu_ngay_tho_5p.*`. Các file `_5p.*` **không còn trong output** → đã bị thay bằng `labels\…\doan_00000s.py`. Có thể coi là đồ cũ.
- **.bat**: mở trang sửa tại http://127.0.0.1:8790 (video trái, thẻ câu phải), lưu vào `sua_tay.json` rồi xuất lại JSON/JSONL/CSV.
- **output\can_nghe_lai.csv (72 dòng) + nghe_lai.html**: danh sách câu cần anh nghe lại (tạo 02:47, cũ hơn bản xuất 07:19–07:24).

### 1.2 Dữ liệu "Tình yêu ngây thơ" 00:00–20:00

**File** (trong `D:\My gf\phim-dataset\output\`), mỗi đoạn 3 định dạng:

| Đoạn | Thời gian | JSON đầy đủ | JSONL (1 dòng = 1 cảnh) | CSV (1 dòng = 1 câu, UTF-8 BOM) |
|---|---|---|---|---|
| 00000s | 00:00–05:00 | `tinh_yeu_ngay_tho_00000s.json` | `..._00000s.jsonl` | `..._00000s_cau.csv` |
| 00300s | 05:00–20:00 | `tinh_yeu_ngay_tho_00300s.json` | `..._00300s.jsonl` | `..._00300s_cau.csv` |

Nguồn sinh: `build_dataset.py` = raw + `labels\…\doan_XXXXXs.py` + `sua_tay.json` (áp sau cùng). Muốn sửa thì sửa `.py`/trang sửa, không sửa JSON.

**Schema JSON**: gốc có `meta` (phim, tập, start_sec, đường dẫn raw/nhãn, người gán nhãn), `nhan_vat_toan_phim` (bảng ký hiệu), `canh` (danh sách cảnh).

*Tầng 1, cảnh* (`canh[i]`): `id_canh` (C01…C17, đánh liên tục cả phim), `phim`, `tap`, `bat_dau`, `ket_thuc` (mm:ss), `nhan_vat` {ký hiệu: mô tả}, `quan_he` (25 giá trị: ban_hoc, nguoi_yeu, bo-con, me-con, ong-chau, ba-chau, chu-chau, co-chau, anh-em, chi-em, ban_be, nhom_ban, nguoi_la, thay-tro, vo-chong, nguoi_lon-tre, bo_me_nguoi_yeu, nguoi-vat…), `boi_canh` (tự do), `chu_de` (1 câu), `khong_khi` (vui, căng, buồn, ngượng, lãng mạn, hài hước, ấm áp, bình thường), `vung_mien` (bac/trung/nam/hon_hop; ở đây toàn `nam`), `cac_cau`.

*Tầng 2, câu* (`cac_cau[j]`, 27 trường):
- Định danh, thời gian: `id_cau` (C09_016; câu anh thêm có id dạng `A6854502603`), `bat_dau`, `ket_thuc` (mm:ss.s), `t_bat_dau`, `t_ket_thuc` (giây tuyệt đối).
- Người: `nguoi_noi`, `nguoi_nghe` (ký hiệu, hoặc `nhiều người` / `tự nói`), `xung_ho` = {`tu_xung`, `goi_nguoi_nghe`} (chỉ ghi khi từ có trong câu, không suy diễn).
- Nội dung: `loai_cau` (hỏi, đáp, kể, ra lệnh, trêu, phản đối, an ủi, cảm thán, đề nghị, chào hỏi), `cam_xuc` (vui, bực, buồn, ngại, ngạc nhiên, lo lắng, trêu đùa, dỗi, dịu dàng, bình thường), `text_goc` (PhoWhisper), `text_whisper`, `text_sua` (bản chốt, có thể chứa ghi chú cách nói `[..]` của anh), `text_sach` (= text_sua bỏ `[..]`), `sub_en` (phụ đề Anh OCR), `chu_thich` (hành động/hình ảnh câu phản ứng lại), `chu_thich_cua` (`anh`/`claude`), `ghi_chu`, `nhan_nha` (bản có ký hiệu cho giọng MiniMax).
- *Tầng 3, chất lượng*: `cach_sua` (nguyen_van, sua_tu, ghep, tach, doan_theo_nghia, anh_them), `do_tin_chep_loi` (cao/thấp), `do_tin_nguoi_noi` (chắc/đoán), `noi_chong` (có/không), `duyet` (đạt/chưa/bỏ), `anh_sua` (bool), `anh_them` (bool), `nguon` {`utt_ids`, `speaker_raw`}.

**Không có** các trường `tinh_huong`, `kieu_dap`, nhóm người nghe kiểu Lym (anh/bố mẹ/ông bà…), độ dài. Những thứ đó phải suy ra khi chuyển sang kho mẫu (từ `quan_he` + `nguoi_noi→nguoi_nghe` + `loai_cau` + `cam_xuc`).

**Con số** (đếm từ output hiện tại):

| | 00000s | 00300s | Cộng |
|---|---|---|---|
| Cảnh | 7 (C01–C07) | 10 (C08–C17) | 17 |
| Câu | 61 | 151 | **212** |
| duyet đạt / chưa / bỏ | 56 / 0 / 5 | 143 / 5 / 3 | **199 / 5 / 8** |
| chép lời cao | 58 | 129 | 187 (88%) |
| người nói chắc | 52 | 99 | 151 (71%) |
| `anh_sua = true` | 20 | 146 | 166 |
| câu anh thêm | 1 | 9 | 10 |
| có `chu_thich` (đều do anh) | 0 | 33 | 33 |
| có ghi cách nói `[..]` | 0 | ~32 | ~32 |
| `nhan_nha` đã chuyển | 0 | 0 | **0** (chưa làm) |

- `sua_tay.json`: 170 mục (text 85, người nói 54, người nghe 43, thời gian 147, duyệt 122, chú thích 33, câu thêm 10, chủ đề cảnh 4). Đoạn 05:00–20:00 gần như câu nào anh cũng đụng tới.
- **Người nói khác nhau: 19** (T 44, Q 43, N 30, TH 14, I 12, B 10, D 10, V 10, X 5, CN 4, HS 4, A12 3, BB 3, QL 3, M 3, Y 2, THL 2, CA 1, TX 1; đếm trên 204 câu không bỏ).
- Người nghe nhiều nhất: Q 51, T 38, nhiều người 25, I 15, N 13, chó 9, B 8.
- `quan_he` của cảnh: ban_hoc 7, nhom_ban 2, thay-tro 2, ban_be 2, bo-con 1, nguoi_lon-tre 1, nguoi_la 1, vo-chong 1. **Không có** ông bà, họ hàng, anh/chị ruột, người yêu thật sự (T–Q mới là bạn học trêu nhau).
- Sổ phim còn treo 2 chỗ anh cần xác nhận: C08_002 đang ghi người nói Iris (đúng ra là cô chủ nhiệm); C09_003–008 là Duy hay Vinh mời ngồi.
- Nhãn nghi sai em thấy thêm khi đọc: C16_010 ghi `Q>HS` nhưng lời ("Tao cũng không biết… Kênh nó mày") là của nhóm Tuấn; C12_005 và C12_014 ghi người nói I→V nhưng chú thích nói là Quỳnh ngạc nhiên. Khi bốc mẫu nên lọc thêm `do_tin_nguoi_noi = chắc`.

**Một bản ghi đầy đủ (nguyên văn, C01_001):**
```json
{"id_cau": "C01_001", "bat_dau": "00:44.6", "ket_thuc": "00:46.0", "t_bat_dau": 44.6, "t_ket_thuc": 46.0,
 "nguoi_noi": "Q", "nguoi_nghe": "T", "xung_ho": {"tu_xung": null, "goi_nguoi_nghe": null},
 "loai_cau": "ra lệnh", "cam_xuc": "bực", "text_goc": "đồng đội hả chở anh hỏi.", "text_whisper": "Trả cái điện thoại đây",
 "text_sua": "Côn đồ hả? Trả cái điện thoại đây", "cach_sua": "nguyen_van", "sub_en": "You thugl | Give me my phone_",
 "do_tin_chep_loi": "cao", "do_tin_nguoi_noi": "chắc", "noi_chong": "không", "duyet": "đạt", "ghi_chu": null,
 "chu_thich": null, "chu_thich_cua": null, "nguon": {"utt_ids": [1], "speaker_raw": ["SPEAKER_01"]},
 "anh_sua": true, "anh_them": false, "nhan_nha": null, "text_sach": "Côn đồ hả? Trả cái điện thoại đây"}
```

**Mẫu tiêu biểu (rút gọn: id · nói>nghe · tự xưng/gọi · loại · cảm xúc · lời):**
1. `C04_002` · Q>T · tui/– · hỏi · ngạc nhiên · "Ai? Tui hả?" (phản ứng cụt)
2. `C05_016` · Q>T · tôi/– · phản đối · ngại · "Tôi khen hồi nào?" (ngại thì chối)
3. `C05_018` · Q>T · –/– · phản đối · ngại · "Tào lao" (chối, cụt)
4. `C02_007` · Q>B · –/ba · phản đối · dỗi · "Ba này!" (con với ba)
5. `C09_014` · Q>T · –/anh · hỏi · ngạc nhiên · "Duyên? Anh?" (vặn lại cách xưng)
6. `C09_016` · T>Q · anh/em · kể · trêu đùa · "Nhưng anh lớn hơn em một tuổi, nên kêu anh là hợp lý" (đổi xưng hô tôi → anh)
7. `C09_017` · Q>T · –/bạn mới · trêu · trêu đùa · "à... thì ra là bạn mới bị ở lại lớp" (mỉa lại)
8. `C16_015` · Q>nhiều người · hỏi · ngạc nhiên · "Thân hồi nào?"
9. `C13_002` · N>Q · đáp · ngại · "Có ai làm gì đâu" (bị bắt quả tang thì chối)
10. `A6856829172` (anh thêm) · Q>T · kể · `text_sua`: "Ờmm...[Ngại ngùng, ngân dài] [Ngưng khoảng 2 giây] Cám ơn [Miễn cưỡng nói]" · `chu_thich` (anh): Tuấn tới trước Thành, xếp lại sách đưa cho Quỳnh → mẫu "cảm ơn miễn cưỡng", có ghi cách nói.

### 1.3 Ước lượng câu dùng làm mẫu được

- 199 câu `đạt`; 123 câu ≤ 10 tiếng. Phân theo loại (≤ 10 tiếng): hỏi 33, ra lệnh 19, kể 19, phản đối 17, đáp 13, cảm thán 7, chào hỏi 7, trêu 6.
- Quỳnh (nữ, giọng Nam, gần vai Lym nhất): 43 câu, 35 câu ≤ 10 tiếng; người nghe: Tuấn 23, chó 5, nhiều người 4, ba 3, bạn 5, tự nói 2.
- Ước theo nhóm 2.2N cần:
  - Phản ứng cụt ("Gì?", "Hử? Gì?", "Ai? Tui hả?", "Ủa?", "Thân hồi nào?", "Vậy luôn á hả?"): **~25**.
  - Trêu, mỉa (phần lớn của Tuấn/Nam, phải đổi giới và vai): **~20**.
  - Ngại thì chối ("Tôi khen hồi nào?", "Tào lao", "Có ai làm gì đâu", "Tụi em thân mà"): **~6–8**.
  - Đổi xưng hô theo quan hệ (C09_012→C09_018, C01_003 "chị", C09_023 "cưng", Tuấn tôi→anh, Quỳnh tui/tôi/mình/bạn mới): **~10–12**.
  - Con với ba (Q↔B): **~8**; nói với thú cưng, dịu dàng (Q→chó): 5 (có thể chuyển sang giọng với em nhỏ).
- **Tổng: khoảng 50–70 câu có giá trị làm neo cách nói; dùng gần nguyên văn làm mẩu Lym → anh chỉ khoảng 15–25 câu.** Phần còn lại phải viết lại theo vai (đổi giới, bỏ chi tiết cốt truyện như chìa khoá xe, tạp chí, cặp nhẫn).
- Nên loại: lời Iris (giọng Hà Nội), câu thô ("Má chúng bay", "học ngu"), độc thoại dài (C08 giới thiệu, C15 tỏ tình), 33 câu có `chu_thich` (phản ứng hình ảnh: phải đổi sang thứ Lym cảm nhận được hoặc bỏ).
- **Thiếu hẳn** (so với tỉ lệ ROADMAP): ông bà (~110), họ hàng (~100), anh trai/chị gái (~60 mỗi), bạn nữ, người yêu thật sự. 20 phút này chỉ phủ tốt nhóm "anh" (dạng trêu nhau, chưa yêu), "bạn nam", "bố" và một ít "người lạ".

---

## 2. Skill TextFilm

Tìm thấy **duy nhất** ở `D:\My gf\phim-dataset\.claude\skills\TextFilm\` (không có ở `C:\Users\Kinhlup\.claude\skills`, `lym-companion\.claude\skills`, `D:\My gf\.claude\skills` hay thư mục plugin).

- **Mục đích:** biến phim Việt thành dataset hội thoại nhãn 3 tầng làm "neo" cho kho mẫu giọng Lym; chỉ là dữ liệu thô mô tả cảnh thật, **chuẩn hoá cho Lym làm sau, không làm trong skill**.
- **Luật:** chạy trên Kaggle của anh; không gọi Gemini; không đụng `lym-companion/`; phim có bản quyền chỉ dùng nội bộ; **ưu tiên thoại gốc** (chỉ sửa chỗ máy nghe sai); Claude không nghe được âm thanh, câu đoán phải đánh dấu.
- **Quy trình 6 bước:** 1 chuẩn bị phim, 2 chạy Kaggle, 3 soát theo mạch (ghép/tách/sửa, gán giọng), 3b hồ sơ nhân vật + soát vòng 2, 4 đánh nhãn 3 tầng vào `doan_XXXXXs.py`, 5 xuất + kiểm + trang sửa (.bat), 6 sổ phim.
- **Nhãn** (bộ chuẩn nằm trong `scripts/check_schema.py`): đúng như mục 1.2. Luật đáng chú ý: `xung_ho` chỉ ghi từ có trong câu; câu chép `cao` + người nói `chắc` tự thành `đạt` khi xuất; `bỏ` = trùng/nhiễu; anh sửa luôn thắng.
- **`chu_thich`**: hành động mà câu phản ứng lại; skill dặn sẵn: *khi chuyển sang kho mẫu Lym, câu phản ứng hình ảnh phải đổi sang thứ Lym cảm nhận được (anh im lâu, gửi ảnh…) hoặc bỏ*.
- **Cách nói `[..]` → `nhan_nha`**: anh ghi cách nói bằng lời thường trong ngoặc vuông; Claude chuyển sang ký hiệu MiniMax (`<#0.5#>` ngừng, kéo dài nguyên âm + `…`, `*nhấn*`, `↗/↘`, `(sighs)`, `(chuckle)`, `(laughs)`, `(gasps)`, `(emm)`…) và ghi vào `labels\<phim>\nhan_nha.json`, không sửa lời anh. **File này chưa có; 0 câu đã chuyển.**
- **Định dạng xuất:** `output\<phim>_XXXXXs.json` (đầy đủ), `.jsonl` (mỗi dòng 1 cảnh), `_cau.csv` (mỗi dòng 1 câu, UTF-8 BOM, thêm cột phẳng `tu_xung`, `goi_nguoi_nghe`). `check_schema.py` kiểm được nhiều file JSON. Script khác: `xuat_thoai_nhan_vat.py` (thoại từng nhân vật), `dem_xung_ho.py` (đếm xưng hô theo cặp nói→nghe), `sua_tay.py` (trang sửa).
- **Ngưỡng chất lượng skill đặt:** chép lời cao ≥ 85%, người nói chắc ≥ 70%, `doan_theo_nghia` ≤ 15%. Đoạn 00300s vượt ngưỡng cuối (42/151 = 28% đoán theo nghĩa), sổ phim cũng ghi "cao".

---

## 3. `lym-companion\docs\bo-nao\kho-mau-giong\lo-01-anh.md`

- **Là gì:** "Kho mẫu giọng — Lô 1: Lym nói với anh", **50 mẩu** Claude tự viết ngày 09/12, bản nháp để anh duyệt. File **chưa commit** (git: `??`), ngoài file này không tài liệu nào trong repo nhắc tới nó.
- **Định dạng mỗi mẩu:** tiêu đề `**N.** tình huống · kiểu đáp · độ dài`, rồi 1 lượt "Anh:" và 1–2 lượt "Lym:" (dạng trích dẫn). Độ dài: cụt (≤ 6 tiếng) / ngắn (1 câu) / vừa (2–3 câu). 9 nhóm tình huống: chào hỏi thường ngày; khoe, kể chuyện vui; hỏi ý kiến; trêu, đùa; cãi, giữ ý; mệt, buồn, ốm; xin lỗi, giận, làm lành; Lym có đời sống riêng; câu cực ngắn của anh. Cuối file có tự đếm: cụt 42%, cãi/chê 32%, kết bằng câu hỏi 26%, đùa xạo 12%.
- **3 mẩu trích:**
  - **2.** chào sáng · trêu · ngắn — Anh: "chào buổi sáng" / Lym: "10h rồi mà còn buổi sáng gì nữa anh"
  - **9.** khoe · chê nhẹ · ngắn — Anh: "anh mới cắt tóc" / Lym: "ảnh đâu. không có ảnh là không tin"
  - **41.** anh hờ hững · hỏi thẳng · ngắn — Anh: "ừ" / Lym: "ừ là sao. anh đang bực gì à"
- **Anh đã chê:** trong file không có ghi chú (không gạch, không ⭐). Lời chê nằm trong phiên chat 09/12 (transcript `a0025156…jsonl`): anh nhắn **"bjan viết tệ quá :)"**. Claude tự nhận 4 lỗi: (1) cố tỏ ra "lầy", câu nào cũng cà khịa như diễn hài; (2) câu trau chuốt như thoại viết sẵn; (3) thiếu tình cảm (không có câu ngọt, câu nhớ, câu quan tâm), thành bạn thân hay cãi chứ không phải người yêu; (4) thiếu thói nhắn tin thật. Sau đó anh chỉ thêm: phản ứng tự nhiên với "tối nay có phim mới ra rạp" là **hỏi thông tin** (phim gì, mấy giờ, rạp nào), không phải câu có miếng; Claude nhận đó là giới hạn của mình (thích câu "có duyên" hơn câu đời thường). Từ đó anh đề xuất lấy thoại phim Việt làm neo → ra TextFilm.
- **Thêm một lý do không dùng được nữa:** lô 1 viết **giọng Bắc** ("thế", "đấy", "ơ", "chả"), trong khi 10/12 anh đã chốt Lym **giọng Nam**.

---

## 4. Code hiện có đưa câu mẫu vào prompt (`lym-companion\electron\services`)

Chưa có kho mẫu hay bộ bốc theo tình huống. Hiện chỉ có câu mẫu cố định trong code, chèn vào "thẻ nhắc vai" đặt ngay trước câu của người dùng ở tin cuối:

| File:dòng | Làm gì |
|---|---|
| `personaCore.cjs:107` `SWEET.samples` | 6 câu mẫu giọng Bắc của preset sweet, mỗi câu có `situations` để né |
| `personaCore.cjs:176` `pickSamples()` | Xoay vòng theo `turnIndex`, lấy **2 câu**, bỏ câu trùng tình huống đang có |
| `personaCore.cjs:186` `sampleTexts()` | Trả toàn bộ câu mẫu cho bài đo (kiểm "chép câu mẫu") |
| `personaCore.cjs:84` `snippets` / `:212` `pickSnippet()` / `:240` `snippetBlock()` | "Chuyện của em": mẩu đời sống riêng của Lym, bốc theo từ khoá trong câu anh + né mẩu vừa dùng (nhớ 24 h trong `moodService.cjs:10, 377, 840`); chèn khối `[CHUYỆN CỦA EM …]` |
| `personaCore.cjs:250` `TURN_RHYTHM` | Khuôn nhịp lượt (phản ứng → kể → hỏi), ROADMAP 2.2N định bỏ |
| `personaCore.cjs:27, 39` | Dòng giọng "em nói giọng Bắc… không dùng nha, hông, dzậy" và `cardCore`, phải đổi khi sang giọng Nam |
| `personaExpression.cjs:53` `VOICE_SAMPLES` | 3 câu mẫu cố định mỗi preset (tsundere / sweet / funny), dùng khi tắt lõi |
| `personaExpression.cjs:133–150` `buildPersonaCard()` | Ghép thẻ `[NHẮC VAI…]` có dòng `Giọng mẫu: "s1" / "s2"` |
| `personaExpression.cjs:282` | `personaForTurn` lấy mẫu từ `pickSamples` khi preset có lõi dày |
| `relationFrames.cjs:31, 50, 69, 88, 107, 126` | 2 câu mẫu mỗi preset cho 6 khung người nghe: partner, elder, senior, younger, friend, stranger (có chỗ trống `{self}`, `{other}`, `{owner}`, `{name}`) |
| `audienceContext.cjs:122` `fillSample()`, `:130–160` `buildFrameCard()` | Điền chỗ trống, chèn `Giọng mẫu:` vào thẻ khi Lym nói với khách; xưng hô mặc định ở `:24` (elder cháu–bác, senior em–anh, younger chị–em…) |
| `conductCore.cjs:58, 83, 106, 132, 154` + `:212–222` | 2 câu mẫu mỗi nhóm khách; khối phép lịch sự in `Câu mẫu: "…" · "…"`, quá trần token thì bỏ câu thứ hai trước |
| `contextAssembler.cjs:405–420` `buildTurnMessages()` | Nơi chèn: `safetyBlock`, `situationBlock`, `personaCard` đặt trước câu người dùng ở tin cuối (không vào lịch sử) |
| `personaEval.cjs:159` `echoesSample()` | Bài đo bắt lỗi chép lại câu mẫu (trùng nhiều chữ liên tiếp) |

Gợi ý móc nối cho 2.2N: kho mẫu mới có thể thay `pickSamples` (lượt với anh) và `f.samples` (khung khách); 6 khung trong `relationFrames` đã khớp gần đúng 10 nhóm người nghe của ROADMAP (ông bà, bố mẹ, họ hàng → elder; anh/chị → senior; em → younger; bạn → friend; người lạ → stranger). ROADMAP muốn mẫu ở **dạng lượt chat giả** (3–4 mẩu/lượt), còn hiện tại là 1 dòng `Giọng mẫu:` trong thẻ. Test cũ đang khẳng định "giọng Bắc" (`tests/personaCore.test.cjs:14`, `tests/personaExpression.test.cjs:98`, `tests/audienceContext.test.cjs:83, 295`, `tests/lymOwnWorld.test.cjs:92` cấm chữ giọng Nam trong mẩu), sẽ phải đổi theo.
