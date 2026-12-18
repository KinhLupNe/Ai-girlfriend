// 2.3g: bài đo nhỏ "con mắt tự quyết" bằng Gemini Decision 1 thật.
// 24 câu tự viết (không lấy chat thật của anh): 12 câu nói về thứ trên màn hình
// mà không có chữ "màn hình", 12 câu tâm sự / trò chuyện vui.
// Tốn 24 lượt Decision 1 (hạn mức riêng 10.000/ngày), 0 lượt model chat.
// Chạy: node scripts/eval-screen-decision.cjs
const { loadConfig } = require('../electron/services/configStore.cjs');
const { decideAction, SCREEN_THRESHOLD } = require('../electron/services/decisionService.cjs');

const L = (text) => ({ role: 'user', content: text });
const A = (text) => ({ role: 'assistant', content: text });

const CASES = [
  // ---- có: nói về thứ anh đang xem ----
  { yes: true, text: 'em thấy em bé này xinh không' },
  { yes: true, text: 'em nghĩ bài viết này như nào' },
  { yes: true, text: 'đoạn code này sai chỗ nào vậy em' },
  { yes: true, text: 'cái áo kia hợp với anh không', history: [L('anh đang chọn đồ mua online'), A('ồ, anh mua gì thế')] },
  { yes: true, text: 'con mèo trong video buồn cười ghê', history: [L('haha'), A('anh cười gì đó')] },
  { yes: true, text: 'em đọc giúp anh tin nhắn này với' },
  { yes: true, text: 'ván này anh nên đi nước nào' },
  { yes: true, text: 'màu này với màu kia cái nào đẹp hơn' },
  { yes: true, text: 'em thấy cái logo anh vừa làm ổn chưa' },
  { yes: true, text: 'tấm ảnh này chụp ở đâu nhỉ' },
  { yes: true, text: 'ông này nói đúng không em' },
  { yes: true, text: 'sao nó báo đỏ lòm thế này', history: [L('anh đang build lại project'), A('cố lên anh')] },
  // ---- không: tâm sự, trò chuyện vui, hỏi han Lym ----
  { yes: false, text: 'anh nhớ em' },
  { yes: false, text: 'hôm nay anh mệt quá' },
  { yes: false, text: 'em ăn cơm chưa' },
  { yes: false, text: 'dạo này anh bận quá không nói chuyện với em được' },
  { yes: false, text: 'em thích mùa đông hay mùa hè hơn' },
  { yes: false, text: 'kể anh nghe chuyện gì vui đi' },
  { yes: false, text: 'sáng nay sếp mắng anh một trận' },
  { yes: false, text: 'em có giận anh không', history: [L('xin lỗi hôm qua anh về muộn'), A('hứ')] },
  { yes: false, text: 'cuối tuần này mình đi đâu chơi nhỉ' },
  { yes: false, text: 'anh vừa ăn phở xong, ngon lắm' },
  { yes: false, text: 'em nghĩ anh có nên đổi việc không' },
  { yes: false, text: 'chúc em ngủ ngon nha' }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const cfg = loadConfig();
  let hit = 0;
  let extra = 0;
  let nulls = 0;
  let row = 0;
  for (const c of CASES) {
    row += 1;
    const d = await decideAction({ cfg, history: c.history || [], userText: c.text, askScreen: true, onlyScreen: true, timeoutMs: 6000 });
    const s = d && d.screen;
    if (!s) {
      nulls += 1;
      console.log(`${String(row).padStart(2)} ${c.yes ? 'CÓ ' : 'KHÔNG'} | lỗi/không trả lời | ${c.text}`);
      if (nulls >= 3) {
        console.log('Dừng: Decision không trả lời 3 lần (có thể hết hạn mức hoặc lỗi key).');
        break;
      }
      continue;
    }
    if (c.yes && s.look) hit += 1;
    if (!c.yes && s.look) extra += 1;
    const ok = s.look === c.yes ? 'đúng' : 'SAI ';
    console.log(`${String(row).padStart(2)} ${c.yes ? 'CÓ ' : 'KHÔNG'} | p=${s.p.toFixed(2)} ${s.look ? 'xem    ' : 'không xem'} ${ok} | ${d.ms}ms | ${c.text}`);
    await sleep(400);
  }
  const yesN = CASES.filter((c) => c.yes).length;
  const noN = CASES.length - yesN;
  console.log(`\nNgưỡng ${SCREEN_THRESHOLD}. Bắt được ${hit}/${yesN} câu có (cần ≥ 11). Xem thừa ${extra}/${noN} câu không (cần ≤ 3). Lỗi ${nulls}.`);
  console.log(hit >= 11 && extra <= 3 && nulls === 0 ? 'ĐẠT' : 'CHƯA ĐẠT');
})();
