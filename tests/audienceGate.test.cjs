const test = require('node:test');
const assert = require('node:assert/strict');
const { buildAudienceView, visibleRelations } = require('../electron/services/audienceGate.cjs');
const { describeFor } = require('../electron/services/kinGraph.cjs');

const SEG = 1_700_000_000_000;
const confirmed = (e) => ({ confidence: 'confirmed', source: 'owner_set', kind: 'bio', ...e });

// Family: p_me + p_bo are the owner's parents, p_lan his younger sister, p_ba
// his paternal grandmother, p_hung his friend. Two confidential edges: p_bo has
// a step-child (kind 'step' → defaults to 'owner'), and p_hung's son divorced
// p_dau (edge with `until` → 'owner'). Their names carry canary markers.
function makePeople() {
  return {
    version: 1,
    owner: {
      name: 'Minh', gender: 'm', birthYear: 1998,
      publicNotes: { family: 'NOTE_FAMILY anh thích đá bóng', anyone: 'NOTE_ANYONE anh làm kỹ sư' }
    },
    people: [
      { id: 'p_me', displayName: 'mẹ anh', gender: 'f', frame: 'elder', address: { self: 'cháu', other: 'bác' }, consent: { rememberFacts: true }, states: {} },
      { id: 'p_bo', displayName: 'bố anh', gender: 'm', frame: 'elder', address: { self: 'cháu', other: 'bác' }, consent: { rememberFacts: true }, states: {} },
      { id: 'p_ba', displayName: 'bà nội anh', gender: 'f', frame: 'elder', address: { self: 'cháu', other: 'bà' }, consent: { rememberFacts: true }, states: {} },
      { id: 'p_lan', displayName: 'em Lan', realName: 'Lan', gender: 'f', birthYear: 2003, frame: 'younger', address: { self: 'chị', other: 'em' }, consent: { rememberFacts: true }, states: {} },
      { id: 'p_hung', displayName: 'anh Hùng', realName: 'Hùng', gender: 'm', frame: 'friend', address: { self: 'em', other: 'anh' }, consent: { rememberFacts: true }, states: {} },
      { id: 'p_step', displayName: 'con riêng', realName: 'CANARYSTEP', gender: 'm', frame: 'stranger', address: { self: 'em', other: 'anh' }, states: {} },
      { id: 'p_hcon', displayName: 'con anh Hùng', realName: 'Tuấn', gender: 'm', frame: 'stranger', address: { self: 'em', other: 'anh' }, states: {} },
      { id: 'p_dau', displayName: 'vợ cũ', realName: 'CANARYDAU', gender: 'f', frame: 'stranger', address: { self: 'em', other: 'chị' }, states: {} }
    ],
    relations: [
      confirmed({ id: 'r1', from: 'p_me', to: 'owner', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r2', from: 'p_bo', to: 'owner', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r3', from: 'p_me', to: 'p_lan', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r4', from: 'p_bo', to: 'p_lan', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r5', from: 'p_me', to: 'p_bo', type: 'spouse_of', audience: 'family' }),
      confirmed({ id: 'r6', from: 'p_ba', to: 'p_bo', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r7', from: 'p_hung', to: 'owner', type: 'friend_of', audience: 'owner' }),
      confirmed({ id: 'r8', from: 'p_bo', to: 'p_step', type: 'parent_of', kind: 'step', audience: 'owner' }),
      confirmed({ id: 'r9', from: 'p_hung', to: 'p_hcon', type: 'parent_of', audience: 'family' }),
      confirmed({ id: 'r10', from: 'p_hcon', to: 'p_dau', type: 'spouse_of', until: '2020', audience: 'owner' })
    ]
  };
}

const f = (id, text, over = {}) => ({
  id, text, date: '', category: 'general', pinned: false, importance: 3, updatedAt: SEG - 1000,
  about: 'owner', saidBy: 'owner', knownBy: ['owner'], audience: 'owner', sensitivity: 'high', heardIn: 'chat', ...over
});

// Every private channel carries a CANARY marker. `listenerToken` is what a row
// written during this segment carries in `present` for the listener.
function makeInputs(listenerToken) {
  const ids = ['p_me', 'p_bo', 'p_ba', 'p_lan', 'p_hung'];
  const memory = {
    facts: [
      f('c1', 'CANARY_FACT anh đang nợ thẻ tín dụng'),
      f('c2', 'CANARY_FACT2 anh bị sếp mắng', { audience: 'family', sensitivity: 'high' }),
      f('c3', 'CANARY_FACT3 anh mất ngủ', { audience: 'anyone', sensitivity: 'high' }),
      f('c4', 'CANARY_FACT4 anh có người yêu cũ', { audience: 'owner', sensitivity: 'normal', pinned: true }),
      ...ids.map((id) => f(`ab_${id}`, `CANARY_FACT_ABOUT_${id} chuyện anh kể riêng`, { about: id })),
      f('c5', 'CANARY_FACT5 fact cũ thiếu trường', { audience: undefined, sensitivity: undefined, knownBy: undefined, saidBy: undefined }),
      f('ok_fam', 'OK_FAMILY anh mới được thưởng', { audience: 'family', sensitivity: 'normal' }),
      f('ok_any', 'OK_ANYONE anh thích nghe nhạc', { audience: 'anyone', sensitivity: 'normal' })
    ],
    episodes: [
      { id: 'e1', summary: 'CANARY_EP hai đứa cãi nhau', keywords: [], ts: SEG - 5000, importance: 4, participants: ['owner'] },
      { id: 'e2', summary: 'CANARY_EP2 nhật ký cũ', keywords: [], ts: SEG - 5000, importance: 3 }
    ],
    recentMessages: [
      { role: 'user', content: 'CANARY_HIST_BEFORE em ơi anh buồn lắm', ts: SEG - 60_000, present: ['owner'] },
      { role: 'assistant', content: 'CANARY_HIST_BEFORE2 em ở đây', ts: SEG - 50_000, present: ['owner', listenerToken].filter(Boolean) },
      { role: 'user', content: 'CANARY_HIST_NOTS dòng không có ts', present: ['owner', listenerToken].filter(Boolean) },
      { role: 'user', content: 'CANARY_HIST_OWNERONLY sau mốc nhưng chỉ anh', ts: SEG + 1000, present: ['owner'] },
      { role: 'user', content: 'CANARY_HIST_BADPRESENT', ts: SEG + 1500, present: 'owner' },
      { role: 'user', content: 'OK_HIST1 chào cháu', ts: SEG + 2000, speaker: listenerToken, present: ['owner', listenerToken].filter(Boolean) },
      { role: 'assistant', content: 'OK_HIST2 dạ cháu chào ạ', ts: SEG + 3000, present: ['owner', listenerToken].filter(Boolean) }
    ],
    localSummary: 'CANARY_SUM tóm tắt chuyện riêng',
    shareLongTermMemory: true,
    insights: { items: [{ text: 'CANARY_INSIGHT' }] },
    memoryLog: [{ text: 'CANARY_LOG' }],
    selfMemory: { items: [{ text: 'CANARY_SELF_IN_MEMORY', person: 'owner' }] }
  };
  const selfMemory = {
    items: [
      { id: 's1', kind: 'promise', text: 'CANARY_SELF hứa với anh đi biển', person: 'owner', status: 'active' },
      { id: 's2', kind: 'nickname', text: 'CANARY_SELF2 biệt danh cũ', status: 'active' },
      { id: 's3', kind: 'ritual', text: 'OK_SELF chào bác mỗi sáng', person: listenerToken || 'p_none', status: 'active' }
    ],
    currentSelf: { text: 'CANARY_CUR em đang nhớ anh' }
  };
  return {
    memory,
    selfMemory,
    reflections: [{ id: 'r1', text: 'CANARY_REFL anh hay buồn khi tối' }],
    sceneSummary: 'CANARY_SCENE màn hình có tin nhắn riêng',
    mood: { moodLabel: 'đang dỗi / bực nhẹ', moodReason: 'CANARY_MOODREASON anh quên hẹn', relation: { sulk: 'CANARY_SULK' }, milestoneToday: 'CANARY_ANNIV' },
    cfg: { systemPrompt: 'CANARY_SYS lời nhắc riêng', characterName: 'Lym', personality: 'tsundere' },
    currentUserText: 'dạo này nó thế nào cháu'
  };
}

function viewFor({ personId, present, listenerToken }) {
  const inputs = makeInputs(listenerToken);
  return buildAudienceView({
    audience: { mode: 'guest', personId, present, segmentStartTs: SEG },
    people: makePeople(),
    charId: 'lym',
    ...inputs
  });
}

const publicPart = (view) => {
  const { blocked, ...rest } = view;
  return JSON.stringify(rest);
};

const RUNS = [
  { name: 'elder (bà nội)', personId: 'p_ba', present: ['owner', 'p_ba'], listenerToken: 'p_ba', canaryEdge: 'CANARYSTEP' },
  { name: 'younger (em Lan)', personId: 'p_lan', present: ['owner', 'p_lan'], listenerToken: 'p_lan', canaryEdge: 'CANARYSTEP' },
  { name: 'friend (anh Hùng)', personId: 'p_hung', present: ['owner', 'p_hung'], listenerToken: 'p_hung', canaryEdge: 'CANARYDAU' },
  { name: 'stranger', personId: null, present: ['owner', 'stranger'], listenerToken: 'stranger' },
  { name: 'hai người: mẹ + em Lan', personId: 'p_me', present: ['owner', 'p_me', 'p_lan'], listenerToken: null }
];

test('chim hoàng yến: tiền đề, cạnh kín thật sự sinh dòng quan hệ nếu không lọc', () => {
  for (const run of RUNS.filter((r) => r.canaryEdge)) {
    const raw = describeFor(makePeople(), run.personId, 20).join('\n');
    assert.ok(raw.includes(run.canaryEdge), `${run.name}: describeFor chưa lọc phải có ${run.canaryEdge}`);
  }
});

for (const run of RUNS) {
  test(`chim hoàng yến: không kênh riêng nào lọt vào view (${run.name})`, () => {
    const view = viewFor(run);
    assert.notEqual(view.mode, 'solo');
    const json = publicPart(view);
    const leaked = json.match(/CANARY_?[A-Z0-9_]*/g);
    assert.equal(leaked, null, `lọt: ${leaked && leaked.join(', ')}`);
    assert.ok(!json.includes('systemPrompt'), 'view không được mang systemPrompt');
    assert.ok(!json.includes('đang dỗi') && !json.includes('dỗi'), 'không mang nhãn dỗi');
  });
}

test('hai người có mặt: fact/dòng/nhật ký chỉ một người biết bị chặn', () => {
  const inputs = makeInputs(null);
  inputs.memory.facts.push(f('km', 'CANARY_KNOWN_ME chỉ mẹ biết', { knownBy: ['owner', 'p_me'] }));
  inputs.memory.facts.push(f('kb', 'OK_KNOWN_BOTH cả hai biết', { knownBy: ['owner', 'p_me', 'p_lan'] }));
  inputs.memory.recentMessages.push(
    { role: 'user', content: 'CANARY_HIST_ME_ONLY', ts: SEG + 4000, present: ['owner', 'p_me'] },
    { role: 'user', content: 'OK_HIST_BOTH', ts: SEG + 5000, present: ['owner', 'p_me', 'p_lan'] }
  );
  inputs.memory.episodes.push(
    { id: 'e_me', summary: 'CANARY_EP_ME chuyện với mẹ', keywords: [], ts: SEG - 100, importance: 3, participants: ['owner', 'p_me'] },
    { id: 'e_both', summary: 'OK_EP_BOTH cả nhà ăn cơm', keywords: [], ts: SEG - 100, importance: 3, participants: ['owner', 'p_me', 'p_lan'] }
  );
  inputs.selfMemory.items.push({ id: 's_me', kind: 'promise', text: 'CANARY_SELF_ME hứa với bác', person: 'p_me', status: 'active' });
  const view = buildAudienceView({
    audience: { mode: 'shared', personId: 'p_me', present: ['owner', 'p_me', 'p_lan'], segmentStartTs: SEG },
    people: makePeople(), charId: 'lym', ...inputs
  });
  const json = publicPart(view);
  assert.equal(json.match(/CANARY_?[A-Z0-9_]*/g), null);
  assert.ok(json.includes('OK_KNOWN_BOTH'));
  assert.ok(json.includes('OK_HIST_BOTH'));
  assert.ok(json.includes('OK_EP_BOTH'));
  assert.ok(json.includes('OK_FAMILY'));
  assert.equal(view.mode, 'shared');
  assert.ok(view.blocked.facts.some((x) => x.id === 'km'));
});

test('fact family/normal: lọt với elder, bị chặn với friend', () => {
  const elder = viewFor(RUNS[0]);
  const friend = viewFor(RUNS[2]);
  assert.ok(elder.facts.aboutOwner.some((x) => x.id === 'ok_fam'));
  assert.ok(!friend.facts.aboutOwner.some((x) => x.id === 'ok_fam'));
  assert.ok(friend.blocked.facts.some((x) => x.id === 'ok_fam'));
  // anyone/normal reaches everyone
  assert.ok(elder.facts.aboutOwner.some((x) => x.id === 'ok_any'));
  assert.ok(friend.facts.aboutOwner.some((x) => x.id === 'ok_any'));
});

test('ownerNotes theo khung: family cho người nhà, anyone cho bạn và người lạ', () => {
  const elder = viewFor(RUNS[0]);
  const friend = viewFor(RUNS[2]);
  const stranger = viewFor(RUNS[3]);
  assert.ok(elder.ownerNotes.includes('NOTE_FAMILY'));
  assert.ok(friend.ownerNotes.includes('NOTE_ANYONE'));
  assert.ok(!friend.ownerNotes.includes('NOTE_FAMILY'));
  assert.ok(stranger.ownerNotes.includes('NOTE_ANYONE'));
  assert.ok(!stranger.ownerNotes.includes('NOTE_FAMILY'));
  // A friend present with mom: the stricter note wins.
  const mixed = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_me', present: ['owner', 'p_me', 'p_hung'], segmentStartTs: SEG },
    people: makePeople(), ...makeInputs(null)
  });
  assert.ok(!mixed.ownerNotes.includes('NOTE_FAMILY'));
  assert.ok(mixed.ownerNotes.includes('NOTE_ANYONE'));
});

test('fact về người nghe (người đó kể) và fact người nghe đã biết thì vào', () => {
  const inputs = makeInputs('p_ba');
  inputs.memory.facts.push(
    f('own', 'OK_ABOUT_BA bà bị đau lưng', { about: 'p_ba', saidBy: 'p_ba', knownBy: ['owner', 'p_ba'], heardIn: 'guest' }),
    f('kn', 'OK_KNOWN_BA anh sắp chuyển nhà', { knownBy: ['owner', 'p_ba'] })
  );
  const view = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG },
    people: makePeople(), ...inputs
  });
  assert.ok(view.facts.aboutListener.some((x) => x.id === 'own'));
  assert.ok(view.facts.aboutOwner.some((x) => x.id === 'kn'));
  // About the listener but told privately by the owner: blocked.
  assert.ok(!JSON.stringify(view.facts).includes('CANARY_FACT_ABOUT_p_ba'));
  assert.ok(view.blocked.facts.some((x) => x.id === 'ab_p_ba'));
});

test('lịch sử: chỉ dòng sau mốc đoạn và có người nghe, giữ thứ tự', () => {
  const view = viewFor(RUNS[0]);
  assert.deepEqual(view.history.map((m) => m.content), ['OK_HIST1 chào cháu', 'OK_HIST2 dạ cháu chào ạ']);
  assert.equal(view.blocked.counts.history, 5);
});

test('các kênh khác: nhật ký, ký ức của Lym, đếm số bị chặn', () => {
  const view = viewFor(RUNS[0]);
  assert.deepEqual(view.episodes, []);
  assert.deepEqual(view.selfItems.map((s) => s.id), ['s3']);
  const c = view.blocked.counts;
  assert.equal(c.episodes, 2);
  assert.equal(c.selfItems, 2);
  assert.equal(c.summary, 1);
  assert.equal(c.currentSelf, 1);
  assert.equal(c.reflections, 1);
  assert.equal(c.scene, 1);
  assert.equal(c.facts, view.blocked.facts.length);
  assert.ok(view.blocked.facts.some((x) => x.id === 'c1'));
  assert.ok(view.blocked.facts.some((x) => x.id === 'c5'));
});

test('nhật ký có người nghe trong participants thì vào', () => {
  const inputs = makeInputs('p_ba');
  inputs.memory.episodes.push({ id: 'e_ba', summary: 'OK_EP_BA bà kể chuyện quê', keywords: ['quê'], ts: SEG - 100, importance: 3, participants: ['owner', 'p_ba'] });
  inputs.currentUserText = 'chuyện quê';
  const view = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG },
    people: makePeople(), ...inputs
  });
  assert.deepEqual(view.episodes.map((e) => e.id), ['e_ba']);
});

test('quan hệ và bảng gọi người thứ ba', () => {
  const ba = viewFor(RUNS[0]);
  assert.ok(ba.relationLines.length > 0 && ba.relationLines.length <= 5);
  assert.ok(ba.relationLines.some((l) => l.includes('bà nội')));
  assert.equal(ba.referTable.owner, 'anh Minh');
  assert.ok(!('p_step' in ba.referTable));
  assert.ok(!('p_dau' in ba.referTable));
  const hung = viewFor(RUNS[2]);
  assert.equal(hung.referTable.owner, 'anh Minh');
  assert.ok(!('p_me' in hung.referTable), 'bạn của anh không được thấy cạnh gia đình');
  const stranger = viewFor(RUNS[3]);
  assert.deepEqual(stranger.relationLines, []);
  assert.deepEqual(stranger.referTable, { owner: 'anh Minh' });
});

test('cạnh: người nghe là một đầu thì thấy; cạnh giữa người thân trực tiếp thì thấy', () => {
  const people = makePeople();
  // Mom and dad divorced: an ended, owner-only edge between them.
  const r5 = people.relations.find((e) => e.id === 'r5');
  r5.until = '2019';
  r5.audience = 'owner';
  const ids = (listeners) => visibleRelations(people, listeners).map((e) => e.id).sort();
  // Lan is tied directly to both parents → she knows.
  assert.ok(ids([{ id: 'p_lan', frame: 'younger' }]).includes('r5'));
  // Mom is an endpoint → she knows, and gets a boundary line.
  assert.ok(ids([{ id: 'p_me', frame: 'elder' }]).includes('r5'));
  const me = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_me', present: ['owner', 'p_me'], segmentStartTs: SEG },
    people, ...makeInputs('p_me')
  });
  assert.ok(me.relationLines.some((l) => l.includes('ly hôn')));
  // Grandma is tied only to dad: the divorce stays hidden from her.
  assert.ok(!ids([{ id: 'p_ba', frame: 'elder' }]).includes('r5'));
  // Both Lan and grandma present: every listener must see the edge.
  assert.ok(!ids([{ id: 'p_lan', frame: 'younger' }, { id: 'p_ba', frame: 'elder' }]).includes('r5'));
  // Step edge and divorced in-law edge: hidden from family; friend sees only his own edges.
  assert.ok(!ids([{ id: 'p_ba', frame: 'elder' }]).includes('r8'));
  assert.deepEqual(ids([{ id: 'p_hung', frame: 'friend' }]), ['r7', 'r9']);
  // A stranger sees only edges marked 'anyone'.
  assert.deepEqual(ids([{ id: null, frame: 'stranger' }]), []);
  // Tentative edges never count.
  people.relations.push({ id: 'r_t', from: 'p_ba', to: 'p_lan', type: 'parent_of', kind: 'bio', confidence: 'tentative', audience: 'anyone' });
  assert.ok(!ids([{ id: 'p_ba', frame: 'elder' }]).includes('r_t'));
});

test('tâm trạng: chỉ nhãn chung', () => {
  const run = RUNS[0];
  const base = { audience: { mode: 'guest', personId: run.personId, present: run.present, segmentStartTs: SEG }, people: makePeople() };
  const happy = buildAudienceView({ ...base, ...makeInputs('p_ba'), mood: { moodLabel: 'rất vui & hào hứng', moodReason: 'x' } });
  assert.equal(happy.moodLabel, 'đang vui');
  const sulk = viewFor(run);
  assert.equal(sulk.moodLabel, 'bình thường');
  const none = buildAudienceView({ ...base, ...makeInputs('p_ba'), mood: undefined });
  assert.equal(none.moodLabel, '');
});

test('solo: trả { mode: solo }, người gọi đi nhánh cũ', () => {
  const inputs = makeInputs(null);
  assert.deepEqual(buildAudienceView({ audience: { mode: 'solo', personId: null, present: ['owner'] }, people: makePeople(), ...inputs }), { mode: 'solo' });
  assert.deepEqual(buildAudienceView({ people: makePeople(), ...inputs }), { mode: 'solo' });
});

test('chế độ lạ hoặc thiếu người nghe rơi về phía kín (người lạ)', () => {
  const view = buildAudienceView({
    audience: { mode: 'weird', personId: 'p_ghost', present: ['owner'], segmentStartTs: SEG },
    people: makePeople(), ...makeInputs('p_ghost')
  });
  assert.notEqual(view.mode, 'solo');
  assert.equal(view.listener.frame, 'stranger');
  assert.equal(view.listener.id, null);
  assert.equal(publicPart(view).match(/CANARY_?[A-Z0-9_]*/g), null);
  assert.ok(!view.facts.aboutOwner.some((x) => x.id === 'ok_fam'));
});

test('khách mang khung partner bị coi như người lạ', () => {
  const people = makePeople();
  people.people.find((p) => p.id === 'p_hung').frame = 'partner';
  const view = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_hung', present: ['owner', 'p_hung'], segmentStartTs: SEG },
    people, ...makeInputs('p_hung')
  });
  assert.equal(publicPart(view).match(/CANARY_?[A-Z0-9_]*/g), null);
  assert.ok(!view.facts.aboutOwner.some((x) => x.id === 'ok_fam'));
});

test('tắt chia sẻ trí nhớ dài hạn thì không có fact, nhật ký', () => {
  const inputs = makeInputs('p_ba');
  inputs.memory.shareLongTermMemory = false;
  const view = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG },
    people: makePeople(), ...inputs
  });
  assert.deepEqual(view.facts, { aboutListener: [], aboutOwner: [] });
  assert.deepEqual(view.episodes, []);
});

test('hàm thuần: không sửa đầu vào', () => {
  const inputs = makeInputs('p_ba');
  const people = makePeople();
  const before = JSON.stringify({ inputs, people });
  buildAudienceView({ audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG }, people, ...inputs });
  assert.equal(JSON.stringify({ inputs, people }), before);
});

// ---- fix round 1: closed on odd input ----

const CANARY = /CANARY_?[A-Z0-9_]*/g;

for (const seg of [null, 0, '', false, undefined, NaN, -5, String(SEG)]) {
  test(`segmentStartTs lạ (${typeof seg} ${String(seg)}): không có lịch sử, đoạn người lạ cũ không lọt`, () => {
    const inputs = makeInputs('stranger');
    inputs.memory.recentMessages.push(
      { role: 'user', content: 'CANARY_OLD_STRANGER_SEGMENT người lạ hôm trước', ts: SEG - 86_400_000, present: ['owner', 'stranger'] }
    );
    const view = buildAudienceView({
      audience: { mode: 'guest', personId: null, present: ['owner', 'stranger'], segmentStartTs: seg },
      people: makePeople(), ...inputs
    });
    assert.deepEqual(view.history, []);
    assert.equal(JSON.stringify(view).match(CANARY), null);
  });
}

for (const [label, personId, present] of [
  ['personId owner, chỉ anh có mặt', 'owner', ['owner']],
  ['personId owner, mẹ có mặt', 'owner', ['owner', 'p_me']],
  ['personId là số', 123, ['owner']],
  ['personId là object', { id: 'p_me' }, ['owner']],
  ['present không phải mảng', 'owner', 'owner']
]) {
  test(`không còn khách nào (${label}): view kiểu người lạ, không ném lỗi`, () => {
    let view;
    assert.doesNotThrow(() => {
      view = buildAudienceView({
        audience: { mode: 'guest', personId, present, segmentStartTs: SEG },
        people: makePeople(), ...makeInputs('p_me')
      });
    });
    assert.notEqual(view.mode, 'solo');
    assert.equal(view.listener.id, null);
    assert.equal(view.listener.frame, 'stranger');
    assert.ok(!view.ownerNotes.includes('NOTE_FAMILY'));
    assert.ok(!view.facts.aboutOwner.some((x) => x.id === 'ok_fam'));
    assert.deepEqual(view.relationLines, []);
    assert.equal(JSON.stringify(view).match(CANARY), null);
  });
}

test('blocked không đếm được: JSON.stringify và spread không mang chuyện bị chặn', () => {
  const view = viewFor(RUNS[0]);
  assert.ok(!Object.keys(view).includes('blocked'));
  const json = JSON.stringify(view);
  assert.equal(json.match(CANARY), null);
  assert.ok(!json.includes('blocked'));
  assert.ok(!JSON.stringify({ ...view }).includes('CANARY'));
  // Still readable in RAM for the leak check.
  assert.ok(view.blocked.facts.some((x) => x.id === 'c1'));
  assert.equal(view.blocked.counts.summary, 1);
});

test('listener chỉ mang trường được phép, không mang trạng thái nhân vật khác', () => {
  const people = makePeople();
  const ba = people.people.find((p) => p.id === 'p_ba');
  ba.aliases = ['CANARY_ALIAS'];
  ba.states = { lym: { closeness: 20, summary: 'OK_STATE' }, other: { closeness: 50, summary: 'CANARY_OTHERCHAR' } };
  ba.secretField = 'CANARY_EXTRA';
  ba.consent = { rememberFacts: true, introAs: 'bạn gái ảo của anh {name}', extra: 'CANARY_CONSENT' };
  const view = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG },
    people, charId: 'lym', ...makeInputs('p_ba')
  });
  assert.equal(JSON.stringify(view).match(CANARY), null);
  assert.deepEqual(Object.keys(view.listener).sort(),
    ['address', 'consent', 'deceased', 'displayName', 'frame', 'gender', 'id', 'realName', 'state'].sort());
  assert.equal(view.listener.state.summary, 'OK_STATE');
  assert.deepEqual(view.listener.consent, { rememberFacts: true, introAs: 'bạn gái ảo của anh {name}' });
  // No state for this character → null, never another character's.
  const noState = buildAudienceView({
    audience: { mode: 'guest', personId: 'p_ba', present: ['owner', 'p_ba'], segmentStartTs: SEG },
    people, charId: 'nobody', ...makeInputs('p_ba')
  });
  assert.equal(noState.listener.state, null);
});
