# 2.3l: Sơ đồ gia phả trong mục Người thân

> Trạng thái: ✅ **anh duyệt 19/12, code xong và đã merge vào `main` 19/12** (chưa push) ([báo cáo](../../bao-cao/2026-12-19-2.3l-so-do-gia-pha.md)). Anh đề xuất 19/12. Gộp thiết kế và kế hoạch vào một file cho gọn, như 2.3i.
> Nền: `main` ở `62622d0`. Nhánh làm: `feat/so-do-gia-pha`.

## Vì sao

Hiện tại muốn Lym hiểu "em họ, con của dì" thì anh phải làm ba thẻ riêng rồi nối từng bước bằng ô chọn "Là … của …": mẹ → dì → em họ. Thiếu người ở giữa là Lym không suy ra được. Cách này dễ nối sai: ví dụ chọn "Là em của anh" thì Lym hiểu thành em ruột. Anh cũng không nhìn được cả nhà một lượt.

Anh muốn vào mục Người thân là thấy **sơ đồ gia phả**:
- bấm để thêm người vào cây;
- bấm vào một người thì mở thẻ thông tin như Cài đặt hiện tại.

## Mục tiêu

1. Mở mục Người thân là thấy cây, với **"Anh"** ở giữa. Mỗi ô ghi tên, quan hệ với anh và **"Lym gọi: …"**, để anh biết ngay Lym hiểu đúng hay sai.
2. Bấm vào một ô thì hiện menu thêm người thân: **+ Bố, + Mẹ, + Anh/Chị, + Em, + Vợ/Chồng, + Con**. Quan hệ tự nối, không phải chọn "Là … của …".
3. Bấm **"Sửa thông tin"** thì mở thẻ người hiện tại trong một ngăn bên phải: tên, tên thật, giới tính, năm sinh, xưng hô, nhãn trí nhớ…
4. Thêm được **ô chưa đặt tên** cho người ở giữa mà anh chưa muốn khai. Ví dụ "dì (chưa đặt tên)" để nối được em họ.
5. Cây xếp đúng phong tục: mỗi đời một hàng, anh chị em xếp **lớn bên trái, bé bên phải**, vợ chồng đứng cạnh nhau, con nằm dưới bố mẹ.
6. Bạn bè, đồng nghiệp và người chưa nối vào cây nằm ở **dải riêng** dưới cây.

## Không làm

- **Không thêm thư viện.** Cây tự vẽ bằng SVG, tự xếp chỗ. Nhà có vài chục người là cùng, nên không cần thư viện xếp đồ thị.
- **Không đổi cách lưu** `people.json`. Cây chỉ đọc và ghi đúng các cạnh đang có: `parent_of`, `sibling_of` (có thứ tự lớn bé), `spouse_of`.
- Không đổi `kinGraph.cjs` (luật suy quan hệ, bảng xưng hô) và không đổi phần bộ não (cổng lọc, chế độ khách).
- **Không làm quan hệ kế, nuôi, ly hôn** trong phần thêm người. Đây là lỗi đã biết từ 2.2L phần 1, để sang giai đoạn 3 phần 2. Nếu dữ liệu đã có cạnh loại đó thì vẽ nét đứt cho đúng, nhưng không có nút tạo.
- Không kéo thả để đổi quan hệ. Kéo chỉ dùng để di chuyển cả khung nhìn.
- **Giữ nguyên danh sách thẻ hiện tại**, đặt sau nút chuyển "Sơ đồ / Danh sách", để còn dùng được nếu cây có lỗi.

## Tham khảo

Tìm hiểu ngày 19/12. README, tài liệu API và các bài viết dưới đây đều đã đọc được thật. Riêng trang trợ giúp của Ancestry và FamilySearch chặn truy cập, nên phần về hai trang này chỉ lấy từ đoạn trích kết quả tìm kiếm.

| Dự án | Lấy ý gì |
|---|---|
| [family-chart](https://github.com/donatso/family-chart) (MIT, cần D3) | Bấm "thêm người thân" thì quanh ô hiện các chỗ trống: cha, mẹ, vợ/chồng, con. Bấm một chỗ thì mở ô nhập người mới. Hàm `canAdd` ẩn mục không hợp lệ, ví dụ đã đủ cha mẹ thì ẩn "+ Bố". Có lựa chọn **"nối với người đã có"** bên cạnh "tạo mới", để không trùng người. Xoá quan hệ tách riêng khỏi xoá người |
| [dTree](https://github.com/ErikGartner/dTree) (MIT, D3 v4 cũ) | Mỗi cuộc hôn nhân là một **nút hôn nhân** nhỏ, ẩn, nằm giữa hai vợ chồng. Các con nối vào nút này, nên nhiều đời vợ chồng và con riêng biểu diễn tự nhiên |
| [Mẫu genogram của GoJS](https://gojs.net/latest/samples/genogram.html), [bài genogram của JointJS](https://www.jointjs.com/blog/build-genogram-with-automatic-directed-layout) | Khi xếp tầng, coi **vợ chồng là một khối** để hai người luôn đứng cạnh nhau. Đường xuống con đi từ **điểm giữa** hai vợ chồng. Anh chị em xếp theo tuổi. Con nuôi, con kế vẽ nét đứt. Người trung tâm được đánh dấu |
| Ancestry, FamilySearch | Thêm nhanh, mặc định là quan hệ ruột; loại quan hệ (ruột, kế, nuôi) sửa sau |
| [Bài của Mařík (2019)](https://www.scitepress.org/Papers/2019/73453/73453.pdf), [poster RECOMB 2000](https://recomb.org/recomb2000/Posters/pdf/96.pdf) | Tiêu chí xếp cây: vợ chồng kề nhau, anh chị em kề nhau, cha mẹ ở trên con, ít đường cắt nhất. Cách làm: chia tầng theo đời, rồi sắp thứ tự trong tầng (kéo về giữa) |
| Gia phả Việt ([VN Gia Phả Offline](https://sourceforge.net/projects/vngp/), app "Gia phả Việt") và nếp gia phả nói chung | Ghi **"Đời"** theo hàng. **Nội bên trái, ngoại bên phải.** Anh chị em xếp **lớn bên trái, bé bên phải**. Thứ tự lớn bé quyết định cả xưng hô (con của em mẹ là em họ), nên vị trí trong cây phải khớp với `sibling_of.order` |

**Thư viện:**
- family-chart rất gần nhu cầu nhưng kéo theo D3.
- dTree và Topola dùng D3 bản cũ, thiên về dữ liệu GEDCOM.
- GoJS và Balkan FamilyTree là hàng trả tiền.
- Với chừng 40 người thì phần xếp và vẽ tự viết chỉ khoảng 300–500 dòng.

→ Tự viết bằng SVG, không thêm thư viện, đúng quy tắc dự án.

## Thiết kế

### Bố cục

- Đầu mục Người thân có nút chuyển **Sơ đồ | Danh sách**, mặc định là Sơ đồ. Thẻ "Về anh" và "Gợi ý quan hệ chờ duyệt" giữ nguyên.
- Khung cây chiếm cả bề ngang mục, cao khoảng 460 px:
  - lăn chuột để phóng to hay thu nhỏ;
  - kéo nền để di chuyển;
  - nút **Vừa khung** đưa cả cây vào giữa;
  - nút **Mở to** cho khung cây phủ cả cửa sổ Cài đặt (cửa sổ 940×660, có thể phóng to). Bấm Esc để thu lại.
- **Ô người** (khoảng 150×64 px):
  - dòng 1: tên gọi;
  - dòng 2: quan hệ với anh ("mẹ", "em họ"…);
  - dòng 3: "Lym gọi: bác" (lấy từ `address.other` của người đó).
  - Nam viền xanh, nữ viền hồng, chưa rõ giới tính viền xám.
  - Người đã mất: ô nhạt màu, có chữ "đã mất".
  - Ô chưa đặt tên: viền đứt, ghi "(chưa đặt tên)".
  - Ô "Anh" nổi bật hơn các ô khác.
- **Đường nối:**
  - vợ chồng: đoạn ngang ngắn giữa hai ô;
  - con: nối từ giữa đoạn vợ chồng (hoặc từ ô bố/mẹ nếu chỉ có một người) xuống một thanh ngang, rồi rẽ xuống từng con;
  - anh chị em chỉ nối bằng cạnh `sibling_of`, không có bố mẹ trong cây: thanh ngang phía trên nhóm đó, không có đường đi lên;
  - cạnh kế, nuôi, đã ly hôn (nếu có): nét đứt;
  - gợi ý chờ duyệt (`tentative`): nét đứt mờ, có chữ "chờ duyệt". Đây là nền cho giai đoạn 3 phần 2, khi Lym tự ghi gợi ý.
- **Dải dưới cây:**
  - "Bạn bè, đồng nghiệp": người có cạnh `friend_of`, `colleague_of`…;
  - "Chưa nối vào cây": người không có cạnh họ hàng nào nối về anh, kể cả người chỉ có nhãn "dì" kiểu cũ (cạnh `other`). Bấm vào thì mở thẻ để anh nối.

### Thêm người thân từ một ô

Học cách của family-chart:
1. Bấm một ô thì ô đó sáng lên, quanh ô hiện các nút **"+"** bám đúng hướng:
   - trên: **Bố**, **Mẹ** (ẩn khi đã có);
   - trái: **Anh/Chị**;
   - phải: **Em**;
   - cạnh: **Vợ/Chồng**;
   - dưới: **Con**;
   - kèm nút **Sửa thông tin**.
2. Bấm một nút "+" thì ngăn bên phải mở ra với ô nhập ngắn:
   - **Tên gọi**: để trống thì thành ô chưa đặt tên.
   - **Giới tính**: tự điền theo mục đã chọn (Bố → nam, Mẹ → nữ). Với Anh/Chị, Em, Con thì chọn Nam hoặc Nữ.
   - Với **+ Con** khi người đó có vợ/chồng trong cây: ô đánh dấu **"Con chung với <tên vợ/chồng>"**, mặc định bật.
   - **"Hoặc chọn người đã có"**: danh sách người chưa nối vào cây. Chọn ở đây thì không tạo người mới mà chỉ nối, để không bị trùng người.
   - Dòng xem trước: **"Lym sẽ hiểu là: em họ của anh, Lym gọi: em"**, tính bằng `kinGraph` trên bản thử, trước khi lưu.
   - Bấm **Thêm**. Thêm xong, ngăn chuyển sang thẻ đầy đủ của người mới để anh điền tiếp nếu muốn.

Mỗi mục tạo ra các cạnh sau (X là ô vừa bấm, N là người mới):

| Mục | Cạnh tạo ra | Ẩn khi |
|---|---|---|
| + Bố / + Mẹ | `parent_of` N → X (`bio`). Nếu X đã có mẹ hoặc bố thì thêm `spouse_of` giữa N và người đó | X đã có bố (hoặc mẹ) ruột |
| + Anh/Chị | `sibling_of` N–X, `order: from_older`. Nếu X có bố mẹ trong cây thì thêm `parent_of` từ bố mẹ đó tới N | không |
| + Em | như trên, `order: from_younger` | không |
| + Vợ/Chồng | `spouse_of` N–X | X đã có vợ/chồng chưa ly hôn |
| + Con | `parent_of` X → N, kèm `parent_of` từ vợ/chồng nếu ô "con chung" bật | không |

Vì sao **anh chị em được nối cả hai đường**: nếu chỉ có `sibling_of` thì cây không biết vẽ người đó dưới bố mẹ nào; nếu chỉ có bố mẹ chung thì không biết ai lớn hơn khi chưa có năm sinh. `kinGraph` đọc thứ tự ở `sibling_of` trước, nên giữ cả hai không sai luật.

Thêm người là **một lần gọi**: IPC mới `people:add-relative`. Phía chính tạo người rồi kiểm từng cạnh bằng `validateEdge`. Có cạnh nào bị chặn (vòng tổ tiên, ba bố mẹ ruột…) thì **không lưu gì cả** và báo lỗi bằng câu sẵn có trong `RELATION_ERRORS`. Hiện tại "thêm người" và "nối quan hệ" là hai lần gọi, nên nối lỗi sẽ để lại một người lơ lửng.

### Ngăn sửa thông tin

- Bấm **"Sửa thông tin"** trong menu (hoặc bấm đúp vào ô) thì mở ngăn bên phải, rộng khoảng 420 px, chứa **đúng thẻ người hiện tại** (`buildPersonCard`).
- Mọi nút trong thẻ (Lưu, Xoá, "Là … của …", bỏ quan hệ…) chạy như cũ. Thẻ lưu xong thì cây vẽ lại.
- Bấm ô "Anh" thì ngăn mở thẻ "Về anh" (tên, chuyện được kể với người nhà, với ai cũng được).

### Cách xếp cây (tự viết, không thư viện)

Đặt trong `src/settings/familyTree.js`, chỉ gồm hàm thuần, test được bằng `node --test`. Thuật toán ghép từ các nguồn ở phần Tham khảo: chia tầng theo đời như Sugiyama, nút hôn nhân của dTree, tính bề rộng từ dưới lên kiểu Reingold–Tilford rút gọn. Với 40 người thì không cần làm đầy đủ Sugiyama.

1. **Đời**:
   - Đi từ "Anh" (đời 0) theo các cạnh họ hàng đã xác nhận. Bố mẹ là đời −1, con là +1, anh chị em và vợ chồng cùng đời.
   - Bỏ qua bạn bè, đồng nghiệp.
   - Gặp mâu thuẫn (một người ra hai đời khác nhau, chỉ có ở dữ liệu lạ) thì lấy đời gặp trước và ghi cảnh báo.
2. **Nút hôn nhân** (gọi là "gia đình"): mỗi cặp vợ chồng, hoặc mỗi cặp bố mẹ có con chung, là một gia đình `{ a, b?, children[] }`.
   - Con chỉ biết một bố hoặc mẹ thì thuộc gia đình một người.
   - Anh chị em chỉ nối nhau bằng `sibling_of`, không có bố mẹ trong cây, thì gom vào một gia đình ẩn, không vẽ đường lên.
3. **Thứ tự con trong gia đình**: cạnh `sibling_of.order` trước, rồi năm sinh, cuối cùng là thứ tự thêm vào. **Lớn bên trái.**
4. **Bề rộng, tính từ dưới lên**: bề rộng một gia đình = max(bề rộng cặp vợ chồng, tổng bề rộng các con + khoảng cách). Con nào có gia đình riêng thì lấy bề rộng gia đình đó.
5. **Hai nhánh trên "Anh"**: họ nội (gốc là bố) đặt bên trái, họ ngoại (gốc là mẹ) bên phải. Đường vợ chồng bố–mẹ nằm ở chỗ giáp hai nhánh.
   - Bố mẹ vẫn đứng đúng thứ tự lớn bé trong nhóm anh em của mình.
   - Thứ tự đó mang nghĩa (bác hay chú, dì), nên chấp nhận đường bố–mẹ có thể dài hơn chứ không đảo chỗ.
6. **Toạ độ, tính từ trên xuống**: y = (đời − đời nhỏ nhất) × khoảng cách hàng. Khối các con căn giữa dưới điểm giữa của cặp bố mẹ. Thiếu ông bà thì bố hoặc mẹ thành gốc.
7. **Dàn chỗ**: hai khối chồng lên nhau thì đẩy khối bên phải sang, chạy một hai vòng. Vợ chồng luôn liền nhau, nhóm anh em không bị chen ngang.
8. Lề trái ghi tên đời: "Đời ông bà", "Đời bố mẹ", "Đời anh", "Đời con"…
9. Trả về `{ nodes: [{ id, x, y, gen }], families: [...], links: [...], outside: [...], unlinked: [...], warnings: [...] }`. File giao diện chỉ việc vẽ.

## File sửa

| File | Sửa gì |
|---|---|
| `electron/services/peopleStore.cjs` | Thêm `addRelative({ person \| personId, edges })`: tạo người mới (hoặc dùng người đã có) và các cạnh trong một lần ghi, kiểm bằng `validateEdge`, lỗi thì không ghi. Thêm `previewRelative(...)`: chạy trên bản sao, không ghi, trả về quan hệ với anh và cặp xưng hô |
| `electron/main.cjs`, `electron/preload.cjs` | IPC `people:add-relative`, `people:preview-relative`; API `addPeopleRelative`, `previewPeopleRelative` (giao diện không nạp được `kinGraph.cjs`, nên phần xem trước phải chạy ở phía chính) |
| `src/settings/familyTree.js` (mới) | Hàm thuần: `relativeEdges` (mục → cạnh), `relativeMenu` (mục nào hiện, mục nào ẩn), `layoutTree`, `nodeLines` (chữ trong ô) |
| `src/settings/familyTreeView.js` (mới) | Vẽ SVG, phóng to/thu nhỏ, kéo, menu, ô nhập thêm người, ngăn bên phải |
| `src/settings/settings.js` | Nút chuyển Sơ đồ/Danh sách; gọi vẽ cây trong `renderPeople`; đưa `buildPersonCard` vào ngăn bên phải |
| `settings.html`, `src/settings/settings.css` | Khung cây, ngăn bên phải, kiểu ô và đường nối |
| `tests/peopleStore.test.cjs`, `tests/familyTree.test.cjs` (mới) | Test viết trước |

Dùng lại: `kinGraph` (qua `people:list`, đã trả về `relationToOwner`, `derived`, `suggested`), `buildPersonCard`, `RELATION_ERRORS`, `nameOf`, `edgeText`, `existingSiblingStep` trong `peopleView.js`.

## Task

Mỗi task viết test trước, chạy cho thấy hỏng rồi mới code, xong thì commit.

1. **Thêm người một lần và xem trước** (`peopleStore.addRelative`, `previewRelative`, IPC, preload).
   Test:
   - tạo người và cạnh cùng lúc;
   - cạnh lỗi (ba bố mẹ ruột, vòng tổ tiên) thì file không có người mới;
   - nối người đã có thì không tạo người;
   - người chưa đặt tên lưu được;
   - cạnh tạo ra có `source: owner_set`, `confidence: confirmed`;
   - xem trước không ghi file, và trả về "em họ / em" cho ca con của dì.
2. **Mục → cạnh** (`relativeEdges`, `relativeMenu`).
   Test:
   - "+ Mẹ" khi đã có bố thì tạo thêm vợ chồng; ẩn "+ Bố" khi đã có bố;
   - "+ Em" của mẹ ra dì: kiểm bằng `kinGraph.relationOf` với ô "dì" vừa thêm;
   - "+ Con" của dì ra **em họ** (đúng ca anh hỏi);
   - "+ Anh/Chị" của anh, có bố mẹ trong cây, ra anh ruột chứ không phải anh họ;
   - con chung và con riêng.
3. **Xếp cây** (`layoutTree`).
   Test:
   - đời đúng (ông bà −2, bố mẹ −1, anh 0, con +1);
   - anh chị em lớn bên trái;
   - vợ chồng liền nhau;
   - con nằm dưới khoảng giữa bố mẹ;
   - không có hai ô chồng lên nhau;
   - họ nội bên trái, họ ngoại bên phải;
   - bạn bè vào `outside`, người không nối vào `unlinked`;
   - dữ liệu lạ không làm lỗi;
   - cùng dữ liệu thì cùng kết quả;
   - cây 40 người xếp xong dưới 50 ms.
4. **Chữ trong ô** (`nodeLines`).
   Test: tên trống thì ra "(chưa đặt tên)"; dòng quan hệ; dòng "Lym gọi"; người đã mất; ô "Anh".
5. **Vẽ cây và thao tác** (`familyTreeView.js`, HTML, CSS): SVG, phóng to/thu nhỏ, kéo, Vừa khung, Mở to, menu, ô nhập thêm người.
   Kiểm bằng bản giả lập phục vụ `dist/` với `yuiismAPI` giả, như 2.3b.
6. **Ngăn sửa thông tin và nút chuyển Sơ đồ/Danh sách.** Kiểm như task 5.
7. **Rà soát cả nhánh** bằng một agent riêng, sửa lỗi kèm test.
8. **Tài liệu:**
   - báo cáo `docs/bao-cao/2026-12-xx-2.3l-so-do-gia-pha.md`;
   - `HUONG_DAN_TEST.md` mục 2.23;
   - cập nhật ROADMAP.

Không task nào gọi model, nên không tốn lượt Gemini.

## Quyết định chờ anh chốt

1. Mặc định mở **Sơ đồ** (danh sách thẻ cũ vẫn có ở nút chuyển). Hay anh muốn bỏ hẳn danh sách?
2. Thêm anh chị em thì **tự nối luôn với bố mẹ** của người được bấm (như bảng trên). Nếu muốn thêm anh chị em cùng cha khác mẹ thì để sau, cùng phần kế, nuôi.
3. Họ nội bên trái, họ ngoại bên phải. Trong mỗi nhánh, bố mẹ vẫn đứng đúng thứ tự lớn bé của họ, không đảo chỗ cho đường nối ngắn hơn.
4. **Ô chưa đặt tên** là một người bình thường có tên trống, không thêm trường mới vào `people.json`.
   - Khi nói tới người đó, Lym dùng vai: "dì", "bác gái".
   - Nếu người đó có mặt thì nhãn "Đang nói với" ghi tên thật, không có thì ghi vai ("dì"). (Lúc làm đổi từ "người này" sang vai, xem báo cáo.)
   - Có cách khác là cấm người chưa đặt tên được chọn làm người nghe, nhưng phải sửa thêm phần bộ não, nên em không chọn.
