const test = require('node:test');
const assert = require('node:assert/strict');
const { assembleChatContext, buildTurnMessages } = require('../electron/services/contextAssembler.cjs');

const NOW_INFO = { full: 'Thứ Ba, 08/12/2026 20:00', date: '08/12/2026', time: '20:00' };

function memory(over = {}) {
  return {
    shareLongTermMemory: true,
    facts: [
      { id: 'fa', text: 'Anh thích mèo', pinned: true, category: 'preference', importance: 3, updatedAt: 1 },
      { id: 'fb', text: 'Anh làm kỹ sư thang máy', pinned: false, category: 'profile', importance: 3, updatedAt: 1 }
    ],
    episodes: [
      { id: 'ea', summary: 'Anh kể về con mèo bị ốm', keywords: ['mèo'], ts: Date.now(), importance: 3 }
    ],
    recentMessages: [],
    ...over
  };
}

const SELF = {
  items: [
    { id: 'sa', kind: 'promise', text: 'Nhắc anh gọi mẹ', date: '2026-12-09', status: 'active', isToday: false, daysUntil: null },
    { id: 'sb', kind: 'anniversary', text: 'Ngày quen nhau', date: '2025-12-08', status: 'active', isToday: true, daysUntil: 0 }
  ],
  currentSelf: { text: 'Em đang vui vì anh hay kể chuyện về mèo.' }
};

function build(over = {}) {
  return assembleChatContext({
    cfg: {},
    memory: memory(over.memory),
    currentUserText: 'con mèo của anh hôm nay thế nào',
    nowInfo: NOW_INFO,
    selfMemory: over.selfMemory === undefined ? SELF : over.selfMemory,
    todayStr: '2026-12-08'
  });
}

test('prompt có khối quy tắc tạm biệt nguyên văn', () => {
  const { systemInstruction } = build();
  assert.ok(systemInstruction.includes('[QUY TẮC TẠM BIỆT & NHỚ NHUNG]'));
  assert.ok(systemInstruction.includes('KHÔNG níu kéo, KHÔNG hỏi thêm để giữ anh lại, KHÔNG làm anh thấy có lỗi vì rời đi.'));
  assert.ok(systemInstruction.includes('Chỉ nói nhớ anh khi anh QUAY LẠI sau một khoảng xa'));
  assert.ok(systemInstruction.includes('không bao giờ dỗi vì anh đi ngủ, đi làm, đi học hay gặp bạn bè'));
});

test('khối tạm biệt nằm trước định dạng streaming (Live cắt từ đó trở xuống)', () => {
  const { systemInstruction } = build();
  assert.ok(
    systemInstruction.indexOf('[QUY TẮC TẠM BIỆT & NHỚ NHUNG]') <
      systemInstruction.indexOf('[ĐỊNH DẠNG STREAMING BẮT BUỘC]')
  );
});

test('prompt có [BẢN THÂN EM - CỐ ĐỊNH] chứa prompt tính cách', () => {
  const { systemInstruction } = build();
  assert.ok(systemInstruction.startsWith('[BẢN THÂN EM - CỐ ĐỊNH]:'));
});

test('prompt có [EM HIỆN TẠI] khi currentSelf có chữ, không có khi rỗng', () => {
  assert.ok(build().systemInstruction.includes('[EM HIỆN TẠI]:\nEm đang vui vì anh hay kể chuyện về mèo.'));
  const empty = build({ selfMemory: { items: [], currentSelf: { text: '' } } }).systemInstruction;
  assert.ok(!empty.includes('[EM HIỆN TẠI]'));
});

test('prompt đánh dấu (HÔM NAY) cho kỷ niệm trùng ngày', () => {
  const { systemInstruction } = build();
  assert.ok(systemInstruction.includes('[KÝ ỨC CỦA EM]'));
  assert.match(systemInstruction, /Ngày quen nhau.*\(HÔM NAY\)|\(HÔM NAY\).*Ngày quen nhau/);
  assert.ok(systemInstruction.includes('Nhắc anh gọi mẹ'));
});

test('shareLongTermMemory=false → không có [KÝ ỨC CỦA EM]', () => {
  const out = build({ memory: { shareLongTermMemory: false } });
  assert.ok(!out.systemInstruction.includes('[KÝ ỨC CỦA EM]'));
  assert.deepEqual(out.stats.usedIds.selfIds, []);
});

test('stats.usedIds khớp đúng fact/episode/self đã chèn', () => {
  const { stats } = build();
  assert.deepEqual(stats.usedIds.factIds.sort(), ['fa', 'fb']);
  assert.deepEqual(stats.usedIds.episodeIds, ['ea']);
  assert.deepEqual(stats.usedIds.selfIds, ['sa', 'sb']);
});

test('dòng [memory:] chỉ còn là gợi ý', () => {
  const { systemInstruction } = build();
  assert.ok(systemInstruction.includes('[memory:gợi ý ngắn]'));
});

test('không truyền selfMemory vẫn chạy như cũ', () => {
  const out = assembleChatContext({ cfg: {}, memory: memory(), currentUserText: 'chào em', nowInfo: NOW_INFO });
  assert.ok(!out.systemInstruction.includes('[KÝ ỨC CỦA EM]'));
  assert.ok(out.systemInstruction.includes('[TRÍ NHỚ LÕI VỀ ANH]'));
});

test('Live: buildLiveSystemInstruction vẫn giữ quy tắc tạm biệt sau khi cắt phần streaming', () => {
  const { buildLiveSystemInstruction } = require('../electron/services/liveService.cjs');
  const text = buildLiveSystemInstruction({ cfg: {}, memory: memory(), selfMemory: SELF, todayStr: '2026-12-08' });
  assert.ok(text.includes('KHÔNG níu kéo'));
  assert.ok(text.includes('[KÝ ỨC CỦA EM]'));
  assert.ok(!text.includes('[ĐỊNH DẠNG STREAMING BẮT BUỘC]'));
});

test('buildTurnMessages: system → lịch sử → câu của anh', () => {
  const out = buildTurnMessages({
    systemInstruction: 'SYS',
    historyMessages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }],
    userContent: '[10:00] chào em'
  });
  assert.deepEqual(out.map((m) => m.role), ['system', 'user', 'assistant', 'user']);
  assert.equal(out[0].content, 'SYS');
  assert.equal(out[3].content, '[10:00] chào em');
});

test('buildTurnMessages: thẻ nhắc vai đứng trước câu của anh (chuỗi)', () => {
  const out = buildTurnMessages({
    systemInstruction: 'SYS',
    historyMessages: [{ role: 'user', content: '[09:00] hôm qua' }],
    userContent: '[10:00] chào em',
    personaCard: 'CARD'
  });
  assert.ok(out[2].content.startsWith('CARD\n\n[10:00] chào em'));
  assert.equal(out[1].content, '[09:00] hôm qua', 'lịch sử không bị chèn thẻ');
});

test('buildTurnMessages: tin có ảnh → thẻ là phần text đầu, ảnh giữ nguyên', () => {
  const img = { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } };
  const out = buildTurnMessages({
    systemInstruction: 'SYS',
    historyMessages: [],
    userContent: [{ type: 'text', text: 'x' }, img],
    personaCard: 'CARD'
  });
  const last = out[out.length - 1].content;
  assert.equal(last.length, 3);
  assert.deepEqual(last[0], { type: 'text', text: 'CARD' });
  assert.deepEqual(last[2], img);
});

test('buildTurnMessages: thẻ rỗng thì giữ nguyên', () => {
  const out = buildTurnMessages({ systemInstruction: 'S', historyMessages: [], userContent: 'u', personaCard: '' });
  assert.equal(out[1].content, 'u');
});

test('expressionBlock nằm sau moodBlock trong system instruction', () => {
  const { systemInstruction } = assembleChatContext({
    cfg: { personality: 'tsundere' },
    memory: memory(),
    currentUserText: 'chào',
    moodBlock: 'MOODBLOCK',
    expressionBlock: 'EXPRBLOCK',
    nowInfo: NOW_INFO
  });
  assert.ok(systemInstruction.includes('EXPRBLOCK'));
  assert.ok(systemInstruction.indexOf('EXPRBLOCK') > systemInstruction.indexOf('MOODBLOCK'));
});

test('coreBlock nằm ngay sau prompt preset, trong khối cố định', () => {
  const { systemInstruction } = assembleChatContext({ cfg: { personality: 'sweet' }, coreBlock: 'Giọng: thử' });
  const i = systemInstruction.indexOf('[BẢN THÂN EM - CỐ ĐỊNH]');
  const j = systemInstruction.indexOf('Giọng: thử');
  const k = systemInstruction.indexOf('[THỜI GIAN HIỆN TẠI]');
  assert.ok(i >= 0 && i < j && j < k);
});

test('buildTurnMessages: dòng tình huống rồi thẻ nhắc vai rồi câu của anh; chạy cả với ảnh', () => {
  const text = buildTurnMessages({ systemInstruction: 's', userContent: 'câu anh', personaCard: 'THẺ', situationBlock: 'TÌNH HUỐNG' });
  assert.equal(text.at(-1).content, 'TÌNH HUỐNG\n\nTHẺ\n\ncâu anh');
  const img = buildTurnMessages({ systemInstruction: 's', userContent: [{ type: 'text', text: 'câu anh' }, { type: 'image_url', image_url: { url: 'data:x' } }], personaCard: 'THẺ', situationBlock: 'TÌNH HUỐNG' });
  assert.deepEqual(img.at(-1).content.slice(0, 3).map((p) => p.text), ['TÌNH HUỐNG', 'THẺ', 'câu anh']);
  assert.equal(img.at(-1).content[3].type, 'image_url');
});

test('khối an toàn đứng trước dòng tình huống và thẻ nhắc vai (chuỗi và mảng có ảnh)', () => {
  const text = buildTurnMessages({ systemInstruction: 's', userContent: 'câu anh', personaCard: 'THẺ', situationBlock: 'TÌNH HUỐNG', safetyBlock: 'AN TOÀN' });
  assert.equal(text.at(-1).content, 'AN TOÀN\n\nTÌNH HUỐNG\n\nTHẺ\n\ncâu anh');
  const img = buildTurnMessages({ systemInstruction: 's', userContent: [{ type: 'text', text: 'câu anh' }], personaCard: 'THẺ', safetyBlock: 'AN TOÀN' });
  assert.deepEqual(img.at(-1).content.map((p) => p.text), ['AN TOÀN', 'THẺ', 'câu anh']);
});

test('nhận định đã duyệt vào prompt trong khối riêng; không có thì không có khối', () => {
  const nowInfo = { time: '15:00', date: '2026-12-08' };
  const withR = assembleChatContext({ cfg: { personality: 'sweet' }, memory: {}, nowInfo, reflections: ['Anh hay gọi em là Mèo lúc em dỗi'] });
  assert.match(withR.systemInstruction, /\[EM NGẪM VỀ HAI ĐỨA/);
  assert.match(withR.systemInstruction, /- Anh hay gọi em là Mèo lúc em dỗi/);
  const none = assembleChatContext({ cfg: { personality: 'sweet' }, memory: {}, nowInfo });
  assert.doesNotMatch(none.systemInstruction, /EM NGẪM VỀ HAI ĐỨA/);
});

test('rà soát: đoạn chat tắt chia sẻ trí nhớ thì không có khối nhận định', () => {
  const nowInfo = { time: '15:00', date: '2026-12-08' };
  const priv = assembleChatContext({ cfg: { personality: 'sweet' }, memory: { shareLongTermMemory: false }, nowInfo, reflections: ['X'] });
  assert.doesNotMatch(priv.systemInstruction, /EM NGẪM VỀ HAI ĐỨA/);
});
