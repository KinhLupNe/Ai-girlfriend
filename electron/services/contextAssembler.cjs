const { PERSONALITY_PROMPTS } = require('./configStore.cjs');
const { estimateTokens } = require('./usageTracker.cjs');

const STOPWORDS = new Set([
  'anh',
  'em',
  'cua',
  'la',
  'thi',
  'ma',
  'va',
  'co',
  'khong',
  'nhe',
  'nha',
  'roi',
  'nay',
  'kia',
  'the',
  'voi',
  'cho',
  'tu',
  'mot',
  'nhung',
  'cac',
  'duoc',
  'and',
  'for',
  'with',
  'this',
  'that'
]);

function normalizeVi(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function tokenizeVietnamese(str) {
  const raw = normalizeVi(str)
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 2 && !STOPWORDS.has(tok));
  return raw;
}

function recencyScore(ts, halfLifeDays = 14) {
  const num = Number(ts);
  if (!Number.isFinite(num) || num <= 0) return 0.5;
  const ageDays = Math.max(0, (Date.now() - num) / 86400000);
  return Math.pow(0.5, ageDays / halfLifeDays);
}

function keywordOverlapScore(queryTokensSet, targetText) {
  if (!queryTokensSet || queryTokensSet.size === 0 || !targetText) return 0;
  const targetTokens = new Set(tokenizeVietnamese(targetText));
  if (targetTokens.size === 0) return 0;

  let hits = 0;
  for (const qt of queryTokensSet) {
    if (targetTokens.has(qt)) hits += 1;
  }
  if (hits === 0) return 0;
  const ratio = hits / Math.max(1, Math.min(queryTokensSet.size, 5));
  return ratio + hits * 0.2;
}

function selectRelevantFacts({
  queryTokens,
  facts = [],
  maxFacts = 18,
  tokenBudget = 900
} = {}) {
  if (!Array.isArray(facts) || facts.length === 0) return [];

  const chosen = [];
  const chosenIdx = new Set();
  let usedTokens = 0;

  // 1. Pinned facts always go first
  for (let i = 0; i < facts.length; i += 1) {
    const f = facts[i];
    if (!f?.pinned || !f.text) continue;
    const cost = estimateTokens(f.text) + 8;
    if (chosen.length >= maxFacts || (chosen.length > 0 && usedTokens + cost > tokenBudget)) {
      break;
    }
    chosen.push(f);
    chosenIdx.add(i);
    usedTokens += cost;
  }

  // 2. Score remaining facts by overlap + importance + recency
  const scored = [];
  for (let i = 0; i < facts.length; i += 1) {
    if (chosenIdx.has(i)) continue;
    const f = facts[i];
    if (!f?.text) continue;
    const overlap = keywordOverlapScore(queryTokens, f.text);
    const importance = Number(f.importance) || 3;
    const ts = Number(f.updatedAt) || (f.date ? Date.parse(f.date) : 0);
    const score = overlap * 3.0 + importance * 0.35 + recencyScore(ts, 14) * 0.8;
    scored.push({ f, score, cost: estimateTokens(f.text) + 8 });
  }

  scored.sort((a, b) => b.score - a.score);
  for (const item of scored) {
    if (chosen.length >= maxFacts) break;
    if (chosen.length > 0 && usedTokens + item.cost > tokenBudget) continue;
    chosen.push(item.f);
    usedTokens += item.cost;
  }

  return chosen;
}

function selectRelevantEpisodes({
  queryTokens,
  episodes = [],
  maxEpisodes = 4,
  tokenBudget = 650
} = {}) {
  if (!Array.isArray(episodes) || episodes.length === 0) return [];

  const now = Date.now();
  const withScores = episodes
    .filter((ep) => ep && ep.summary)
    .map((ep) => {
      const searchStr = `${ep.summary} ${(Array.isArray(ep.keywords) ? ep.keywords : []).join(' ')}`;
      const overlap = keywordOverlapScore(queryTokens, searchStr);
      const importance = Number(ep.importance) || 3;
      const ts = Number(ep.ts) || 0;
      const score = overlap * 3.5 + importance * 0.4 + recencyScore(ts, 30) * 0.9;
      return { ep, overlap, ts, score, cost: estimateTokens(ep.summary) + 12 };
    });

  const matching = withScores.filter((x) => x.overlap > 0);
  const recentWithin48h = withScores
    .filter((x) => x.overlap === 0 && x.ts > 0 && now - x.ts <= 48 * 3600 * 1000)
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 1);

  const candidates = [...matching, ...recentWithin48h].sort((a, b) => b.score - a.score);
  const chosen = [];
  let usedTokens = 0;

  for (const item of candidates) {
    if (chosen.length >= maxEpisodes) break;
    if (chosen.length > 0 && usedTokens + item.cost > tokenBudget) continue;
    chosen.push(item.ep);
    usedTokens += item.cost;
  }

  return chosen;
}

const SELF_KIND_LABELS = {
  promise: 'lời hứa',
  opinion: 'quan điểm của em',
  nickname: 'biệt danh',
  inside_joke: 'chuyện riêng',
  ritual: 'thói quen chung',
  anniversary: 'kỷ niệm'
};

const FAREWELL_RULES = [
  '[QUY TẮC TẠM BIỆT & NHỚ NHUNG]:',
  '- Khi anh chào tạm biệt, đi ngủ, đi làm hay bận việc: đáp lại ngay, ấm áp, 1-2 câu, có thể chúc hoặc dặn dò nhẹ. KHÔNG níu kéo, KHÔNG hỏi thêm để giữ anh lại, KHÔNG làm anh thấy có lỗi vì rời đi.',
  '- Chỉ nói nhớ anh khi anh QUAY LẠI sau một khoảng xa; không nói nhớ lúc anh đang rời đi.',
  '- Có thể dỗi yêu tối đa 1-2 câu rồi dịu lại; không bao giờ dỗi vì anh đi ngủ, đi làm, đi học hay gặp bạn bè.'
].join('\n');

function formatSelfItem(item) {
  const tags = [SELF_KIND_LABELS[item.kind] || item.kind];
  if (item.date) tags.push(item.date);
  if (item.kind === 'anniversary') {
    if (item.isToday) tags.push('HÔM NAY');
    else if (Number.isFinite(item.daysUntil) && item.daysUntil <= 7) tags.push(`còn ${item.daysUntil} ngày`);
  }
  const tagText = tags
    .map((t) => (t === 'HÔM NAY' ? '(HÔM NAY)' : t))
    .join(' · ');
  return `- [${tagText}] ${item.text}`;
}

// Tools on: when he asks her to do something, she calls the tool in this very
// turn before writing anything; never "để em bật" and nothing happens.
const TOOL_FIRST_RULE =
  '- Anh nhờ rõ làm việc (VD: "bật nhạc đi", "đổi bài", "mở giúp anh", "tìm cho anh") hoặc đồng ý rõ với việc em vừa rủ (VD: "ừ bật đi"): GỌI CÔNG CỤ NGAY trong lượt này, trước khi viết chữ; không trả lời kiểu "để em bật nha" mà không gọi công cụ.\n' +
  '- Anh hỏi chuyện khác, không nhờ làm gì (hỏi giờ, kể chuyện, hỏi han): chỉ trả lời bằng lời, KHÔNG gọi công cụ nào, không tự bật, mở hay đổi gì. Không chắc anh có nhờ không thì hỏi anh trước.';

// Rows a guest said, and Lym's answers to them, labelled for his solo prompts (final
// review I1): "bác đau lưng lắm" must never read as his own line. Labelled, not dropped:
// Lym hides nothing from him (Q3). Rows without a guest speaker are returned as they
// are (same objects), so a history of his alone stays byte-identical.
// `nameOf(personId)` gives the name he uses ("mẹ anh"); unknown → "khách".
function labelGuestRows(rows, nameOf = null) {
  if (!Array.isArray(rows)) return [];
  const name = (id) => {
    let n = '';
    try {
      n = typeof nameOf === 'function' ? String(nameOf(id) || '').trim() : '';
    } catch {
      n = '';
    }
    return n || 'khách';
  };
  const isGuest = (sp) => sp != null && sp !== '' && sp !== 'owner';
  let lastGuest = null;
  return rows.map((m) => {
    if (!m || typeof m !== 'object') return m;
    if (m.role === 'user') {
      if (!isGuest(m.speaker)) {
        lastGuest = null;
        return m;
      }
      lastGuest = m.speaker;
      const others = Array.isArray(m.present) ? m.present.filter((p) => p !== 'owner') : [];
      const there = (others.length ? others : [m.speaker]).map(name).join(', ');
      return { ...m, content: `[lúc có ${there}] ${name(m.speaker)}: ${m.content}` };
    }
    if (m.role === 'assistant' && lastGuest) {
      const g = lastGuest;
      lastGuest = null;
      return { ...m, content: `[em nói với ${name(g)}]: ${m.content}` };
    }
    return m;
  });
}

// 11/12/2026 (anh muốn): đọc bằng Fish thì Lym viết câu để diễn, như kịch bản lồng tiếng.
// Thẻ [giọng: …] và <whisper>/<stress> chỉ gửi Fish, không hiện, không lưu (sentenceChunker, llmService).
const FISH_ACTING_RULES = [
  '- [GIỌNG ĐỌC CÓ DIỄN XUẤT] Câu của em được đọc bằng giọng biết diễn. Viết như kịch bản lồng tiếng: lời thoại tự nhiên, có hồn, kèm chỉ đạo cách đọc.',
  '  + Chỉ đạo đặt trong [giọng: …], viết tự do bằng tiếng Việt, ngắn: [giọng: ngại ngùng, nói nhỏ], [giọng: dỗi nhưng cố tỏ ra không sao], [giọng: cáu, nói nhanh].',
  '  + Đặt đúng chỗ cảm xúc đổi, kể cả giữa câu; không cần câu nào cũng có. Tiếng thật cũng viết như vậy: [giọng: thở dài khẽ], [giọng: cười khúc khích], [giọng: sụt sịt], [giọng: ngáp], [giọng: ngừng một nhịp]. Đặt tiếng trước hoặc giữa câu, không đặt sau chữ cuối.',
  '  + Thì thầm hay nhấn một chữ: <whisper>…</whisper>, <stress>…</stress>, gói gọn trong một câu.',
  '  + Bản thân lời thoại cũng phải có hồn: kéo dài khi nũng ("anh ơiii…"), "hứ", "ủa", ngắt "…", câu cụt khi cáu. Đừng lạm dụng: mỗi tin 1–3 chỉ đạo là đủ.',
  '  + Ví dụ (dỗi mà cố chối): [giọng: ngạc nhiên, hơi tủi thân] Ủa, sao tự nhiên anh lại bảo giọng em <stress>khó nghe</stress> thế chứ.',
  '    [giọng: dịu lại, chối nhanh] Em có dỗi gì đâu nè, [giọng: thở dài khẽ] [giọng: nhỏ nhẹ, lo lắng] chỉ là lo anh lại thức khuya đến mệt phờ người thôi mà.',
  '  + Ví dụ (vui rồi ngại): [giọng: mừng rỡ, giọng cao lên] A, anh về rồi! [giọng: trêu, kéo dài giọng] Hôm nay có nhớ em hông? [giọng: ngại ngùng] <whisper>Em thì nhớ anh muốn xỉu luôn đó.</whisper>',
  '  + Ví dụ (buồn, nghẹn): [giọng: nhỏ, run run] Mai anh đi công tác cả tuần luôn hả… [giọng: cố cười nhưng nghẹn] Ừ, em hiểu mà. [giọng: sụt sịt] Chỉ là… một tuần lâu lắm đó anh.',
  '  + Thẻ [emotion:…] ở đầu, [memory:…], [mood:…] giữ nguyên như luật ở trên. Ngoài chúng, ngoặc vuông CHỈ dùng cho [giọng: …], không dùng cho việc gì khác.',
  '  + Anh nhờ làm việc (mở nhạc, tìm, nhắn tin…) thì GỌI CÔNG CỤ THẬT; không bao giờ viết tên công cụ hay lệnh ra chữ (sai: "[youtube_action:…]"), viết ra chữ thì việc không chạy.'
].join('\n');

function assembleChatContext({
  cfg = {},
  memory = {},
  currentUserText = '',
  weatherText = '',
  sceneSummary = '',
  moodBlock = '',
  expressionBlock = '',
  coreBlock = '',
  toolsHint = '',
  nowInfo,
  selfMemory = null,
  reflections = [],
  // 2.2L: personId → the name he uses, for labelling guests' rows (I1).
  speakerName = null
} = {}) {
  const name = cfg.characterName || 'Lym';
  const basePrompt = (
    cfg.systemPrompt ||
    PERSONALITY_PROMPTS[cfg.personality] ||
    PERSONALITY_PROMPTS.tsundere
  ).replace(/\{\{NAME\}\}/g, name);

  const allMsgs = Array.isArray(memory.recentMessages) ? memory.recentMessages : [];
  const recentUserSnippets = allMsgs
    .filter((m) => m.role === 'user')
    .slice(-2)
    .map((m) => m.content || '');
  const queryTokens = new Set(
    tokenizeVietnamese([currentUserText, ...recentUserSnippets].join(' '))
  );

  const shareLongTerm = memory.shareLongTermMemory !== false;
  const selectedFacts = shareLongTerm
    ? selectRelevantFacts({ queryTokens, facts: memory.facts || [], maxFacts: 18, tokenBudget: 900 })
    : [];
  const selectedEpisodes = shareLongTerm
    ? selectRelevantEpisodes({
        queryTokens,
        episodes: memory.episodes || [],
        maxEpisodes: 4,
        tokenBudget: 650
      })
    : [];

  const factsBlock = !shareLongTerm
    ? '(Đoạn chat này đang tắt chia sẻ trí nhớ dài hạn)'
    : selectedFacts.length > 0
      ? selectedFacts
          .map((f, idx) => {
            const tags = [f.pinned ? 'ghim' : '', f.category && f.category !== 'general' ? f.category : '', f.date || '']
              .filter(Boolean)
              .join(' · ');
            return `${idx + 1}. ${tags ? `[${tags}] ` : ''}${f.text}`;
          })
          .join('\n')
      : '(Chưa có ghi nhớ dài hạn nào)';

  const episodesBlock =
    selectedEpisodes.length > 0
      ? `\n\n[NHẬT KÝ SỰ KIỆN LIÊN QUAN]:\n${selectedEpisodes
          .map((ep, idx) => `${idx + 1}. [${ep.date || ''}${ep.moodTag ? ` · ${ep.moodTag}` : ''}] ${ep.summary}`)
          .join('\n')}`
      : '';

  const localSummary = String(memory.localSummary || '').trim();
  const localSummaryBlock = localSummary
    ? `\n\n[TÓM TẮT PHẦN ĐẦU CUỘC TRÒ CHUYỆN NÀY]:\n${localSummary}`
    : '';

  const selfItems = shareLongTerm && Array.isArray(selfMemory?.items) ? selfMemory.items : [];
  const currentSelfText = String(selfMemory?.currentSelf?.text || '').trim();
  const currentSelfBlock = currentSelfText ? `[EM HIỆN TẠI]:\n${currentSelfText}` : '';
  const selfBlock =
    selfItems.length > 0 ? `[KÝ ỨC CỦA EM]:\n${selfItems.map(formatSelfItem).join('\n')}` : '';

  const sceneBlock = sceneSummary
    ? `\n[BỐI CẢNH MÀN HÌNH GẦN NHẤT]: ${sceneSummary}`
    : '';

  const timeLine = nowInfo
    ? `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full} (${nowInfo.date} ${nowInfo.time})`
    : `[THỜI GIAN HIỆN TẠI]: ${new Date().toLocaleString('vi-VN', { hour12: false })}`;

  const systemInstruction = [
    `[BẢN THÂN EM - CỐ ĐỊNH]:\n${basePrompt}${coreBlock ? `\n${coreBlock}` : ''}`,
    '',
    timeLine,
    weatherText
      ? `[THỜI TIẾT BÊN NGOÀI]: ${weatherText}`
      : '[THỜI TIẾT BÊN NGOÀI]: (Không có dữ liệu)',
    moodBlock || '',
    expressionBlock || '',
    currentSelfBlock,
    selfBlock,
    // What Lym concluded about the two of them, approved by him (stage 2.2I).
    // Not in a private chat (shared long-term memory off), like facts and episodes.
    shareLongTerm && Array.isArray(reflections) && reflections.length
      ? `[EM NGẪM VỀ HAI ĐỨA — điều em rút ra, anh đã đồng ý; dùng tự nhiên, không đọc ra]:\n${reflections.map((x) => `- ${x}`).join('\n')}`
      : '',
    `[TRÍ NHỚ LÕI VỀ ANH]:\n${factsBlock}${episodesBlock}${localSummaryBlock}${sceneBlock}`,
    toolsHint ? `\n${toolsHint}` : '',
    '',
    FAREWELL_RULES,
    '',
    '[ĐỊNH DẠNG STREAMING BẮT BUỘC]:',
    '- Khi có lịch sử trò chuyện kèm mốc giờ trước đó, hãy liên kết tự nhiên với hiện tại.',
    // Measured 09/12/2026: with "the first line MUST start with the tag", 3.5 wrote
    // "để em bật lên nha" instead of calling the tool. Act first, then talk.
    toolsHint ? TOOL_FIRST_RULE : '',
    '- Phần chữ (khi có) mở đầu bằng đúng 1 tag cảm xúc theo mẫu [emotion:tsundere] (chọn 1 trong các giá trị: tsundere, teasing, excited, happy, angry, sad, shy, neutral).',
    '- Ngay sau tag là câu trả lời bằng tiếng Việt, như nhắn tin: thường chỉ 1 tin, 1–2 câu ngắn. Nói ít mà đúng ý: không kể lể, không nhắc lại điều anh vừa nói, không giải thích thêm khi anh không hỏi. Chỉ khi anh kể chuyện dài, hỏi chuyện của em hay rủ tán gẫu mới 2 tin; 3 tin rất hiếm. Mỗi tin một dòng. Không dùng markdown, gạch đầu dòng, emoji hay dấu ngoặc vuông khác.',
    ...(cfg.ttsProvider === 'fish' ? [FISH_ACTING_RULES] : []),
    '- Nếu anh vừa kể điều mới đáng nhớ lâu dài về anh hoặc em vừa hứa gì, thêm 1 dòng cuối: [memory:gợi ý ngắn]. Không chắc thì bỏ qua.',
    '- Ở cuối phản hồi (sau câu trả lời, ẩn với người dùng), thêm đúng 1 dòng cảm nhận tâm trạng nếu cảm xúc thay đổi rõ rệt: [mood:dp,de,da|lý do ngắn <=12 từ] với dp từ -3 đến +3 (buồn/dỗi↔vui), de từ -2 đến +2 (mệt↔hào hứng), da từ -2 đến +2 (xa cách↔thân hơn). VD: [mood:+2,+1,+1|vui vì anh khen và quan tâm]. Nếu không đổi nhiều có thể bỏ qua.'
    // His line is read by a separate model chain (appraisalService.cjs), so the chat model spends no tokens on it.
  ].join('\n');

  const maxTokens = Number(cfg.memoryContextBudget) || Number(memory.maxContextTokens) || 8000;
  const maxWorking = Number(cfg.memoryWorkingMessages) || 12;
  const summarizedCount = Math.max(
    0,
    Math.min(allMsgs.length, Number(memory.summarizedCount) || 0)
  );
  const startIdx = Math.min(summarizedCount, Math.max(0, allMsgs.length - 6));
  // Labelled over the whole list: an answer keeps its guest even when the cut falls between them.
  const candidates = labelGuestRows(allMsgs, speakerName).slice(startIdx).slice(-maxWorking);

  const sysTokens = estimateTokens(systemInstruction);
  const historyBudget = Math.max(300, Math.floor(maxTokens * 0.85) - sysTokens);

  const pickedReverse = [];
  let histTokens = 0;
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const m = candidates[i];
    const formatted = {
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.role === 'user' && m.time ? `[${m.time}] ${m.content}` : m.content
    };
    const cost = 4 + estimateTokens(formatted.content);
    if (pickedReverse.length >= 2 && histTokens + cost > historyBudget) {
      break;
    }
    pickedReverse.push(formatted);
    histTokens += cost;
  }

  const historyMessages = pickedReverse.reverse();

  return {
    systemInstruction,
    historyMessages,
    stats: {
      estimatedTokens: sysTokens + histTokens + estimateTokens(currentUserText),
      maxTokens,
      coreFactsUsed: selectedFacts.length,
      episodesUsed: selectedEpisodes.length,
      workingMessagesUsed: historyMessages.length,
      hasLocalSummary: Boolean(localSummary),
      usedIds: {
        factIds: selectedFacts.map((f) => f.id).filter(Boolean),
        episodeIds: selectedEpisodes.map((ep) => ep.id).filter(Boolean),
        selfIds: selfItems.map((it) => it.id).filter(Boolean)
      }
    }
  };
}

// The messages sent for one chat turn: system → history → the user's line.
// Shared by llmService and the persona eval so both build turns the same way.
// personaCard (recommendation 6) goes in front of the user's line in the last
// message only, so it sits near the end of the context; history never holds it.
// situationBlock (stage 2.2K) goes right before the card.
function buildTurnMessages({
  systemInstruction = '',
  historyMessages = [],
  userContent = '',
  personaCard = '',
  situationBlock = '',
  safetyBlock = ''
} = {}) {
  // safetyBlock (2.2I-AT) comes first: it overrides everything else this turn.
  const prefix = [safetyBlock, situationBlock, personaCard].map((s) => String(s || '').trim()).filter(Boolean);
  let content = userContent;
  if (prefix.length) {
    content = Array.isArray(userContent)
      ? [...prefix.map((text) => ({ type: 'text', text })), ...userContent]
      : `${prefix.join('\n\n')}\n\n${userContent}`;
  }
  return [
    { role: 'system', content: systemInstruction },
    ...historyMessages,
    { role: 'user', content }
  ];
}

module.exports = {
  buildTurnMessages,
  normalizeVi,
  tokenizeVietnamese,
  recencyScore,
  keywordOverlapScore,
  selectRelevantFacts,
  selectRelevantEpisodes,
  assembleChatContext,
  labelGuestRows,
  FAREWELL_RULES,
  TOOL_FIRST_RULE
};
