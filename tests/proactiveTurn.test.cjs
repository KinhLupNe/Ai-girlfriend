const test = require('node:test');
const assert = require('node:assert/strict');
const { proactiveTurnInput, isSilentReply } = require('../electron/services/llmService.cjs');
const busyCheck = require('../electron/services/busyCheck.cjs');
const { createProactiveStore } = require('../electron/services/proactiveStore.cjs');
const { emptyState, afterProactive } = require('../electron/services/proactiveService.cjs');
const { makeTempDir } = require('./helpers.cjs');

test('lượt chủ động: lịch sử ghi "(Em chủ động bắt chuyện)", model nhận khối chủ động kèm giờ', () => {
  const r = proactiveTurnInput({ isGreeting: true, proactive: { topics: [{ key: 'ep:e1', kind: 'episode', text: 'Anh đi phỏng vấn' }] } }, '15:00');
  assert.equal(r.savedUserText, '(Em chủ động bắt chuyện)');
  assert.match(r.userContent, /^\[15:00\] /);
  assert.match(r.userContent, /EM CHỦ ĐỘNG BẮT CHUYỆN/);
  assert.match(r.userContent, /Anh đi phỏng vấn/);
  assert.equal(proactiveTurnInput({ isGreeting: true }, '15:00'), null);
});

test('lượt chủ động: model trả [SILENT] là im', () => {
  assert.equal(isSilentReply('[SILENT]'), true);
  assert.equal(isSilentReply('  [silent] '), true);
  assert.equal(isSilentReply('Anh ơi, hôm qua phỏng vấn sao rồi?'), false);
  assert.equal(isSilentReply(''), true);
});

test('kiểm toàn màn hình: PowerShell lỗi hay hết giờ thì coi như không bận; "1" là toàn màn hình', async () => {
  const exec = (out, err = null) => (_cmd, _args, _opts, cb) => cb(err, out, '');
  assert.equal(await busyCheck.foregroundFullscreen({ execFileImpl: exec('1\r\n') }), true);
  assert.equal(await busyCheck.foregroundFullscreen({ execFileImpl: exec('0\r\n') }), false);
  assert.equal(await busyCheck.foregroundFullscreen({ execFileImpl: exec('', new Error('timeout')) }), false);
  assert.equal(await busyCheck.foregroundFullscreen({ execFileImpl: () => { throw new Error('no powershell'); } }), false);
});

test('kiểm toàn màn hình: bỏ qua cửa sổ của chính app (truyền pid vào script)', async () => {
  let script = '';
  await busyCheck.foregroundFullscreen({
    pid: 4242,
    execFileImpl: (_cmd, args, _opts, cb) => {
      script = args.join(' ');
      cb(null, '0', '');
    }
  });
  assert.match(script, /4242/);
});

test('kho trạng thái chủ động: đọc lần đầu là rỗng, ghi rồi đọc lại đúng', () => {
  const store = createProactiveStore({ dataDir: makeTempDir() });
  assert.deepEqual(store.read(), emptyState());
  const next = afterProactive(emptyState(), { nowTs: new Date(2026, 11, 8, 15).getTime(), topicKeys: ['ep:e1'] });
  store.write(next);
  assert.deepEqual(store.read(), next);
});

test('thử thật: model trả rỗng ở lượt chủ động thì Lym im, không nói câu mặc định "Hử? Em nghe đây"', () => {
  const { parseStreamingCompleteText, proactiveShouldStaySilent } = require('../electron/services/llmService.cjs');
  assert.equal(parseStreamingCompleteText('[emotion:happy] [anh:binh_thuong|]').empty, true);
  assert.equal(parseStreamingCompleteText('').empty, true);
  assert.equal(parseStreamingCompleteText('[emotion:happy] Anh ơi').empty, false);
  assert.equal(proactiveShouldStaySilent(parseStreamingCompleteText('[emotion:happy] [anh:vui|]')), true);
  assert.equal(proactiveShouldStaySilent(parseStreamingCompleteText('[emotion:neutral] [SILENT]')), true);
  assert.equal(proactiveShouldStaySilent(parseStreamingCompleteText('[emotion:happy] Hôm nay phỏng vấn sao rồi anh?')), false);
});

test('bổ sung 2–3: khối chủ động không còn bắt model chat ghi nhãn chấm câu; dặn 1–2 tin, mỗi tin một dòng', () => {
  const { buildProactiveBlock } = require('../electron/services/proactiveService.cjs');
  assert.doesNotMatch(buildProactiveBlock([]), /\[anh:/);
  assert.match(buildProactiveBlock([]), /mỗi tin một dòng/);
});

test('bổ sung 3: mỗi lần bắt chuyện một kiểu: lần 1 nối chuyện, lần 2 đổi chuyện hay hỏi cụ thể, lần 3 nhẹ nhàng rồi thôi', () => {
  const { buildProactiveBlock } = require('../electron/services/proactiveService.cjs');
  assert.match(buildProactiveBlock([], 'followup', { followUpIndex: 1 }), /Nối mạch/);
  assert.match(buildProactiveBlock([], 'followup', { followUpIndex: 2 }), /cụ thể/);
  assert.match(buildProactiveBlock([], 'followup', { followUpIndex: 3 }), /bận/);
  const { proactiveTurnInput } = require('../electron/services/llmService.cjs');
  const input = proactiveTurnInput({ isGreeting: true, proactive: { topics: [], mode: 'followup', followUpIndex: 3 } }, '15:00');
  assert.match(input.userContent, /bận/);
});

test('rà soát: anh nói trong lúc lượt chủ động đang chạy thì kết quả bị bỏ, không ghi trạng thái', () => {
  const { resultStillValid } = require('../electron/services/proactiveService.cjs');
  assert.equal(resultStillValid({ startedAt: 1000, lastUserTurnAt: 900 }), true);
  assert.equal(resultStillValid({ startedAt: 1000, lastUserTurnAt: 1500 }), false);
});

test('rà soát: lượt chủ động không được gọi công cụ (mở nhạc, mở web…)', () => {
  const { turnToolSchemas } = require('../electron/services/llmService.cjs');
  const cfg = { toolsEnabled: true };
  assert.ok(turnToolSchemas({ text: 'mở nhạc' }, cfg).length > 0);
  assert.deepEqual(turnToolSchemas({ isGreeting: true, proactive: { topics: [] } }, cfg), []);
});

test('rà soát: [SILENT] ở bất kỳ đâu trong lượt chủ động thì Lym im, không hiện chữ [SILENT]', () => {
  const { parseStreamingCompleteText, proactiveShouldStaySilent } = require('../electron/services/llmService.cjs');
  assert.equal(proactiveShouldStaySilent(parseStreamingCompleteText('[emotion:neutral] Thôi em không làm phiền [SILENT]')), true);
});

test('rà soát: cửa sổ phóng to (taskbar tự ẩn) không bị tính là toàn màn hình', async () => {
  let script = '';
  await busyCheck.foregroundFullscreen({ execFileImpl: (_c, args, _o, cb) => { script = args.join(' '); cb(null, '0', ''); } });
  assert.match(script, /IsZoomed/);
});

test('lượt chủ động theo kiểu: khối lời dặn đúng kiểu (nối mạch, bầu bạn, hẹn lại)', () => {
  const r = proactiveTurnInput({ isGreeting: true, proactive: { topics: [], mode: 'buddy' } }, '15:00');
  assert.match(r.userContent, /EM NGỒI CÙNG/);
  assert.match(proactiveTurnInput({ isGreeting: true, proactive: { topics: [], mode: 'callback' } }, '15:00').userContent, /HẸN/);
});
