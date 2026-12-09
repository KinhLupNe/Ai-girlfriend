// Fixed, deterministic inputs for the solo prompt snapshot (soloRegression.test.cjs).
// Timestamps are 0 so recencyScore never depends on Date.now(); episodes are
// picked only through keyword overlap with currentUserText.

const nowInfo = { full: 'Thứ Tư, 09/12/2026 20:15', date: '09/12/2026', time: '20:15' };

const memory = {
  shareLongTermMemory: true,
  summarizedCount: 0,
  localSummary: 'Anh kể hôm nay đi làm về muộn, hai đứa bàn chuyện nấu ăn.',
  facts: [
    { id: 'f1', text: 'Anh thích ăn phở bò buổi sáng', category: 'preference', pinned: true, importance: 4, updatedAt: 0, date: '' },
    { id: 'f2', text: 'Anh làm kỹ sư phần mềm ở Hà Nội', category: 'general', pinned: false, importance: 3, updatedAt: 0, date: '2026-11-02' },
    { id: 'f3', text: 'Anh hay thức khuya chơi game', category: 'habit', pinned: false, importance: 2, updatedAt: 0, date: '' }
  ],
  episodes: [
    { id: 'e1', date: '2026-12-01', moodTag: 'vui', summary: 'Hai đứa nói chuyện về món phở và quán quen của anh', keywords: ['phở', 'quán'], ts: 0, importance: 3 },
    { id: 'e2', date: '2026-11-20', summary: 'Anh kể chuyện đi biển với bạn', keywords: ['biển'], ts: 0, importance: 3 }
  ],
  recentMessages: [
    { role: 'user', content: 'Em ơi anh về rồi', time: '19:50' },
    { role: 'assistant', content: '[emotion:happy] Anh về rồi à, hôm nay có mệt không?' },
    { role: 'user', content: 'Hơi mệt, anh đói quá', time: '19:52' },
    { role: 'assistant', content: '[emotion:sad] Thế anh ăn gì chưa?' }
  ]
};

const selfMemory = {
  currentSelf: { text: 'Em đang vui vì anh về sớm hơn hôm qua.' },
  items: [
    { id: 's1', kind: 'promise', text: 'Em hứa nhắc anh uống nước', date: '2026-12-05' },
    { id: 's2', kind: 'anniversary', text: 'Ngày hai đứa quen nhau', date: '2026-12-12', daysUntil: 3 }
  ]
};

const baseArgs = {
  cfg: { characterName: 'Lym', personality: 'sweet', memoryContextBudget: 8000, memoryWorkingMessages: 12 },
  memory,
  currentUserText: 'Sáng mai anh muốn ăn phở ở quán quen',
  weatherText: 'Hà Nội 18°C, trời se lạnh',
  sceneSummary: 'Anh đang mở trình duyệt xem công thức nấu ăn',
  moodBlock: '[TÂM TRẠNG CỦA EM]: ấm áp & vui vẻ',
  expressionBlock: '[CÁCH EM THỂ HIỆN]: Ấm áp, hay khen và động viên.',
  coreBlock: 'Giọng: em nói giọng Bắc.\nRanh giới (không bao giờ phá):\n- Không níu kéo.',
  nowInfo,
  selfMemory,
  reflections: ['Anh hay quên ăn sáng khi bận']
};

const TOOLS_HINT = '[CÔNG CỤ]: em có thể bật nhạc, mở web.';

const turnArgs = {
  userContent: 'Sáng mai anh muốn ăn phở ở quán quen',
  personaCard: '[NHẮC VAI — chỉ để em giữ giọng]: Em là Lym.',
  situationBlock: '[TÌNH HUỐNG]: anh đang đói.',
  safetyBlock: ''
};

// Each case returns plain data (strings, numbers) to compare with the snapshot.
function soloCases({ assembleChatContext, buildTurnMessages }) {
  const run = (args, turn) => {
    const ctx = assembleChatContext(args);
    const messages = buildTurnMessages({
      systemInstruction: ctx.systemInstruction,
      historyMessages: ctx.historyMessages,
      ...turn
    });
    return { systemInstruction: ctx.systemInstruction, historyMessages: ctx.historyMessages, stats: ctx.stats, messages };
  };
  return {
    no_tools: () => run(baseArgs, turnArgs),
    with_tools: () => run({ ...baseArgs, toolsHint: TOOLS_HINT }, turnArgs),
    safety_and_parts: () =>
      run(baseArgs, {
        ...turnArgs,
        safetyBlock: '[AN TOÀN]: nói chân thành, ngắn.',
        userContent: [{ type: 'text', text: 'Anh gửi ảnh này' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } }]
      }),
    private_chat: () =>
      run({ ...baseArgs, memory: { ...baseArgs.memory, shareLongTermMemory: false }, reflections: [] }, { userContent: 'Chào em' }),
    custom_system_prompt: () =>
      run({ ...baseArgs, cfg: { ...baseArgs.cfg, systemPrompt: 'Em là {{NAME}}, lời nhắc riêng của anh.' }, toolsHint: TOOLS_HINT }, turnArgs)
  };
}

module.exports = { baseArgs, TOOLS_HINT, turnArgs, soloCases };
