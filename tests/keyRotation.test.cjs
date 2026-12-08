// 2.3d: a list of Gemini keys; when the key in use runs out (429) or is bad
// (401/403), switch to the next one and keep it until it fails in turn.
const test = require('node:test');
const assert = require('node:assert/strict');
const kr = require('../electron/services/keyRotation.cjs');

const K1 = 'AIzaKEY-ONE-aaaa1111';
const K2 = 'AIzaKEY-TWO-bbbb2222';
const K3 = 'AIzaKEY-THREE-cccc3333';

function rig({ list = [K1, K2, K3], active = K1 } = {}) {
  let cfg = { llmApiKey: active, llmApiKeys: list };
  let t = 1_000_000;
  const events = [];
  let resets = 0;
  const rot = kr.createKeyRotator({
    loadConfig: () => ({ ...cfg }),
    saveConfig: (next) => {
      cfg = { ...next };
    },
    now: () => t,
    resetRouter: () => (resets += 1),
    onRotated: (e) => events.push(e)
  });
  return { rot, events, get cfg() { return cfg; }, get resets() { return resets; }, tick: (ms) => (t += ms) };
}

test('đổi key khi hết lượt (429) hay key sai/bị khoá (401, 403); không đổi khi Google quá tải hay mất mạng', () => {
  assert.equal(kr.shouldRotate('LLM HTTP 429: RESOURCE_EXHAUSTED quota exceeded'), true);
  assert.equal(kr.shouldRotate('HTTP 401: API key not valid'), true);
  assert.equal(kr.shouldRotate('HTTP 403 PERMISSION_DENIED'), true);
  assert.equal(kr.shouldRotate('LLM HTTP 503: high demand'), false);
  assert.equal(kr.shouldRotate('LLM gemini-3.5-flash-lite không phản hồi sau 8s'), false);
  assert.equal(kr.shouldRotate('fetch failed ENOTFOUND'), false);
});

test('danh sách key: bỏ dòng trống và key trùng; key đang dùng mà chưa có thì đứng đầu', () => {
  assert.deepEqual(kr.normalizeKeyList([K2, ` ${K3} `, K2, ''], K1), [K1, K2, K3]);
  assert.deepEqual(kr.normalizeKeyList([K1, K2], K2), [K1, K2]);
  assert.equal(kr.maskKey(K2), '…2222');
});

test('key đang dùng lỗi: chuyển sang key kế và ghi cứng; xoá trạng thái nghỉ của model; báo chỉ có 4 ký tự cuối', () => {
  const r = rig();
  const res = r.rot.rotate({ failedKey: K1, reason: 'HTTP 429 quota' });
  assert.equal(res.rotated, true);
  assert.equal(r.cfg.llmApiKey, K2);
  assert.equal(res.index, 2);
  assert.equal(r.resets, 1);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0].to, '…2222');
  const said = JSON.stringify(r.events);
  assert.ok(!said.includes(K1) && !said.includes(K2), 'không lộ cả key');
});

test('hai yêu cầu cùng lỗi một key: chỉ đổi một lần', () => {
  const r = rig();
  r.rot.rotate({ failedKey: K1, reason: '429' });
  const again = r.rot.rotate({ failedKey: K1, reason: '429' });
  assert.equal(again.rotated, false);
  assert.equal(again.reason, 'not_active');
  assert.equal(r.cfg.llmApiKey, K2);
});

test('hết danh sách thì quay về key đầu; cả danh sách lỗi trong 10 phút thì dừng đổi, sau 10 phút lại đổi được', () => {
  const r = rig();
  r.rot.rotate({ failedKey: K1, reason: '429' });
  r.rot.rotate({ failedKey: K2, reason: '429' });
  assert.equal(r.cfg.llmApiKey, K3);
  const stuck = r.rot.rotate({ failedKey: K3, reason: '429' });
  assert.equal(stuck.rotated, false);
  assert.equal(stuck.reason, 'all_failed');
  assert.equal(r.cfg.llmApiKey, K3);
  r.tick(10 * 60 * 1000 + 1);
  const back = r.rot.rotate({ failedKey: K3, reason: '429' });
  assert.equal(back.rotated, true);
  assert.equal(r.cfg.llmApiKey, K1);
});

test('chỉ có một key: không đổi gì', () => {
  const r = rig({ list: [K1], active: K1 });
  assert.equal(r.rot.rotate({ failedKey: K1, reason: '429' }).reason, 'single');
  assert.equal(r.cfg.llmApiKey, K1);
});

test('báo lỗi từ chỗ gọi model: lỗi không phải của key thì bỏ qua, lỗi của key thì đổi', () => {
  const r = rig();
  assert.equal(r.rot.noteKeyError('LLM HTTP 503 overloaded', K1).rotated, false);
  assert.equal(r.cfg.llmApiKey, K1);
  assert.equal(r.rot.noteKeyError('LLM HTTP 429 RESOURCE_EXHAUSTED', K1).rotated, true);
  assert.equal(r.cfg.llmApiKey, K2);
});

test('cài đặt: danh sách key được chuẩn hoá, key đang dùng luôn có trong danh sách', () => {
  const { normalizeConfig } = require('../electron/services/configStore.cjs');
  const cfg = normalizeConfig({ llmApiKey: K1, llmApiKeys: [K2, K2, '', ` ${K3}`] });
  assert.deepEqual(cfg.llmApiKeys, [K1, K2, K3]);
  assert.deepEqual(normalizeConfig({}).llmApiKeys, []);
});

test('Cài đặt hiện "Đang dùng key số N (…abcd)"', () => {
  assert.equal(kr.activeKeyLabel({ llmApiKey: K2, llmApiKeys: [K1, K2, K3] }), 'Đang dùng key số 2/3 (…2222)');
  assert.equal(kr.activeKeyLabel({ llmApiKey: K1, llmApiKeys: [K1] }), 'Đang dùng key số 1/1 (…1111)');
});
