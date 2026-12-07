const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeStore } = require('./helpers.cjs');

function profileFile(dataDir, charId) {
  return path.join(dataDir, 'characters', charId, 'profile.json');
}

test('profile cũ thiếu trường mới → mặc định theo preset, lịch sử rỗng', () => {
  const { store, dataDir, cfg, charId } = makeStore();
  const file = profileFile(dataDir, charId);
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  delete raw.expressionOpenness;
  delete raw.expressionTeasing;
  delete raw.personaHistory;
  raw.personality = 'tsundere';
  fs.writeFileSync(file, JSON.stringify(raw));
  const ch = store.getCharacter(charId, cfg);
  assert.equal(ch.expressionOpenness, 30);
  assert.equal(ch.expressionTeasing, 70);
  assert.deepEqual(ch.personaHistory, []);
});

test('đổi thanh trượt → lưu bản cũ vào lịch sử', () => {
  const { store, cfg, charId } = makeStore();
  store.updateCharacter(charId, { personality: 'tsundere' }, cfg);
  const before = store.getCharacter(charId, cfg).personaHistory.length;
  const res = store.updateCharacter(charId, { expressionTeasing: 90 }, cfg);
  assert.equal(res.ok, true);
  assert.equal(res.character.expressionTeasing, 90);
  assert.equal(res.character.personaHistory.length, before + 1);
  assert.equal(res.character.personaHistory[0].expressionTeasing, 70);
  assert.ok(res.character.personaHistory[0].id);
  assert.ok(res.character.personaHistory[0].savedAt > 0);
});

test('chỉ đổi avatar thì không sinh bản lịch sử', () => {
  const { store, cfg, charId } = makeStore();
  const before = store.getCharacter(charId, cfg).personaHistory.length;
  const res = store.updateCharacter(charId, { avatar: 'data:image/png;base64,AAA' }, cfg);
  assert.equal(res.character.personaHistory.length, before);
});

test('lịch sử giữ tối đa 10 bản, mới nhất đứng đầu', () => {
  const { store, cfg, charId } = makeStore();
  for (let i = 0; i < 12; i += 1) {
    store.updateCharacter(charId, { systemPrompt: `Prompt số ${i}` }, cfg);
  }
  const hist = store.getCharacter(charId, cfg).personaHistory;
  assert.equal(hist.length, 10);
  assert.equal(hist[0].systemPrompt, 'Prompt số 10');
});

test('khôi phục một bản → giá trị quay về, bản hiện tại được lưu lại', () => {
  const { store, cfg, charId } = makeStore();
  store.updateCharacter(charId, { personality: 'tsundere' }, cfg);
  store.updateCharacter(charId, { expressionTeasing: 90 }, cfg);
  const target = store.getCharacter(charId, cfg).personaHistory[0];
  const res = store.restorePersonaVersion(charId, target.id, cfg);
  assert.equal(res.ok, true);
  assert.equal(res.character.expressionTeasing, 70);
  assert.equal(res.character.personaHistory[0].expressionTeasing, 90);
});

test('khôi phục id không có → ok:false, profile không đổi', () => {
  const { store, cfg, charId } = makeStore();
  store.updateCharacter(charId, { expressionTeasing: 55 }, cfg);
  const before = store.getCharacter(charId, cfg);
  const res = store.restorePersonaVersion(charId, 'khong-co', cfg);
  assert.equal(res.ok, false);
  const after = store.getCharacter(charId, cfg);
  assert.equal(after.expressionTeasing, 55);
  assert.equal(after.personaHistory.length, before.personaHistory.length);
});

test('thanh trượt ngoài khoảng bị kẹp về 0–100', () => {
  const { store, cfg, charId } = makeStore();
  const res = store.updateCharacter(charId, { expressionOpenness: 500, expressionTeasing: -3 }, cfg);
  assert.equal(res.character.expressionOpenness, 100);
  assert.equal(res.character.expressionTeasing, 0);
});
