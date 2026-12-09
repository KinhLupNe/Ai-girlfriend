// Canary fixtures for the full-pipeline leak test (audienceContext.test.cjs).
// Copied from audienceGate.test.cjs so both suites test the same private data:
// every private channel carries a CANARY marker.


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

module.exports = { SEG, makePeople, makeInputs, f };
