const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MACHINE_KEYS,
  buildShareFile,
  applyShareFile,
  summarizeShareFile,
  characterFromShare
} = require('../electron/services/configShare.cjs');

const cfg = {
  llmApiKey: 'KEY-CHAT',
  llmApiKeys: ['KEY-A', 'KEY-B'],
  llmModel: 'gemini-3.5-flash-lite',
  minimaxApiKey: 'KEY-MM',
  fishApiKey: '',
  liveApiKey: 'KEY-LIVE',
  sttApiKey: 'KEY-STT',
  ttsProvider: 'fish',
  defaultVrmPath: 'D:\\may-anh\\lym.vrm',
  micDeviceId: 'mic-anh',
  visionSourceId: 'screen:1',
  windowWidth: 420,
  activeCharacterId: 'char_anh',
  operaBridgeToken: 'ma-ghep-noi'
};

const profile = {
  id: 'char_anh',
  name: 'Lym',
  personality: 'sweet',
  systemPrompt: 'em là Lym',
  vrmPath: 'D:\\may-anh\\lym.vrm',
  avatar: 'D:\\may-anh\\avatar.png',
  activeConversationId: 'conv_1',
  personaHistory: [{ at: 1 }],
  createdAt: 123,
  fishVoiceId: 'giong-1',
  expressionOpenness: 60
};

test('file xuất có API key, bỏ khoá chỉ đúng trên máy anh', () => {
  const f = buildShareFile(cfg, profile, 1000);
  assert.equal(f.format, 'yuiism-share');
  assert.equal(f.version, 1);
  assert.equal(f.config.llmApiKey, 'KEY-CHAT');
  assert.deepEqual(f.config.llmApiKeys, ['KEY-A', 'KEY-B']);
  assert.equal(f.config.minimaxApiKey, 'KEY-MM');
  for (const k of MACHINE_KEYS) assert.equal(k in f.config, false, k);
});

test('nhân vật trong file chỉ có tính cách và giọng, không có đường dẫn máy hay lịch sử', () => {
  const f = buildShareFile(cfg, profile, 1000);
  assert.equal(f.character.name, 'Lym');
  assert.equal(f.character.systemPrompt, 'em là Lym');
  assert.equal(f.character.fishVoiceId, 'giong-1');
  for (const k of ['id', 'vrmPath', 'activeConversationId', 'personaHistory', 'createdAt', 'avatar']) {
    assert.equal(k in f.character, false, k);
  }
});

test('avatar dạng ảnh nhúng (data:) thì được giữ', () => {
  const f = buildShareFile(cfg, { ...profile, avatar: 'data:image/png;base64,AAAA' }, 1000);
  assert.equal(f.character.avatar, 'data:image/png;base64,AAAA');
});

test('không có trường ký ức nào lọt vào file', () => {
  const f = buildShareFile(
    { ...cfg, memory: { facts: [1] } },
    { ...profile, memory: { facts: [1] }, insights: [1], selfMemory: [1] },
    1000
  );
  const text = JSON.stringify(f);
  for (const w of ['"memory"', '"insights"', '"selfMemory"', '"facts"']) assert.equal(text.includes(w), false, w);
});

test('nhập vào thì giữ khoá máy của người nhận, nhận phần còn lại', () => {
  const f = buildShareFile(cfg, profile, 1000);
  const mine = { llmApiKey: 'KEY-CU', defaultVrmPath: 'C:\\nguoi-nhan\\a.vrm', micDeviceId: 'mic-ban', activeCharacterId: 'char_ban' };
  const out = applyShareFile(mine, f);
  assert.equal(out.llmApiKey, 'KEY-CHAT');
  assert.equal(out.defaultVrmPath, 'C:\\nguoi-nhan\\a.vrm');
  assert.equal(out.micDeviceId, 'mic-ban');
  assert.equal(out.activeCharacterId, 'char_ban');
  assert.equal(out.operaBridgeToken, undefined);
});

test('file lạ, sai phiên bản hay hỏng thì báo lỗi dễ hiểu', () => {
  assert.throws(() => applyShareFile({}, null), /không phải file cấu hình Lym/);
  assert.throws(() => applyShareFile({}, { format: 'khac', version: 1, config: {} }), /không phải file cấu hình Lym/);
  assert.throws(() => applyShareFile({}, { format: 'yuiism-share', version: 99, config: {} }), /phiên bản/);
  assert.throws(() => applyShareFile({}, { format: 'yuiism-share', version: 1, config: 'x' }), /hỏng/);
});

test('file config.json kiểu cũ vẫn nhập được, bỏ khoá máy', () => {
  const out = applyShareFile({ defaultVrmPath: 'C:\\x.vrm' }, { ...cfg });
  assert.equal(out.llmApiKey, 'KEY-CHAT');
  assert.equal(out.defaultVrmPath, 'C:\\x.vrm');
  assert.equal(out.micDeviceId, undefined);
});

test('tóm tắt chỉ nêu tên dịch vụ có key, không lộ key', () => {
  const s = summarizeShareFile(buildShareFile(cfg, profile, 1000));
  assert.equal(s.characterName, 'Lym');
  assert.equal(s.chatModel, 'gemini-3.5-flash-lite');
  assert.ok(s.keys.includes('Gemini (chat)'));
  assert.ok(s.keys.includes('MiniMax'));
  assert.ok(!s.keys.includes('Fish Audio'));
  assert.equal(JSON.stringify(s).includes('KEY-'), false);
});

test('characterFromShare trả hồ sơ để tạo nhân vật mới, file không có nhân vật thì trả null', () => {
  const f = buildShareFile(cfg, profile, 1000);
  const c = characterFromShare(f);
  assert.equal(c.name, 'Lym');
  assert.equal(c.systemPrompt, 'em là Lym');
  assert.equal('id' in c, false);
  assert.equal(characterFromShare({ format: 'yuiism-share', version: 1, config: {} }), null);
});

test('rà soát: công tắc an toàn, giờ ghim, phím tắt, thành phố luôn giữ của người nhận', () => {
  const sender = {
    ...cfg,
    toolsShellEnabled: true,
    toolsShellConfirm: false,
    toolsShellSafeGuard: false,
    operaConfirmSendAndCall: false,
    toolsOperaExtEnabled: true,
    weatherCity: 'Thành phố người gửi',
    micGlobalHotkey: 'Alt+X',
    alwaysOnTop: false,
    corner: 'right'
  };
  const f = buildShareFile(sender, profile, 1000);
  for (const k of ['toolsShellEnabled', 'toolsShellConfirm', 'toolsShellSafeGuard', 'operaConfirmSendAndCall', 'toolsOperaExtEnabled', 'weatherCity', 'micGlobalHotkey', 'alwaysOnTop', 'corner']) {
    assert.equal(k in f.config, false, k);
  }
  const mine = { toolsShellEnabled: false, toolsShellConfirm: true, toolsShellSafeGuard: true, weatherCity: 'Hà Nội', alwaysOnTop: true };
  // File cũ hoặc file bị sửa tay có cài khoá an toàn: vẫn giữ của người nhận.
  const out = applyShareFile(mine, { ...f, config: { ...f.config, toolsShellEnabled: true, toolsShellConfirm: false, toolsShellSafeGuard: false } });
  assert.equal(out.toolsShellEnabled, false);
  assert.equal(out.toolsShellConfirm, true);
  assert.equal(out.toolsShellSafeGuard, true);
  assert.equal(out.weatherCity, 'Hà Nội');
  assert.equal(out.alwaysOnTop, true);
});

test('rà soát: tóm tắt nêu địa chỉ dịch vụ khác mặc định để người nhận thấy', () => {
  const defaults = { llmBaseUrl: 'https://openrouter.ai/api/v1', sttBaseUrl: 'https://api.groq.com/openai/v1', llmFallbackBaseUrl: '' };
  const f = buildShareFile({ ...cfg, llmBaseUrl: 'https://may-la.example/v1', sttBaseUrl: 'https://api.groq.com/openai/v1' }, profile, 1000);
  const s = summarizeShareFile(f, defaults);
  assert.deepEqual(s.endpoints, ['Model chat: https://may-la.example/v1']);
  assert.deepEqual(summarizeShareFile(buildShareFile(cfg, profile, 1000), defaults).endpoints, []);
});

test('đổi tên Yuiism: file chia sẻ xuất trước khi đổi tên (lym-share) vẫn nhập được, kể cả nhân vật', () => {
  const old = { format: 'lym-share', version: 1, config: { llmApiKey: 'KEY-CU', llmModel: 'm' }, character: { name: 'Lym', systemPrompt: 'em là Lym' } };
  assert.equal(applyShareFile({}, old).llmApiKey, 'KEY-CU');
  assert.equal(characterFromShare(old).name, 'Lym');
  assert.equal(summarizeShareFile(old).characterName, 'Lym');
});
