// Task 10 (2.2L): the listener state wired into a chat turn. Pure decisions only:
// who is speaking, which audience events a line causes, what a restricted turn
// runs, and the Live / character-switch guards. No network, temp dirs only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeTempDir, makeStore } = require('./helpers.cjs');
const {
  nextAudience,
  createAudienceStore,
  resolveTurnAudience,
  inviteNotice,
  liveConnectBlock,
  LIVE_BLOCKED_TEXT,
  audienceTransition,
  canSelfStart
} = require('../electron/services/audienceState.cjs');
const { normalizePeopleDoc, resolveAliasIn, createPeopleStore } = require('../electron/services/peopleStore.cjs');
const { guestTurnPlan, lateGuestCrisis } = require('../electron/services/guestCare.cjs');

const MIN = 60 * 1000;
const T0 = 1_800_000_000_000;
const CFG = { audienceIdleMinutes: 10 };

const DOC = normalizePeopleDoc({
  owner: { name: 'Minh' },
  people: [
    {
      id: 'p_me',
      displayName: 'Mẹ anh',
      aliases: ['mẹ anh', 'mẹ'],
      frame: 'elder',
      address: { self: 'cháu', other: 'bác' }
    },
    {
      id: 'p_hung',
      displayName: 'Hùng',
      aliases: ['Hùng', 'anh Hùng'],
      frame: 'senior',
      address: { self: 'em', other: 'anh' }
    }
  ]
});

const SOLO = {
  mode: 'solo', personId: null, present: ['owner'],
  since: T0, lastTurnAt: T0, segmentStartTs: T0, expectNext: null
};
const apply = (state, events, ownerLike) =>
  events.reduce((s, e) => nextAudience(s, e, { idleMs: 10 * MIN, ownerLikePresent: ownerLike, now: T0 + MIN }), state);
const guestMe = () => apply(SOLO, [{ type: 'switch', personId: 'p_me', at: T0 }], false);
const sharedMe = () => apply(guestMe(), [{ type: 'handback', at: T0 + 1000 }], false);

const run = (over) => resolveTurnAudience({ doc: DOC, cfg: CFG, now: T0 + MIN, state: SOLO, ...over });

// ---- resolveTurnAudience ----

test('câu gõ "em chào mẹ anh đi" → switch(p_me), người nói là anh', () => {
  const r = run({ text: 'em chào mẹ anh đi', inputSource: 'typed' });
  assert.ok(r.events.some((e) => e.type === 'switch' && e.personId === 'p_me'), JSON.stringify(r.events));
  assert.equal(r.speaker, 'owner');
  assert.equal(r.notifyInvite, false);
  // A typed line never guesses a speaker (design 9.2: typed = his).
  assert.ok(!r.events.some((e) => e.type === 'speaker'));
  assert.equal(apply(SOLO, r.events, r.ownerLikePresent).mode, 'guest');
});

test('câu nói "cháu ăn cơm chưa" khi đang guest(p_me) → người nói là p_me, vẫn guest', () => {
  const state = guestMe();
  const r = run({ text: 'cháu ăn cơm chưa', inputSource: 'voice', state });
  assert.equal(r.speaker, 'p_me');
  assert.ok(!r.events.some((e) => e.type === 'switch'));
  const after = apply(state, r.events, r.ownerLikePresent);
  assert.equal(after.mode, 'guest');
  assert.equal(after.personId, 'p_me');
});

test('câu nói "anh về rồi đây em" khi shared, không ai xưng anh → về solo', () => {
  const state = sharedMe();
  assert.equal(state.mode, 'shared');
  const r = run({ text: 'anh về rồi đây em', inputSource: 'voice', state });
  assert.equal(r.ownerLikePresent, false);
  assert.ok(r.events.some((e) => e.type === 'speaker' && e.who === 'owner'));
  assert.equal(apply(state, r.events, r.ownerLikePresent).mode, 'solo');
  assert.equal(r.speaker, 'owner');
});

test('shared có người cũng xưng anh (Hùng) → anh nói vẫn giữ shared (kín)', () => {
  const state = apply(SOLO, [{ type: 'switch', personId: 'p_hung', at: T0 }, { type: 'handback', at: T0 + 1 }], true);
  const r = run({ text: 'anh về rồi đây em', inputSource: 'voice', state });
  assert.equal(r.ownerLikePresent, true);
  assert.equal(apply(state, r.events, r.ownerLikePresent).mode, 'shared');
});

test('audienceVoiceSwitch: false → câu nói "em chào mẹ anh đi" không chuyển; câu gõ vẫn chuyển', () => {
  const cfg = { ...CFG, audienceVoiceSwitch: false };
  const voice = run({ text: 'em chào mẹ anh đi', inputSource: 'voice', cfg });
  assert.ok(!voice.events.some((e) => e.type === 'switch'));
  assert.equal(apply(SOLO, voice.events, voice.ownerLikePresent).mode, 'solo');
  const typed = run({ text: 'em chào mẹ anh đi', inputSource: 'typed', cfg });
  assert.ok(typed.events.some((e) => e.type === 'switch' && e.personId === 'p_me'));
});

test('thiếu inputSource thì coi là giọng nói (phía kín)', () => {
  const r = run({ text: 'cháu ăn cơm chưa', state: guestMe() });
  assert.equal(r.speaker, 'p_me');
});

test('lượt bình thường khi solo: không sự kiện, người nói là anh (đường solo y như cũ)', () => {
  for (const inputSource of ['typed', 'voice']) {
    const r = run({ text: 'hôm nay em thế nào', inputSource });
    assert.deepEqual(r.events, []);
    assert.equal(r.speaker, 'owner');
    assert.equal(r.notifyInvite, false);
  }
});

test('lượt gõ khi đang hạn chế: giữ nguyên chế độ, chỉ ghi nhận có hoạt động', () => {
  const state = guestMe();
  const r = run({ text: 'mẹ ăn gì chưa', inputSource: 'typed', state });
  assert.equal(r.speaker, 'owner');
  assert.ok(r.events.every((e) => e.type !== 'speaker'));
  assert.equal(apply(state, r.events, r.ownerLikePresent).mode, 'guest');
});

test('khách chào về ("thôi bác về nhé") → shared, câu sau mặc định của anh', () => {
  const state = guestMe();
  const r = run({ text: 'thôi bác về nhé', inputSource: 'voice', state });
  assert.ok(r.events.some((e) => e.type === 'guest_farewell'), JSON.stringify(r.events));
  const after = apply(state, r.events, r.ownerLikePresent);
  assert.equal(after.mode, 'shared');
  assert.equal(after.expectNext, 'owner');
  assert.equal(r.speaker, 'p_me');
});

test('lượt chào về / lời trả: câu đáp của lượt này vẫn cho khách (turnState guest), trạng thái mới tính từ câu sau', () => {
  const state = guestMe();
  const bye = run({ text: 'thôi bác về nhé', inputSource: 'voice', state });
  assert.equal(bye.turnState.mode, 'guest');
  assert.equal(bye.turnState.personId, 'p_me');
  const hb = run({ text: 'em nói chuyện với anh đi', inputSource: 'typed', state });
  assert.ok(hb.events.some((e) => e.type === 'handback'), JSON.stringify(hb.events));
  assert.equal(hb.turnState.mode, 'guest');
  assert.equal(apply(state, hb.events, hb.ownerLikePresent).mode, 'shared');
  // A switch or the owner coming back counts for this very turn.
  assert.equal(run({ text: 'em chào mẹ anh đi', inputSource: 'typed' }).turnState.mode, 'guest');
  assert.equal(run({ text: 'anh về rồi đây em', inputSource: 'voice', state: sharedMe() }).turnState.mode, 'solo');
});

test('lời mời "gọi mẹ đi con" khi chưa cho phép → notifyInvite, có lời báo đúng tên', () => {
  const r = run({ text: 'gọi mẹ đi con', inputSource: 'voice', state: guestMe() });
  assert.equal(r.notifyInvite, true);
  assert.deepEqual(r.invite, { personId: 'p_me', word: 'mẹ', allowed: false });
  assert.equal(inviteNotice('Mẹ anh', 'mẹ'), 'Mẹ anh bảo em gọi là mẹ, anh vào Cài đặt → Người thân để cho phép nhé');
});

test('lời mời khi người đó đã bật allowUpgradeOnInvite → không báo, cho nâng', () => {
  const doc = normalizePeopleDoc({
    ...DOC,
    people: DOC.people.map((p) => (p.id === 'p_me' ? { ...p, address: { ...p.address, allowUpgradeOnInvite: true } } : p))
  });
  const r = run({ text: 'gọi mẹ đi con', inputSource: 'voice', state: guestMe(), doc });
  assert.equal(r.notifyInvite, false);
  assert.deepEqual(r.invite, { personId: 'p_me', word: 'mẹ', allowed: true });
});

test('lời mời khi đang solo thì bỏ qua', () => {
  const r = run({ text: 'gọi mẹ đi con', inputSource: 'voice' });
  assert.equal(r.notifyInvite, false);
  assert.equal(r.invite, null);
});

test('resolveTurnAudience không vỡ với đầu vào rác', () => {
  const r = resolveTurnAudience({ text: null, inputSource: 'x', state: null, doc: null, cfg: null, now: NaN });
  assert.ok(Array.isArray(r.events));
  assert.equal(r.speaker, 'owner');
});

test('resolveAliasIn: hàm thuần trên doc, giống resolveAlias của store', () => {
  assert.equal(resolveAliasIn(DOC, 'mẹ anh'), 'p_me');
  assert.equal(resolveAliasIn(DOC, 'me anh'), 'p_me');
  assert.equal(resolveAliasIn(DOC, 'bà'), null);
  assert.equal(resolveAliasIn(null, 'mẹ'), null);
  const dir = makeTempDir();
  const store = createPeopleStore({ dataDir: dir });
  const p = store.upsertPerson({ displayName: 'Mẹ anh', aliases: ['mẹ anh'] });
  assert.equal(store.resolveAlias('mẹ anh'), p.id);
});

// ---- guestTurnPlan ----

test('guestTurnPlan: hạn chế thì chỉ chấm câu của khách, không chấm của anh, không quyết việc', () => {
  const plan = guestTurnPlan({ text: 'cháu ăn cơm chưa', state: guestMe() });
  assert.equal(plan.runGuestAppraisal, true);
  assert.equal(plan.runOwnerAppraisal, false);
  assert.equal(plan.runDecision, false);
  assert.equal(plan.runProactiveSignals, false);
  assert.equal(plan.runMemoryJobs, false);
  assert.equal(plan.crisisNow, false);
});

test('guestTurnPlan: "bác chẳng muốn sống nữa" → crisisNow', () => {
  assert.equal(guestTurnPlan({ text: 'bác chẳng muốn sống nữa', state: guestMe() }).crisisNow, true);
});

test('guestTurnPlan: solo giữ đường của anh; thiếu state thì về phía kín', () => {
  const solo = guestTurnPlan({ text: 'anh mệt quá', state: SOLO });
  assert.equal(solo.restricted, false);
  assert.equal(solo.runOwnerAppraisal, true);
  assert.equal(solo.runGuestAppraisal, false);
  assert.equal(guestTurnPlan({ text: 'x', state: null }).restricted, true);
  assert.equal(guestTurnPlan({ text: '', state: guestMe() }).runGuestAppraisal, false);
});

test('guestTurnPlan: câu của anh khi có khách thì không chấm (cả hai bản), vẫn soát khủng hoảng', () => {
  const plan = guestTurnPlan({ text: 'anh chẳng muốn sống nữa', state: guestMe(), speaker: 'owner' });
  assert.equal(plan.runGuestAppraisal, false);
  assert.equal(plan.runOwnerAppraisal, false);
  assert.equal(plan.crisisNow, true);
});

test('lateGuestCrisis: khung_hoang về muộn hiện thẻ một lần mỗi lượt', () => {
  assert.equal(lateGuestCrisis({ appraisal: { state: 'khung_hoang', cues: [] }, cardShown: false }), true);
  assert.equal(lateGuestCrisis({ appraisal: { state: 'khung_hoang', cues: [] }, cardShown: true }), false);
  assert.equal(lateGuestCrisis({ appraisal: { state: 'met', cues: [] }, cardShown: false }), false);
  assert.equal(lateGuestCrisis({ appraisal: null, cardShown: false }), false);
});

// ---- transitions, Live, character switch ----

test('audienceTransition: báo đổi chế độ; về solo sau khủng hoảng của khách thì hiện dòng báo anh', () => {
  const g = guestMe();
  const s = apply(g, [{ type: 'manual_solo', at: T0 + 2000 }], false);
  assert.deepEqual(audienceTransition(SOLO, SOLO), { changed: false, backToSolo: false });
  assert.deepEqual(audienceTransition(SOLO, g), { changed: true, backToSolo: false });
  assert.deepEqual(audienceTransition(g, s), { changed: true, backToSolo: true });
});

test('Live bị từ chối khi đang hạn chế, kèm lời nhắn', () => {
  assert.equal(LIVE_BLOCKED_TEXT, 'Live chưa nói chuyện với người khác được, anh bấm Chỉ còn anh rồi bật lại nhé');
  assert.equal(liveConnectBlock(SOLO), null);
  assert.deepEqual(liveConnectBlock(guestMe()), { ok: false, error: LIVE_BLOCKED_TEXT, reason: 'guest' });
  assert.deepEqual(liveConnectBlock(sharedMe()), { ok: false, error: LIVE_BLOCKED_TEXT, reason: 'guest' });
});

test('đổi nhân vật khi đang hạn chế: trạng thái người nghe vẫn hạn chế (mục 9.2)', () => {
  const { store, dataDir, cfg } = makeStore();
  let now = T0;
  const aud = createAudienceStore({ dataDir, now: () => now });
  aud.apply({ type: 'switch', personId: 'p_me' }, { ownerLikePresent: false });
  const created = store.createCharacter({ name: 'Lym 2' }, cfg);
  const id = created?.id || created?.character?.id;
  assert.ok(id, 'created a second character');
  store.switchCharacter(id, cfg);
  now += 1000;
  const reloaded = createAudienceStore({ dataDir, now: () => now });
  assert.equal(reloaded.get().mode, 'guest');
  assert.equal(reloaded.get().personId, 'p_me');
  assert.ok(fs.existsSync(path.join(dataDir, 'audience_state.json')));
});

// ---- fix round 1: re-check before Lym speaks on her own; idle back to solo ----

test('canSelfStart: chỉ khi đang solo; hạn chế hay không rõ thì không (dùng trước khi trả câu chủ động, câu xem màn hình)', () => {
  assert.equal(canSelfStart(SOLO), true);
  assert.equal(canSelfStart(guestMe()), false);
  assert.equal(canSelfStart(sharedMe()), false);
  assert.equal(canSelfStart(null), false);
  assert.equal(canSelfStart({ mode: 'x' }), false);
});

test('proactiveDropped: lượt chủ động bị bỏ trước khi lưu khi người nghe đã đổi; lượt thường không bị đụng', () => {
  const { proactiveDropped } = require('../electron/services/llmService.cjs');
  const input = { savedUserText: '(Em chủ động bắt chuyện)' };
  assert.equal(proactiveDropped(input, () => false), true);
  assert.equal(proactiveDropped(input, () => true), false);
  assert.equal(proactiveDropped(input, null), false);
  assert.equal(proactiveDropped(input, () => { throw new Error('x'); }), true);
  assert.equal(proactiveDropped(null, () => false), false);
});

test('idle: tick của store chỉ áp luật im lâu — trước hạn giữ nguyên, quá hạn về solo, solo thì không đổi', () => {
  const dir = makeTempDir();
  let now = T0;
  const store = createAudienceStore({ dataDir: dir, now: () => now, idleMs: 10 * MIN });
  store.apply({ type: 'switch', personId: 'p_me' }, { ownerLikePresent: false });
  now += 9 * MIN;
  const before = store.tick();
  assert.equal(before.mode, 'guest');
  assert.deepEqual(audienceTransition(before, store.tick()), { changed: false, backToSolo: false });
  now += 2 * MIN;
  const after = store.tick();
  assert.equal(after.mode, 'solo');
  assert.deepEqual(audienceTransition(before, after), { changed: true, backToSolo: true });
  now += 60 * MIN;
  assert.deepEqual(audienceTransition(after, store.tick()), { changed: false, backToSolo: false });
});

test('mutedScreenDecision: câu xem màn hình bị bỏ (không nói, không hỏi, không lưu) khi người nghe đã đổi', () => {
  const { mutedScreenDecision } = require('../electron/services/llmService.cjs');
  const d = { should_speak: true, need_ask: false, reply: 'Anh đang code à', scene_summary: 'VS Code' };
  assert.deepEqual(mutedScreenDecision(d, () => true), d);
  assert.deepEqual(mutedScreenDecision(d, null), d);
  const m = mutedScreenDecision(d, () => false);
  assert.equal(m.should_speak, false);
  assert.equal(m.need_ask, false);
  assert.equal(m.reply, '');
  assert.equal(m.dropped, true);
  assert.equal(m.scene_summary, 'VS Code');
  const quiet = { should_speak: false, need_ask: false, reply: '' };
  assert.deepEqual(mutedScreenDecision(quiet, () => false), quiet);
});
