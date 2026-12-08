// Anh muốn (09/12/2026): thấy Lym dùng công cụ nào (cửa sổ luồng và khung chat),
// thấy ký ức thêm/sửa/xóa gì, và cử chỉ nhân vật không bắt chờ thêm một vòng model.
const test = require('node:test');
const assert = require('node:assert/strict');
const tt = require('../electron/services/turnTrace.cjs');
const { makeStore } = require('./helpers.cjs');

test('diễn biến ghi từng lần gọi công cụ, chỉ tên việc (không có nội dung như câu nhắn hay lệnh)', () => {
  assert.equal(tt.toolLabel('youtube_action'), 'YouTube');
  assert.equal(tt.toolLabel('vrm_action'), 'cử chỉ nhân vật');
  assert.equal(tt.toolActionOf('{"action":"play","query":"nhạc piano"}'), 'play');
  assert.equal(tt.toolActionOf('{"action":"gửi cho mẹ câu này"}'), '');
  assert.equal(tt.toolActionOf('không phải json'), '');
  assert.equal(tt.attemptLine({ type: 'tool_start', name: 'youtube_action', action: 'play' }), 'gọi công cụ YouTube (play)');
  assert.equal(tt.attemptLine({ type: 'tool_start', name: 'run_powershell' }), 'gọi công cụ PowerShell');
  assert.equal(tt.attemptLine({ type: 'tool_end', name: 'youtube_action', ok: true, ms: 800 }), 'YouTube xong sau 0.8s');
  assert.equal(tt.attemptLine({ type: 'tool_end', name: 'facebook_action', ok: false, ms: 2100 }), 'Facebook lỗi sau 2.1s');
});

test('khung chat: dòng nhỏ "Lym đã dùng" cho công cụ làm việc thật; cử chỉ nhân vật thì không', async () => {
  const { toolNoteText } = await import('../src/chat/toolNotes.js');
  assert.equal(toolNoteText(['vrm_action', 'youtube_action', 'youtube_action']), '🔧 Lym đã dùng: YouTube');
  assert.equal(toolNoteText(['web_search', 'read_webpage']), '🔧 Lym đã dùng: tìm web, đọc trang web');
  assert.equal(toolNoteText(['vrm_action']), '');
  assert.equal(toolNoteText(undefined), '');
});

test('lưu tin: câu trả lời của Lym giữ danh sách công cụ đã dùng để khung chat vẽ lại', () => {
  const ctx = makeStore();
  const convId = ctx.store.getCharacterMemoryView(ctx.charId, null, ctx.cfg).conversationId;
  ctx.store.appendConversationMessages(
    [
      { role: 'user', content: 'bật nhạc đi', time: '10:00', date: '2026-12-09' },
      { role: 'assistant', content: 'Em mở rồi nè', time: '10:00', date: '2026-12-09', tools: ['youtube_action'] }
    ],
    ctx.charId,
    convId,
    ctx.cfg
  );
  const msgs = ctx.store.getCharacterMemoryView(ctx.charId, convId, ctx.cfg).recentMessages;
  assert.deepEqual(msgs.at(-1).tools, ['youtube_action']);
  assert.equal(msgs.at(-2).tools, undefined);
});

test('Lym ghi nhớ: dòng tóm tắt đếm thêm/sửa/xóa (không có chữ), chi tiết ghi rõ từng mục', () => {
  const changes = [
    { target: 'user', op: 'ADD', text: 'Anh thích piano', oldText: '' },
    { target: 'user', op: 'UPDATE', text: 'Anh làm ở Hà Nội', oldText: 'Anh làm ở Huế' },
    { target: 'self', op: 'DELETE', text: '', oldText: 'Em hứa kể chuyện' }
  ];
  assert.equal(tt.memorySummary(changes), 'về anh: thêm 1, sửa 1, xóa 0 · của em: thêm 0, sửa 0, xóa 1');
  assert.deepEqual(tt.memoryChangeLines(changes), [
    'THÊM (về anh): Anh thích piano',
    'SỬA (về anh): Anh làm ở Huế → Anh làm ở Hà Nội',
    'XÓA (của em): Em hứa kể chuyện'
  ]);
  assert.equal(tt.memorySummary([]), 'không có gì mới');
});

test('cửa sổ luồng có lượt "Lym ghi nhớ": trích ký ức, nén tin cũ, tự ngẫm; lượt chat không có các khối này', async () => {
  const { stagesFor } = await import('../src/trace/traceView.js');
  assert.deepEqual(stagesFor('memory').map((s) => [s.id, s.label]), [
    ['mem_extract', 'trích ký ức'],
    ['mem_consolidate', 'nén tin cũ'],
    ['mem_reflect', 'tự ngẫm']
  ]);
  assert.ok(!stagesFor('chat').some((s) => s.id.startsWith('mem_')));
  assert.ok(tt.STAGES.some((s) => s.id === 'mem_extract'));
});

test('cử chỉ nhân vật kèm sẵn chữ thì không gọi model thêm vòng nữa; có công cụ làm việc thật hay chưa có chữ thì vẫn gọi', () => {
  const { canSkipFollowUpRound } = require('../electron/services/llmService.cjs');
  const vrm = { function: { name: 'vrm_action' } };
  const yt = { function: { name: 'youtube_action' } };
  assert.equal(canSkipFollowUpRound([vrm], '[emotion:happy] Dạ em đây'), true);
  assert.equal(canSkipFollowUpRound([vrm, yt], '[emotion:happy] Dạ'), false);
  assert.equal(canSkipFollowUpRound([vrm], ''), false);
  assert.equal(canSkipFollowUpRound([vrm], '[emotion:happy]'), false);
});
