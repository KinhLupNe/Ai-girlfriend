// Appraisal and safety for the owner's family and guests (stage 2.2L, design
// sections 22 and 23): the guest's line is appraised on the same model chain,
// and a guest in crisis gets the same help numbers as the owner.
const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../electron/services/guestCare.cjs');
const safety = require('../electron/services/safety.cjs');

test('trạng thái và tình huống của khách đúng danh sách thiết kế mục 22', () => {
  assert.deepEqual(g.GUEST_STATES, ['vui', 'binh_thuong', 'met', 'om_dau', 'buon', 'buc_boi', 'khung_hoang']);
  assert.deepEqual(g.GUEST_CUES, ['tam_biet', 'khen_em', 'che_anh', 'hoi_rieng_anh', 'cuoi_xin', 'moi_doi_xung_ho', 'khong_ung']);
});

test('đọc thẻ [khach:…]: trạng thái lạ thì null, tình huống lạ bị bỏ, thẻ của anh không tính', () => {
  assert.deepEqual(g.parseGuestAppraisal('[khach:om_dau|tam_biet]'), { state: 'om_dau', cues: ['tam_biet'] });
  assert.equal(g.parseGuestAppraisal('[khach:xyz|]'), null);
  assert.deepEqual(g.parseGuestAppraisal('[khach:met|tam_biet,bay_bong,tam_biet,cuoi_xin]'), { state: 'met', cues: ['tam_biet', 'cuoi_xin'] });
  assert.deepEqual(g.parseGuestAppraisal('Dạ. [khách: Buồn ]'), { state: 'buon', cues: [] });
  assert.equal(g.parseGuestAppraisal('[anh:buon|]'), null);
  assert.equal(g.parseGuestAppraisal(''), null);
  assert.equal(g.parseGuestAppraisal(null), null);
});

test('lời nhờ chấm câu của khách: nhãn đúng người nói, không có chữ "câu vừa rồi của anh", chỉ trả 1 dòng [khach:…]', () => {
  const msgs = g.buildGuestAppraisalMessages({
    text: 'dạo này bác đau lưng quá cháu ạ',
    personLabel: 'Bác – mẹ anh Minh',
    history: [
      { role: 'user', content: 'mẹ ơi đây là Lym', speaker: 'owner', present: ['owner', 'p1'] },
      { role: 'assistant', content: 'Dạ cháu chào bác ạ.' },
      { role: 'user', content: 'ừ chào cháu', speaker: 'p1', present: ['owner', 'p1'] },
      { role: 'user', content: '   ' }
    ]
  });
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, 'system');
  assert.equal(msgs[1].role, 'user');
  const all = msgs.map((m) => m.content).join('\n');
  assert.ok(all.includes('[Bác – mẹ anh Minh]: dạo này bác đau lưng quá cháu ạ'), all);
  assert.ok(all.includes('[Bác – mẹ anh Minh]: ừ chào cháu'), all);
  assert.ok(all.includes('[Anh]: mẹ ơi đây là Lym'), all);
  assert.ok(all.includes('[Em]: Dạ cháu chào bác ạ.'), all);
  assert.ok(!/câu vừa rồi của anh/i.test(all), all);
  assert.ok(msgs[0].content.includes('[khach:<trạng thái>|<tình huống>]'));
  for (const s of g.GUEST_STATES) assert.ok(msgs[0].content.includes(s), s);
  for (const c of g.GUEST_CUES) assert.ok(msgs[0].content.includes(c), c);
});

test('lời nhờ chấm câu: chỉ vài câu gần nhất, nhãn tuỳ chọn từ người gọi, thiếu nhãn thì "Khách"', () => {
  const history = Array.from({ length: 10 }, (_, i) => ({ role: 'user', content: `câu ${i}`, speaker: 'owner' }));
  const msgs = g.buildGuestAppraisalMessages({ text: 'chào cháu', history });
  const all = msgs.map((m) => m.content).join('\n');
  assert.ok(!all.includes('câu 5'), all);
  assert.ok(all.includes('câu 9'), all);
  assert.ok(all.includes('[Khách]: chào cháu'), all);
  const custom = g.buildGuestAppraisalMessages({
    text: 'ừ',
    personLabel: 'Bác',
    history: [{ role: 'user', content: 'con về rồi', speaker: 'owner' }],
    labelOf: () => 'Anh Minh'
  });
  assert.ok(custom[1].content.includes('[Anh Minh]: con về rồi'), custom[1].content);
});

test('appraiseGuestTurn: llmCaller ném lỗi → null, không ném ra ngoài', async () => {
  const res = await g.appraiseGuestTurn({
    cfg: {},
    text: 'bác mệt quá',
    personLabel: 'Bác',
    llmCaller: async () => {
      throw new Error('boom');
    }
  });
  assert.equal(res, null);
});

test('appraiseGuestTurn: model trả thẻ khách → { appraisal, model }; trả lỗi hay thẻ hỏng → null; câu trống không gọi model', async () => {
  let seen = null;
  const traces = [];
  const ok = await g.appraiseGuestTurn({
    cfg: {},
    text: 'dạo này bác đau lưng quá',
    personLabel: 'Bác – mẹ anh Minh',
    history: [],
    onTrace: (t) => {
      traces.push(t);
      throw new Error('trace window broke');
    },
    llmCaller: async (args) => {
      seen = args;
      return { ok: true, content: '[khach:om_dau|]', model: 'gemini-3.1-flash-lite' };
    }
  });
  assert.deepEqual(ok, { appraisal: { state: 'om_dau', cues: [] }, model: 'gemini-3.1-flash-lite' });
  assert.ok(seen.messages[1].content.includes('[Bác – mẹ anh Minh]: dạo này bác đau lưng quá'));
  assert.equal(traces.length, 1);
  assert.equal(traces[0].model, 'gemini-3.1-flash-lite');

  assert.equal(await g.appraiseGuestTurn({ text: 'x', llmCaller: async () => ({ ok: false, errors: ['429'] }) }), null);
  assert.equal(await g.appraiseGuestTurn({ text: 'x', llmCaller: async () => ({ ok: true, content: '[anh:vui|]' }) }), null);
  let called = false;
  assert.equal(
    await g.appraiseGuestTurn({
      text: '  ',
      llmCaller: async () => {
        called = true;
        return { ok: true, content: '[khach:vui|]' };
      }
    }),
    null
  );
  assert.equal(called, false);
});

test('guestCrisisBefore: giống detectCrisis, nói quá thường ngày không tính', () => {
  assert.equal(g.guestCrisisBefore('bác không muốn sống nữa'), true);
  assert.equal(g.guestCrisisBefore('nóng muốn chết'), false);
  assert.equal(g.guestCrisisBefore(''), false);
});

test('guestSafetyBlock: giữ xưng hô cháu–bác, hỏi có an toàn không, không xưng anh–em', () => {
  const block = g.guestSafetyBlock({ address: { self: 'cháu', other: 'bác' } });
  assert.ok(block.includes('cháu'), block);
  assert.ok(block.includes('bác'), block);
  assert.ok(block.includes('an toàn'), block);
  assert.ok(block.includes('màn hình'), block);
  assert.ok(!/\{(self|other|owner|name)\}/.test(block), block);
  assert.ok(!block.includes('Anh vừa nói'), block);
  assert.ok(!block.includes(safety.CRISIS_LINE || '§never§'), block);
  // Nothing about sleep, rest or screen time: those reminders are the owner's.
  assert.ok(!/đi ngủ|nghỉ mắt|vươn vai/.test(block), block);
});

test('guestSafetyBlock: thiếu xưng hô vẫn ra khối đầy đủ, không sót chỗ trống', () => {
  const block = g.guestSafetyBlock();
  assert.ok(block.includes('an toàn'), block);
  assert.ok(!/\{(self|other|owner|name)\}/.test(block), block);
  assert.ok(!/""/.test(block), block);
});

test('SUPPORT_CARD_ANYONE: "Không ai phải một mình", cùng số 115 và Ngày Mai như thẻ của anh, không xưng "anh"', () => {
  const card = g.SUPPORT_CARD_ANYONE;
  assert.equal(card, safety.SUPPORT_CARD_ANYONE);
  assert.equal(card.title, 'Không ai phải một mình');
  const all = [card.title, ...card.lines].join('\n');
  assert.ok(all.includes('115'), all);
  assert.ok(all.includes('096 306 1414'), all);
  assert.ok(!all.includes('Anh không một mình'), all);
  assert.ok(!/(^|[^\p{L}])anh([^\p{L}]|$)/iu.test(all), all);
  // Same numbers and hours text as the owner's card.
  const ngayMai = safety.SUPPORT_CARD.lines.find((l) => l.includes('096 306 1414'));
  const emergency = safety.SUPPORT_CARD.lines.find((l) => l.includes('115'));
  assert.ok(card.lines.includes(ngayMai));
  assert.ok(card.lines.includes(emergency));
});

test('ownerNoticeLine: báo anh một dòng, không chép câu nói của khách', () => {
  assert.equal(g.ownerNoticeLine('bác Lan'), 'Lúc nãy bác Lan có nói điều đáng lo, anh để ý hỏi han nhé');
  const line = g.ownerNoticeLine('bác Lan', 'bác không muốn sống nữa');
  assert.ok(!line.includes('không muốn sống'), line);
  assert.ok(g.ownerNoticeLine('').startsWith('Lúc nãy '));
  assert.ok(!g.ownerNoticeLine('').includes('  '));
});
