const fs = require('fs');
const path = require('path');
const { DATA_DIR, PERSONALITY_PROMPTS, modernizePrompt } = require('./configStore.cjs');
const { estimateTokens } = require('./usageTracker.cjs');
const { normalizeVi, tokenizeVietnamese } = require('./contextAssembler.cjs');
const { normalizeSliders } = require('./personaExpression.cjs');

const MAX_MESSAGES_PER_CONV = 200;
const MAX_FACTS_PER_CHAR = 80;
const MAX_PINNED_FACTS = 30;
const EXTRACT_BATCH_MESSAGES = 10;
const MAX_PENDING_HINTS = 10;
const MEMORY_LOG_MAX_RUNS = 30;
const VALID_FACT_SOURCES = new Set(['user', 'auto', 'hint']);
const MAX_EPISODES_PER_CHAR = 120;
const MAX_CONTEXT_TOKENS = 8000;
const VALID_CATEGORIES = new Set(['profile', 'preference', 'relationship', 'rule', 'general']);
const MAX_PERSONA_HISTORY = 10;
// Fields that make up "who she is": a change to any of them saves the old
// version so it can be restored (recommendation 12: change must be reversible).
const PERSONA_FIELDS = ['personality', 'systemPrompt', 'expressionOpenness', 'expressionTeasing'];
const PRESETS = ['tsundere', 'sweet', 'funny'];

function normalizePersonaHistory(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((v) => v && typeof v.id === 'string' && v.id && PRESETS.includes(v.personality))
    .slice(0, MAX_PERSONA_HISTORY)
    .map((v) => {
      const sliders = normalizeSliders({ openness: v.expressionOpenness, teasing: v.expressionTeasing }, v.personality);
      return {
        id: v.id,
        savedAt: Number(v.savedAt) || 0,
        personality: v.personality,
        systemPrompt: String(v.systemPrompt || ''),
        expressionOpenness: sliders.openness,
        expressionTeasing: sliders.teasing
      };
    });
}

function sanitizeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

// Who a memory is about / who said it / who may hear it (stage 2.2L, spec
// nhan-cach-nhieu-vai §8.3–8.4). Old records have none of these: they default
// to the most private values, so nothing old ever reaches a guest.
const OWNER_ID = 'owner';
const MAX_KNOWN_BY = 8;
const VALID_AUDIENCES = new Set(['owner', 'family', 'anyone']);
const VALID_SENSITIVITIES = new Set(['normal', 'high']);
const VALID_HEARD_IN = new Set(['chat', 'guest']);
const VALID_AUDIENCE_BY = new Set(['lym', 'owner']);

// A fact whose text changed is not the fact Lym labelled: back to `owner`,
// unlabelled, so the next background run looks at it again. Only Lym's own
// labels are dropped: one he set by hand stays (spec §24.2: never re-labelled),
// and so does a value set by other code.
function dropStaleAudience(fact) {
  if (!fact || fact.audienceBy !== 'lym') return fact;
  const next = { ...fact, audience: 'owner', sensitivity: 'high', classifiedAt: 0 };
  delete next.audienceBy;
  delete next.classifyAttempts;
  return next;
}

function personIdOr(value, fallback = OWNER_ID) {
  return (typeof value === 'string' && sanitizeId(value)) || fallback;
}

// Unique sanitized ids, at most `cap`; missing, broken or empty → ['owner'].
function personIdList(value, cap = MAX_KNOWN_BY) {
  if (!Array.isArray(value)) return [OWNER_ID];
  const out = [];
  for (const v of value) {
    const id = typeof v === 'string' ? sanitizeId(v) : '';
    if (id && !out.includes(id)) out.push(id);
    if (out.length >= cap) break;
  }
  return out.length > 0 ? out : [OWNER_ID];
}

// A conversation row the owner alone said or heard. Rows without `present`
// (every row before 2.2L) are his. A guest speaker, or a `present` that is
// not a list, is never counted as his (the closed side).
function isOwnerOnlyRow(row) {
  if (!row || typeof row !== 'object') return false;
  if (row.speaker != null && row.speaker !== '' && row.speaker !== OWNER_ID) return false;
  if (row.present == null) return true;
  if (!Array.isArray(row.present)) return false;
  return row.present.every((p) => p === OWNER_ID);
}

// Keep every pinned fact; trim normal facts so the total stays within the cap.
// Facts the user wrote by hand (source 'user') go last; among the rest, the lowest
// importance goes first, then the oldest. Original order is kept.
function capFacts(facts) {
  if (!Array.isArray(facts) || facts.length <= MAX_FACTS_PER_CHAR) return facts;
  const pinnedCount = facts.filter((f) => f.pinned).length;
  const keepUnpinned = Math.max(0, MAX_FACTS_PER_CHAR - pinnedCount);
  const keep = new Set(
    facts
      .map((f, idx) => ({ f, idx }))
      .filter((x) => !x.f.pinned)
      .sort((a, b) => {
        const own = (b.f.source === 'user' ? 1 : 0) - (a.f.source === 'user' ? 1 : 0);
        if (own !== 0) return own;
        const imp = (Number(b.f.importance) || 3) - (Number(a.f.importance) || 3);
        if (imp !== 0) return imp;
        return (Number(b.f.updatedAt) || 0) - (Number(a.f.updatedAt) || 0);
      })
      .slice(0, keepUnpinned)
      .map((x) => x.idx)
  );
  return facts.filter((f, idx) => f.pinned || keep.has(idx));
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch {
    // ignore parse errors
  }
  return fallback;
}

function writeJsonAtomic(filePath, data) {
  ensureDir(path.dirname(filePath));
  const json = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.tmp`;
  try {
    fs.writeFileSync(tmpPath, json, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    fs.writeFileSync(filePath, json, 'utf-8');
  }
}

function deriveSnippet(messages = []) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const content = String(messages[i]?.content || '').trim();
    if (content) return content.replace(/\s+/g, ' ').slice(0, 90);
  }
  return '';
}

function isAutoTitleCandidate(title) {
  const t = String(title || '').trim();
  return !t || t === 'Cuộc trò chuyện mới' || t === 'Cuộc trò chuyện chính';
}

function isRealUserMessage(text) {
  const s = String(text || '').trim();
  return Boolean(s && !s.startsWith('(') && !s.startsWith('[Quan sát'));
}

function createCharacterStore({
  dataDir = DATA_DIR,
  legacyMemoryPath = path.join(DATA_DIR, 'memory.json')
} = {}) {
  const charsRoot = path.join(dataDir, 'characters');
  const rootIndexPath = path.join(charsRoot, 'index.json');

  function charDir(charId) {
    return path.join(charsRoot, sanitizeId(charId));
  }

  function profilePath(charId) {
    return path.join(charDir(charId), 'profile.json');
  }

  function memPath(charId) {
    return path.join(charDir(charId), 'memory.json');
  }

  function convsDir(charId) {
    return path.join(charDir(charId), 'conversations');
  }

  function convIndexPath(charId) {
    return path.join(convsDir(charId), 'index.json');
  }

  function convFilePath(charId, convId) {
    return path.join(convsDir(charId), `${sanitizeId(convId)}.json`);
  }

  function normalizeProfile(raw = {}, globalCfg = {}) {
    const personality = ['tsundere', 'sweet', 'funny'].includes(raw.personality)
      ? raw.personality
      : globalCfg.personality || 'tsundere';
    const sliders = normalizeSliders(
      { openness: raw.expressionOpenness, teasing: raw.expressionTeasing },
      personality
    );
    return {
      id: sanitizeId(raw.id) || 'char_default',
      name: String(raw.name || globalCfg.characterName || 'Lym').trim() || 'Lym',
      badgePrefix:
        String(raw.badgePrefix || globalCfg.badgePrefix || 'Gatebox').trim() || 'Gatebox',
      avatar: typeof raw.avatar === 'string' ? raw.avatar : '',
      personality,
      systemPrompt:
        typeof raw.systemPrompt === 'string' && raw.systemPrompt.trim()
          ? modernizePrompt(raw.systemPrompt)
          : globalCfg.systemPrompt || PERSONALITY_PROMPTS[personality] || PERSONALITY_PROMPTS.tsundere,
      vrmPath: typeof raw.vrmPath === 'string' ? raw.vrmPath : globalCfg.defaultVrmPath || '',
      voiceOverride: Boolean(raw.voiceOverride),
      ttsProvider: ['fish', 'vieneu', 'minimax'].includes(raw.ttsProvider)
        ? raw.ttsProvider
        : globalCfg.ttsProvider || 'minimax',
      minimaxVoiceId:
        String(raw.minimaxVoiceId || globalCfg.minimaxVoiceId || 'Vietnamese_kindhearted_girl').trim(),
      minimaxVoiceName: String(raw.minimaxVoiceName || globalCfg.minimaxVoiceName || '').trim(),
      minimaxSpeed: Number(raw.minimaxSpeed) || Number(globalCfg.minimaxSpeed) || 1.0,
      // Để trống = dùng giọng Fish chung (áp lúc đọc trong loadRuntimeTtsConfig), không chép cứng.
      fishVoiceId: String(raw.fishVoiceId || '').trim(),
      fishVoiceName: String(raw.fishVoiceName || '').trim(),
      vieneuVoice: String(raw.vieneuVoice || globalCfg.vieneuVoice || 'Trúc Ly').trim(),
      activeConversationId: sanitizeId(raw.activeConversationId) || '',
      createdAt: Number(raw.createdAt) || Date.now(),
      expressionOpenness: sliders.openness,
      expressionTeasing: sliders.teasing,
      personaHistory: normalizePersonaHistory(raw.personaHistory)
    };
  }

  function normalizeFact(f, idx = 0) {
    const text = String(f?.text || '').trim();
    if (!text) return null;
    const rawCat = String(f?.category || 'general').trim().toLowerCase();
    const imp = Math.max(1, Math.min(5, Math.round(Number(f?.importance) || 3)));
    return {
      id: sanitizeId(f?.id) || `fact_${Date.now()}_${idx}`,
      text,
      date: String(f?.date || '').trim(),
      category: VALID_CATEGORIES.has(rawCat) ? rawCat : 'general',
      pinned: Boolean(f?.pinned),
      importance: imp,
      updatedAt: Number(f?.updatedAt) || (f?.date ? Date.parse(f.date) : 0) || Date.now(),
      source: VALID_FACT_SOURCES.has(f?.source) ? f.source : 'auto',
      about: personIdOr(f?.about),
      saidBy: personIdOr(f?.saidBy),
      knownBy: personIdList(f?.knownBy),
      audience: VALID_AUDIENCES.has(f?.audience) ? f.audience : 'owner',
      sensitivity: VALID_SENSITIVITIES.has(f?.sensitivity) ? f.sensitivity : 'high',
      heardIn: VALID_HEARD_IN.has(f?.heardIn) ? f.heardIn : 'chat',
      // Who set `audience` (§24.2): 'lym' (background labelling) or 'owner'
      // (by hand, never re-labelled). Absent = nobody yet.
      ...(VALID_AUDIENCE_BY.has(f?.audienceBy) ? { audienceBy: f.audienceBy } : {}),
      classifiedAt: Number.isFinite(f?.classifiedAt) && f.classifiedAt > 0 ? f.classifiedAt : 0,
      // How many answered batches left this fact out (kept only while > 0).
      ...(Number.isInteger(f?.classifyAttempts) && f.classifyAttempts > 0 ? { classifyAttempts: Math.min(f.classifyAttempts, 99) } : {})
    };
  }

  function normalizeEpisode(ep, idx = 0) {
    const summary = String(ep?.summary || '').trim();
    if (!summary) return null;
    const imp = Math.max(1, Math.min(5, Math.round(Number(ep?.importance) || 3)));
    const keywords = Array.isArray(ep?.keywords)
      ? ep.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 12)
      : [];
    return {
      id: sanitizeId(ep?.id) || `ep_${Date.now()}_${idx}`,
      conversationId: sanitizeId(ep?.conversationId) || '',
      date: String(ep?.date || '').trim(),
      ts: Number(ep?.ts) || Date.now(),
      summary,
      keywords,
      moodTag: String(ep?.moodTag || 'neutral').trim().toLowerCase() || 'neutral',
      importance: imp,
      participants: personIdList(ep?.participants)
    };
  }

  function trimEpisodesCap(episodes) {
    if (episodes.length <= MAX_EPISODES_PER_CHAR) return episodes;
    // Evict lowest importance & oldest first, then preserve chronological order
    const ranked = episodes
      .map((ep, idx) => ({ ep, idx }))
      .sort((a, b) => {
        if (a.ep.importance !== b.ep.importance) return b.ep.importance - a.ep.importance;
        return (Number(b.ep.ts) || 0) - (Number(a.ep.ts) || 0);
      })
      .slice(0, MAX_EPISODES_PER_CHAR)
      .sort((a, b) => (Number(a.ep.ts) || 0) - (Number(b.ep.ts) || 0))
      .map((x) => x.ep);
    return ranked;
  }

  function readCharMemory(charId) {
    const raw = readJsonSafe(memPath(charId), { facts: [], episodes: [] });
    const facts = Array.isArray(raw?.facts)
      ? capFacts(raw.facts.map((f, i) => normalizeFact(f, i)).filter(Boolean))
      : [];
    const episodes = Array.isArray(raw?.episodes)
      ? trimEpisodesCap(raw.episodes.map((e, i) => normalizeEpisode(e, i)).filter(Boolean))
      : [];
    return { facts, episodes };
  }

  function writeCharMemory(charId, mem) {
    const safe = {
      facts: Array.isArray(mem?.facts)
        ? capFacts(mem.facts.map((f, i) => normalizeFact(f, i)).filter(Boolean))
        : [],
      episodes: Array.isArray(mem?.episodes)
        ? trimEpisodesCap(mem.episodes.map((e, i) => normalizeEpisode(e, i)).filter(Boolean))
        : []
    };
    writeJsonAtomic(memPath(charId), safe);
    return safe;
  }

  function writeConversationFile(charId, conv) {
    const msgs = Array.isArray(conv.messages) ? conv.messages.slice(-MAX_MESSAGES_PER_CONV) : [];
    const rawSumCount = Number(conv.summarizedCount) || 0;
    const safe = {
      id: sanitizeId(conv.id),
      title: String(conv.title || 'Cuộc trò chuyện mới').trim() || 'Cuộc trò chuyện mới',
      createdAt: Number(conv.createdAt) || Date.now(),
      updatedAt: Number(conv.updatedAt) || Date.now(),
      shareLongTermMemory: conv.shareLongTermMemory !== false,
      localSummary: typeof conv.localSummary === 'string' ? conv.localSummary : '',
      summarizedCount: Math.max(0, Math.min(msgs.length, Math.round(rawSumCount))),
      extractedUntilTs: Number(conv.extractedUntilTs) || 0,
      // true for conversations created after the memory upgrade: every message is
      // extracted. Older conversations skip their backlog (only the latest batch).
      trackedFromStart: conv.trackedFromStart === true,
      pendingHints: Array.isArray(conv.pendingHints)
        ? conv.pendingHints.map((h) => String(h || '').trim()).filter(Boolean).slice(-MAX_PENDING_HINTS)
        : [],
      messages: msgs
    };
    writeJsonAtomic(convFilePath(charId, safe.id), safe);
    return safe;
  }

  function buildMetaFromConv(conv) {
    return {
      id: conv.id,
      title: conv.title,
      createdAt: conv.createdAt,
      updatedAt: conv.updatedAt,
      lastSnippet: deriveSnippet(conv.messages),
      messageCount: conv.messages.length,
      shareLongTermMemory: conv.shareLongTermMemory !== false
    };
  }

  function readConvIndex(charId) {
    const list = readJsonSafe(convIndexPath(charId), []);
    if (!Array.isArray(list)) return [];
    return list
      .filter((c) => c && c.id)
      .sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  }

  function writeConvIndex(charId, list) {
    const sorted = [...list].sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
    writeJsonAtomic(convIndexPath(charId), sorted);
    return sorted;
  }

  function createNewConversationRecord(charId, { title = 'Cuộc trò chuyện mới', shareLongTermMemory = true } = {}) {
    const now = Date.now();
    const conv = writeConversationFile(charId, {
      id: makeId('conv'),
      title,
      createdAt: now,
      updatedAt: now,
      shareLongTermMemory: shareLongTermMemory !== false,
      localSummary: '',
      trackedFromStart: true,
      messages: []
    });
    const list = readConvIndex(charId);
    list.unshift(buildMetaFromConv(conv));
    writeConvIndex(charId, list);
    return conv;
  }

  function ensureCharacterConversations(charId, globalCfg = {}) {
    const prof = normalizeProfile(readJsonSafe(profilePath(charId), { id: charId }), globalCfg);
    let list = readConvIndex(charId);
    if (list.length === 0) {
      const created = createNewConversationRecord(charId, { title: 'Cuộc trò chuyện mới' });
      prof.activeConversationId = created.id;
      writeJsonAtomic(profilePath(charId), prof);
      return { profile: prof, conversations: readConvIndex(charId) };
    }

    let activeId = prof.activeConversationId;
    const existsInIndex = list.some((c) => c.id === activeId);
    if (!activeId || !existsInIndex || !fs.existsSync(convFilePath(charId, activeId))) {
      const valid = list.find((c) => fs.existsSync(convFilePath(charId, c.id)));
      if (valid) {
        activeId = valid.id;
      } else {
        const created = createNewConversationRecord(charId, { title: 'Cuộc trò chuyện mới' });
        activeId = created.id;
        list = readConvIndex(charId);
      }
      prof.activeConversationId = activeId;
      writeJsonAtomic(profilePath(charId), prof);
    }

    return { profile: prof, conversations: list };
  }

  function recoverIndexFromDisk(prevIdx = null) {
    let dirs = [];
    try {
      dirs = fs
        .readdirSync(charsRoot, { withFileTypes: true })
        .filter((d) => d.isDirectory() && sanitizeId(d.name) === d.name)
        .map((d) => d.name)
        .filter((id) => fs.existsSync(profilePath(id)));
    } catch {
      return null;
    }
    if (dirs.length === 0) return null;
    const order = dirs
      .map((id) => ({ id, createdAt: Number(readJsonSafe(profilePath(id), {})?.createdAt) || 0 }))
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((x) => x.id);
    const prevActive = sanitizeId(prevIdx?.activeCharacterId);
    const activeId = order.includes(prevActive)
      ? prevActive
      : order.includes('char_default')
        ? 'char_default'
        : order[0];
    const rebuilt = { version: 1, activeCharacterId: activeId, order };
    writeJsonAtomic(rootIndexPath, rebuilt);
    return rebuilt;
  }

  function ensureInitialized(globalCfg = {}) {
    const idx = readJsonSafe(rootIndexPath, null);
    if (idx && Array.isArray(idx.order) && idx.order.length > 0) {
      const validOrder = idx.order.filter((id) =>
        fs.existsSync(profilePath(sanitizeId(id)))
      );
      if (validOrder.length > 0) {
        const activeId = validOrder.includes(idx.activeCharacterId)
          ? idx.activeCharacterId
          : validOrder[0];
        if (validOrder.length !== idx.order.length || activeId !== idx.activeCharacterId) {
          writeJsonAtomic(rootIndexPath, {
            version: 1,
            activeCharacterId: activeId,
            order: validOrder
          });
        }
        return { version: 1, activeCharacterId: activeId, order: validOrder };
      }
    }

    // index.json hỏng/mất nhưng thư mục nhân vật vẫn còn => dựng lại index,
    // tuyệt đối không chạy migrate (sẽ ghi đè trí nhớ & đoạn chat của char_default).
    const recovered = recoverIndexFromDisk(idx);
    if (recovered) return recovered;

    // Fresh initialization or migration from legacy memory.json + globalCfg
    ensureDir(charsRoot);
    const defaultId = 'char_default';
    const now = Date.now();
    const legacy = readJsonSafe(legacyMemoryPath, null);
    const legacyFacts = Array.isArray(legacy?.facts) ? legacy.facts : [];
    const legacyMsgs = Array.isArray(legacy?.recentMessages) ? legacy.recentMessages : [];

    const firstRealUser = legacyMsgs.find((m) => m.role === 'user' && isRealUserMessage(m.content));
    const initialTitle = firstRealUser
      ? String(firstRealUser.content).replace(/\s*\[kèm ảnh màn hình\]/i, '').trim().slice(0, 48)
      : legacyMsgs.length > 0
        ? 'Cuộc trò chuyện chính'
        : 'Cuộc trò chuyện mới';

    const convId = 'conv_initial';
    const convMessages = legacyMsgs.map((m, i) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
      time: m.time || '',
      date: m.date || '',
      ts: Number(m.ts) || now - (legacyMsgs.length - i) * 1000
    }));

    const prof = normalizeProfile(
      {
        id: defaultId,
        name: globalCfg.characterName || 'Lym',
        badgePrefix: globalCfg.badgePrefix || 'Gatebox',
        personality: globalCfg.personality || 'tsundere',
        systemPrompt: globalCfg.systemPrompt,
        vrmPath: globalCfg.defaultVrmPath || '',
        voiceOverride: false,
        ttsProvider: globalCfg.ttsProvider,
        minimaxVoiceId: globalCfg.minimaxVoiceId,
        minimaxVoiceName: globalCfg.minimaxVoiceName,
        minimaxSpeed: globalCfg.minimaxSpeed,
        vieneuVoice: globalCfg.vieneuVoice,
        activeConversationId: convId,
        createdAt: now
      },
      globalCfg
    );

    writeJsonAtomic(profilePath(defaultId), prof);
    writeCharMemory(defaultId, { facts: legacyFacts, episodes: [] });
    const conv = writeConversationFile(defaultId, {
      id: convId,
      title: initialTitle,
      createdAt: now,
      updatedAt: now,
      shareLongTermMemory: true,
      localSummary: '',
      messages: convMessages
    });
    writeConvIndex(defaultId, [buildMetaFromConv(conv)]);

    const rootIdx = { version: 1, activeCharacterId: defaultId, order: [defaultId] };
    writeJsonAtomic(rootIndexPath, rootIdx);
    return rootIdx;
  }

  function getCharacter(id, globalCfg = {}) {
    const cleanId = sanitizeId(id);
    if (!cleanId || !fs.existsSync(profilePath(cleanId))) return null;
    const raw = readJsonSafe(profilePath(cleanId), null);
    if (!raw) return null;
    return normalizeProfile({ ...raw, id: cleanId }, globalCfg);
  }

  function listCharacters(globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const characters = idx.order
      .map((id) => getCharacter(id, globalCfg))
      .filter(Boolean);
    return {
      characters,
      activeCharacterId: idx.activeCharacterId
    };
  }

  function getActiveCharacter(globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const { profile } = ensureCharacterConversations(idx.activeCharacterId, globalCfg);
    return profile;
  }

  function createCharacter(payload = {}, globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const id = makeId('char');
    const now = Date.now();
    const prof = normalizeProfile(
      {
        ...payload,
        id,
        vrmPath: payload.vrmPath !== undefined ? payload.vrmPath : globalCfg.defaultVrmPath || '',
        createdAt: now
      },
      globalCfg
    );
    writeJsonAtomic(profilePath(id), prof);
    writeCharMemory(id, { facts: [], episodes: [] });
    const conv = createNewConversationRecord(id, { title: 'Cuộc trò chuyện mới' });
    prof.activeConversationId = conv.id;
    writeJsonAtomic(profilePath(id), prof);

    idx.order.push(id);
    if (payload.setActive !== false) {
      idx.activeCharacterId = id;
    }
    writeJsonAtomic(rootIndexPath, idx);

    return {
      character: prof,
      ...listCharacters(globalCfg)
    };
  }

  function updateCharacter(id, patch = {}, globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const cleanId = sanitizeId(id);
    const existing = getCharacter(cleanId, globalCfg);
    if (!existing) {
      return { ok: false, error: 'Không tìm thấy nhân vật.' };
    }
    const allowed = [
      'name',
      'badgePrefix',
      'avatar',
      'personality',
      'systemPrompt',
      'vrmPath',
      'voiceOverride',
      'ttsProvider',
      'minimaxVoiceId',
      'minimaxVoiceName',
      'minimaxSpeed',
      'fishVoiceId',
      'fishVoiceName',
      'vieneuVoice',
      'expressionOpenness',
      'expressionTeasing'
    ];
    const nextRaw = { ...existing };
    for (const k of allowed) {
      if (patch[k] !== undefined) {
        nextRaw[k] = patch[k];
      }
    }
    const updated = normalizeProfile(nextRaw, globalCfg);
    if (PERSONA_FIELDS.some((k) => updated[k] !== existing[k])) {
      const snapshot = { id: makeId('pv'), savedAt: Date.now() };
      for (const k of PERSONA_FIELDS) snapshot[k] = existing[k];
      updated.personaHistory = [snapshot, ...existing.personaHistory].slice(0, MAX_PERSONA_HISTORY);
    }
    writeJsonAtomic(profilePath(cleanId), updated);
    return {
      ok: true,
      character: updated,
      ...listCharacters(globalCfg),
      activeCharacterId: idx.activeCharacterId
    };
  }

  // Puts back an older personality version; the current one is saved first,
  // so a restore can itself be undone.
  function restorePersonaVersion(id, versionId, globalCfg = {}) {
    const existing = getCharacter(sanitizeId(id), globalCfg);
    if (!existing) return { ok: false, error: 'Không tìm thấy nhân vật.' };
    const version = existing.personaHistory.find((v) => v.id === versionId);
    if (!version) return { ok: false, error: 'Không tìm thấy phiên bản này.' };
    const patch = {};
    for (const k of PERSONA_FIELDS) patch[k] = version[k];
    return updateCharacter(existing.id, patch, globalCfg);
  }

  function duplicateCharacter(id, globalCfg = {}) {
    ensureInitialized(globalCfg);
    const src = getCharacter(id, globalCfg);
    if (!src) {
      return { ok: false, error: 'Không tìm thấy nhân vật gốc.' };
    }
    return {
      ok: true,
      ...createCharacter(
        {
          name: `${src.name} (Bản sao)`,
          badgePrefix: src.badgePrefix,
          avatar: src.avatar,
          personality: src.personality,
          systemPrompt: src.systemPrompt,
          vrmPath: src.vrmPath,
          voiceOverride: src.voiceOverride,
          ttsProvider: src.ttsProvider,
          minimaxVoiceId: src.minimaxVoiceId,
          minimaxVoiceName: src.minimaxVoiceName,
          minimaxSpeed: src.minimaxSpeed,
          fishVoiceId: src.fishVoiceId,
          fishVoiceName: src.fishVoiceName,
          vieneuVoice: src.vieneuVoice,
          expressionOpenness: src.expressionOpenness,
          expressionTeasing: src.expressionTeasing,
          setActive: false
        },
        globalCfg
      )
    };
  }

  function deleteCharacter(id, globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const cleanId = sanitizeId(id);
    if (idx.order.length <= 1) {
      return { ok: false, error: 'Phải giữ lại ít nhất 1 nhân vật.' };
    }
    if (!idx.order.includes(cleanId)) {
      return { ok: false, error: 'Không tìm thấy nhân vật.' };
    }
    idx.order = idx.order.filter((x) => x !== cleanId);
    if (idx.activeCharacterId === cleanId) {
      idx.activeCharacterId = idx.order[0];
    }
    writeJsonAtomic(rootIndexPath, idx);
    try {
      fs.rmSync(charDir(cleanId), { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
    return {
      ok: true,
      ...listCharacters(globalCfg)
    };
  }

  function switchCharacter(id, globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const cleanId = sanitizeId(id);
    if (!idx.order.includes(cleanId) || !fs.existsSync(profilePath(cleanId))) {
      return { ok: false, error: 'Không tìm thấy nhân vật.' };
    }
    idx.activeCharacterId = cleanId;
    writeJsonAtomic(rootIndexPath, idx);
    const { profile } = ensureCharacterConversations(cleanId, globalCfg);
    return {
      ok: true,
      character: profile,
      ...listCharacters(globalCfg)
    };
  }

  function resolveCharId(charId, globalCfg = {}) {
    const idx = ensureInitialized(globalCfg);
    const clean = sanitizeId(charId);
    if (clean && fs.existsSync(profilePath(clean))) return clean;
    return idx.activeCharacterId;
  }

  function listConversations(charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile, conversations } = ensureCharacterConversations(targetCharId, globalCfg);
    return {
      characterId: targetCharId,
      activeConversationId: profile.activeConversationId,
      conversations
    };
  }

  function getConversation(charId, convId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const raw = readJsonSafe(convFilePath(targetCharId, targetConvId), null);
    if (raw) return raw;
    const fallbackId = profile.activeConversationId;
    return readJsonSafe(convFilePath(targetCharId, fallbackId), {
      id: fallbackId,
      title: 'Cuộc trò chuyện mới',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      shareLongTermMemory: true,
      localSummary: '',
      messages: []
    });
  }

  // A relationship event (made up, sulked, anniversary, a strong feeling) goes
  // into the long-term episode log, unless this chat keeps no long-term memory.
  function addEpisode(charId, convId, episode = {}, globalCfg = {}) {
    const summary = String(episode?.summary || '').trim();
    if (!summary) return { ok: true, added: false };
    const targetCharId = resolveCharId(charId, globalCfg);
    if (!characterExists(targetCharId)) return { ok: false, added: false, error: 'character_missing' };
    const conv = getConversation(targetCharId, convId, globalCfg);
    if (conv.shareLongTermMemory === false) return { ok: true, added: false };
    const mem = readCharMemory(targetCharId);
    const ep = normalizeEpisode(
      {
        id: makeId('ep'),
        conversationId: conv.id,
        date: new Date().toLocaleDateString('vi-VN'),
        ts: Date.now(),
        summary,
        keywords: episode.keywords,
        moodTag: episode.moodTag,
        importance: episode.importance
      },
      mem.episodes.length
    );
    if (!ep) return { ok: true, added: false };
    mem.episodes.push(ep);
    writeCharMemory(targetCharId, mem);
    return { ok: true, added: true, episode: ep };
  }

  function createConversation({ characterId, title, shareLongTermMemory = true } = {}, globalCfg = {}) {
    const targetCharId = resolveCharId(characterId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const conv = createNewConversationRecord(targetCharId, {
      title: String(title || '').trim() || 'Cuộc trò chuyện mới',
      shareLongTermMemory
    });
    profile.activeConversationId = conv.id;
    writeJsonAtomic(profilePath(targetCharId), profile);
    return {
      ok: true,
      characterId: targetCharId,
      activeConversationId: conv.id,
      conversation: conv,
      conversations: readConvIndex(targetCharId)
    };
  }

  function selectConversation({ characterId, conversationId } = {}, globalCfg = {}) {
    const targetCharId = resolveCharId(characterId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(conversationId);
    if (!targetConvId || !fs.existsSync(convFilePath(targetCharId, targetConvId))) {
      return { ok: false, error: 'Không tìm thấy cuộc hội thoại.' };
    }
    profile.activeConversationId = targetConvId;
    writeJsonAtomic(profilePath(targetCharId), profile);
    return {
      ok: true,
      characterId: targetCharId,
      activeConversationId: targetConvId,
      conversation: getConversation(targetCharId, targetConvId, globalCfg),
      conversations: readConvIndex(targetCharId)
    };
  }

  function renameConversation({ characterId, conversationId, title } = {}, globalCfg = {}) {
    const targetCharId = resolveCharId(characterId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(conversationId) || profile.activeConversationId;
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return { ok: false, error: 'Tiêu đề không được trống.' };

    const conv = readJsonSafe(convFilePath(targetCharId, targetConvId), null);
    if (!conv) return { ok: false, error: 'Không tìm thấy cuộc hội thoại.' };
    conv.title = cleanTitle.slice(0, 80);
    const saved = writeConversationFile(targetCharId, conv);

    const list = readConvIndex(targetCharId).map((item) =>
      item.id === targetConvId ? { ...item, title: saved.title } : item
    );
    writeConvIndex(targetCharId, list);
    return {
      ok: true,
      characterId: targetCharId,
      activeConversationId: profile.activeConversationId,
      conversations: readConvIndex(targetCharId)
    };
  }

  function updateConversationMeta(
    { characterId, conversationId, shareLongTermMemory } = {},
    globalCfg = {}
  ) {
    const targetCharId = resolveCharId(characterId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(conversationId) || profile.activeConversationId;
    const conv = readJsonSafe(convFilePath(targetCharId, targetConvId), null);
    if (!conv) return { ok: false, error: 'Không tìm thấy cuộc hội thoại.' };

    if (shareLongTermMemory !== undefined) {
      conv.shareLongTermMemory = Boolean(shareLongTermMemory);
    }
    const saved = writeConversationFile(targetCharId, conv);
    const list = readConvIndex(targetCharId).map((item) =>
      item.id === targetConvId ? buildMetaFromConv(saved) : item
    );
    writeConvIndex(targetCharId, list);
    return {
      ok: true,
      characterId: targetCharId,
      activeConversationId: profile.activeConversationId,
      conversation: saved,
      conversations: readConvIndex(targetCharId)
    };
  }

  function deleteConversation({ characterId, conversationId } = {}, globalCfg = {}) {
    const targetCharId = resolveCharId(characterId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(conversationId) || profile.activeConversationId;
    try {
      if (fs.existsSync(convFilePath(targetCharId, targetConvId))) {
        fs.unlinkSync(convFilePath(targetCharId, targetConvId));
      }
    } catch {
      // ignore delete error
    }

    let list = readConvIndex(targetCharId).filter((item) => item.id !== targetConvId);
    writeConvIndex(targetCharId, list);
    if (list.length === 0) {
      const fresh = createNewConversationRecord(targetCharId, { title: 'Cuộc trò chuyện mới' });
      profile.activeConversationId = fresh.id;
      list = readConvIndex(targetCharId);
    } else if (profile.activeConversationId === targetConvId) {
      profile.activeConversationId = list[0].id;
    }
    writeJsonAtomic(profilePath(targetCharId), profile);
    return {
      ok: true,
      characterId: targetCharId,
      activeConversationId: profile.activeConversationId,
      conversations: list
    };
  }

  function getCharacterMemoryView(charId, convId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = getConversation(targetCharId, targetConvId, globalCfg);
    const mem = readCharMemory(targetCharId);
    const shareLongTerm = conv.shareLongTermMemory !== false;

    const recentMsgs = Array.isArray(conv.messages) ? conv.messages : [];
    const summarizedCount = Math.max(
      0,
      Math.min(recentMsgs.length, Number(conv.summarizedCount) || 0)
    );
    const unsummarizedCount = Math.max(0, recentMsgs.length - summarizedCount);
    const localSummary = String(conv.localSummary || '').trim();
    const maxWorking = Number(globalCfg.memoryWorkingMessages) || 12;
    const maxContextTokens = Number(globalCfg.memoryContextBudget) || MAX_CONTEXT_TOKENS;

    let estimatedContextTokens =
      200 + estimateTokens(profile.systemPrompt) + estimateTokens(localSummary);
    if (shareLongTerm) {
      let factTokens = 0;
      for (const f of mem.facts) {
        factTokens += 8 + estimateTokens(f.text);
      }
      let epTokens = 0;
      for (const ep of mem.episodes) {
        epTokens += 12 + estimateTokens(ep.summary);
      }
      estimatedContextTokens += Math.min(900, factTokens) + Math.min(650, epTokens);
    }

    const startIdx = Math.min(summarizedCount, Math.max(0, recentMsgs.length - 6));
    const workingSlice = recentMsgs.slice(startIdx).slice(-maxWorking);
    for (const m of workingSlice) {
      estimatedContextTokens += 4 + estimateTokens(m.content);
    }

    return {
      characterId: targetCharId,
      characterName: profile.name,
      conversationId: conv.id,
      conversationTitle: conv.title,
      shareLongTermMemory: shareLongTerm,
      localSummary,
      summarizedCount,
      unsummarizedCount,
      recentMessages: recentMsgs,
      facts: mem.facts,
      episodes: mem.episodes || [],
      estimatedContextTokens,
      maxContextTokens
    };
  }

  function appendConversationMessages(entries = [], charId, convId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = getConversation(targetCharId, targetConvId, globalCfg);

    const now = Date.now();
    for (const entry of entries) {
      if (!entry || !entry.content) continue;
      conv.messages.push({
        role: entry.role === 'assistant' ? 'assistant' : 'user',
        content: String(entry.content),
        time: entry.time || '',
        date: entry.date || '',
        ts: Number(entry.ts) || now,
        // Tools she used for this reply (chat window shows "🔧 Lym đã dùng …").
        ...(entry.role === 'assistant' && Array.isArray(entry.tools) && entry.tools.length
          ? { tools: entry.tools.slice(0, 10).map(String) }
          : {}),
        // Who spoke and who was there (2.2L). Kept only when given: a row
        // without them is the owner's (see isOwnerOnlyRow).
        ...(typeof entry.speaker === 'string' && sanitizeId(entry.speaker) ? { speaker: sanitizeId(entry.speaker) } : {}),
        ...(Array.isArray(entry.present) ? { present: personIdList(entry.present) } : {})
      });
      if (
        entry.role === 'user' &&
        isAutoTitleCandidate(conv.title) &&
        isRealUserMessage(entry.content) &&
        // A line said while a guest listened never names his conversation (2.2L).
        isOwnerOnlyRow(entry)
      ) {
        conv.title = String(entry.content)
          .replace(/\s*\[kèm ảnh màn hình\]/i, '')
          .trim()
          .slice(0, 48);
      }
    }

    conv.updatedAt = now;
    if (conv.messages.length > MAX_MESSAGES_PER_CONV) {
      const dropped = conv.messages.length - MAX_MESSAGES_PER_CONV;
      conv.messages = conv.messages.slice(-MAX_MESSAGES_PER_CONV);
      conv.summarizedCount = Math.max(0, (Number(conv.summarizedCount) || 0) - dropped);
    }
    const saved = writeConversationFile(targetCharId, conv);

    const list = readConvIndex(targetCharId).filter((c) => c.id !== saved.id);
    list.unshift(buildMetaFromConv(saved));
    writeConvIndex(targetCharId, list);
    return getCharacterMemoryView(targetCharId, targetConvId, globalCfg);
  }

  // 2.3f: he spoke over her, so only the messages (tins) she started saying
  // stay in the history; none said → her reply goes, his line stays. Only the
  // last row, and only when it is still exactly the reply that was saved.
  function trimLastAssistantReply(charId, convId, { expected = '', keepTins = 0 } = {}, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = getConversation(targetCharId, targetConvId, globalCfg);
    const last = conv.messages[conv.messages.length - 1];
    if (!last || last.role !== 'assistant' || !expected || last.content !== String(expected)) {
      return { ok: false, changed: false };
    }
    const tins = String(last.content).split('\n').map((s) => s.trim()).filter(Boolean);
    const keep = Math.max(0, Math.floor(Number(keepTins) || 0));
    if (keep >= tins.length) return { ok: true, changed: false };
    if (keep === 0) conv.messages.pop();
    else last.content = tins.slice(0, keep).join('\n');
    conv.updatedAt = Date.now();
    const saved = writeConversationFile(targetCharId, conv);
    const list = readConvIndex(targetCharId).filter((c) => c.id !== saved.id);
    list.unshift(buildMetaFromConv(saved));
    writeConvIndex(targetCharId, list);
    return { ok: true, changed: true, kept: keep, of: tins.length };
  }

  function clearConversationMessages(charId, convId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = getConversation(targetCharId, targetConvId, globalCfg);
    conv.messages = [];
    conv.localSummary = '';
    conv.summarizedCount = 0;
    conv.pendingHints = [];
    conv.updatedAt = Date.now();
    const saved = writeConversationFile(targetCharId, conv);
    const list = readConvIndex(targetCharId).map((item) =>
      item.id === saved.id ? buildMetaFromConv(saved) : item
    );
    writeConvIndex(targetCharId, list);
    return getCharacterMemoryView(targetCharId, targetConvId, globalCfg);
  }

  function addCharacterFact(
    text,
    dateStr,
    charId,
    globalCfg = {},
    { source = 'user', category = 'general', importance = 3 } = {}
  ) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const clean = String(text || '').trim();
    const mem = readCharMemory(targetCharId);
    if (!clean) return getCharacterMemoryView(targetCharId, null, globalCfg);

    const dup = mem.facts.some((f) => String(f.text || '').toLowerCase() === clean.toLowerCase());
    if (!dup) {
      mem.facts.push({
        id: makeId('fact'),
        text: clean,
        date: dateStr || '',
        category,
        pinned: false,
        importance,
        updatedAt: Date.now(),
        source
      });
      writeCharMemory(targetCharId, mem);
    }
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  function findFactIndex(mem, id) {
    const cleanId = sanitizeId(id);
    if (!cleanId) return -1;
    return mem.facts.findIndex((f) => f.id === cleanId);
  }

  function updateCharacterFactById(id, text, charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const clean = String(text || '').trim();
    const mem = readCharMemory(targetCharId);
    const idx = findFactIndex(mem, id);
    if (idx !== -1 && clean) {
      // A manual edit makes the fact the user's own: background passes leave it alone.
      const prev = mem.facts[idx];
      const edited = { ...prev, text: clean, updatedAt: Date.now(), source: 'user' };
      mem.facts[idx] = clean === prev.text ? edited : dropStaleAudience(edited);
      writeCharMemory(targetCharId, mem);
    }
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  function deleteCharacterFactById(id, charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const mem = readCharMemory(targetCharId);
    const idx = findFactIndex(mem, id);
    if (idx !== -1) {
      mem.facts.splice(idx, 1);
      writeCharMemory(targetCharId, mem);
    }
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  function togglePinCharacterFactById(id, charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const mem = readCharMemory(targetCharId);
    const idx = findFactIndex(mem, id);
    if (idx === -1) return getCharacterMemoryView(targetCharId, null, globalCfg);
    const willPin = !mem.facts[idx].pinned;
    if (willPin && mem.facts.filter((f) => f.pinned).length >= MAX_PINNED_FACTS) {
      return { ...getCharacterMemoryView(targetCharId, null, globalCfg), error: 'pin_limit' };
    }
    mem.facts[idx] = { ...mem.facts[idx], pinned: willPin };
    writeCharMemory(targetCharId, mem);
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  // Labels from the background classifier (stage 2.2L, spec §24.2):
  // Map<factId, { audience, sensitivity, text? }>. A fact he labelled by hand is
  // never touched; a label carrying `text` is dropped when the fact's text has
  // changed since. Unknown values fall to the private side.
  function applyAudienceLabels(charId, labels) {
    // Like applyFactOps: never fall back to another character.
    if (!charId || !characterExists(charId)) return { applied: 0, skipped: 'character_missing' };
    const entries = labels instanceof Map ? [...labels.entries()] : Object.entries(labels || {});
    if (entries.length === 0) return { applied: 0 };
    const targetCharId = sanitizeId(charId);
    const mem = readCharMemory(targetCharId);
    const now = Date.now();
    let applied = 0;
    for (const [id, label] of entries) {
      const idx = findFactIndex(mem, id);
      if (idx === -1 || !label || typeof label !== 'object') continue;
      const fact = mem.facts[idx];
      if (fact.audienceBy === 'owner') continue;
      if (typeof label.text === 'string' && label.text !== fact.text) continue;
      const audience = VALID_AUDIENCES.has(label.audience) ? label.audience : 'owner';
      const sensitivity = audience === 'owner' ? 'high' : VALID_SENSITIVITIES.has(label.sensitivity) ? label.sensitivity : 'high';
      mem.facts[idx] = { ...fact, audience, sensitivity, audienceBy: 'lym', classifiedAt: now };
      delete mem.facts[idx].classifyAttempts;
      applied += 1;
    }
    if (applied > 0) writeCharMemory(targetCharId, mem);
    return { applied };
  }

  // Facts an answered classify batch left out: one more attempt each. The
  // classifier labels a fact `owner` once it was left out too often.
  function noteClassifyMisses(charId, ids) {
    if (!charId || !characterExists(charId)) return { noted: 0, skipped: 'character_missing' };
    const list = Array.isArray(ids) ? ids : [];
    if (list.length === 0) return { noted: 0 };
    const targetCharId = sanitizeId(charId);
    const mem = readCharMemory(targetCharId);
    let noted = 0;
    for (const id of list) {
      const idx = findFactIndex(mem, id);
      if (idx === -1) continue;
      const fact = mem.facts[idx];
      if (fact.audienceBy === 'owner' || fact.classifiedAt) continue;
      mem.facts[idx] = { ...fact, classifyAttempts: (Number(fact.classifyAttempts) || 0) + 1 };
      noted += 1;
    }
    if (noted > 0) writeCharMemory(targetCharId, mem);
    return { noted };
  }

  // He sets who may hear a fact (Settings → Lym's memory, spec §24.3). Opening
  // it beyond `owner` makes it `normal`; closing it makes it `high` again.
  function setFactAudience(charId, factId, audience, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    if (!VALID_AUDIENCES.has(audience)) {
      return { ...getCharacterMemoryView(targetCharId, null, globalCfg), error: 'bad_audience' };
    }
    const mem = readCharMemory(targetCharId);
    const idx = findFactIndex(mem, factId);
    if (idx === -1) return { ...getCharacterMemoryView(targetCharId, null, globalCfg), error: 'not_found' };
    mem.facts[idx] = {
      ...mem.facts[idx],
      audience,
      sensitivity: audience === 'owner' ? 'high' : 'normal',
      audienceBy: 'owner',
      classifiedAt: Date.now()
    };
    delete mem.facts[idx].classifyAttempts;
    writeCharMemory(targetCharId, mem);
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  // ---- Background fact extraction support (Mem0-style ops by id) ----

  function factTokenSet(text) {
    return new Set(tokenizeVietnamese(text));
  }

  function isNearDuplicateFact(text, facts) {
    const norm = normalizeVi(text).trim();
    const tokens = factTokenSet(text);
    return facts.some((f) => {
      if (normalizeVi(f.text).trim() === norm) return true;
      const other = factTokenSet(f.text);
      if (tokens.size === 0 || other.size === 0) return false;
      let inter = 0;
      for (const t of tokens) if (other.has(t)) inter += 1;
      const union = tokens.size + other.size - inter;
      return union > 0 && inter / union >= 0.8;
    });
  }

  // Apply ADD/UPDATE/DELETE/NOOP ops whose ids are short ids (f1, f2...) mapped
  // to real fact ids. Pinned facts and facts the user wrote are never touched.
  function characterExists(charId) {
    const clean = sanitizeId(charId);
    return Boolean(clean) && fs.existsSync(profilePath(clean));
  }

  function applyFactOps({ charId, ops = [], shortIdMap = {}, dateStr = '' } = {}, globalCfg = {}) {
    // A background run must never fall back to another character: if the one it
    // started for was deleted meanwhile, drop the ops.
    if (charId && !characterExists(charId)) return { applied: 0, changes: [], skipped: 'character_missing' };
    const targetCharId = resolveCharId(charId, globalCfg);
    const mem = readCharMemory(targetCharId);
    const changes = [];
    const now = Date.now();
    const resolve = (sid) => {
      const realId = shortIdMap[String(sid || '').trim()];
      if (!realId) return -1;
      return mem.facts.findIndex((f) => f.id === realId);
    };
    // A fact he labelled by hand is his too: the background never rewrites or
    // deletes it (a new text would keep his old `audience`, spec §24.2).
    const isLocked = (f) => f.pinned || f.source === 'user' || f.audienceBy === 'owner';

    for (const raw of Array.isArray(ops) ? ops : []) {
      const op = String(raw?.op || '').trim().toUpperCase();
      const text = String(raw?.text || '').trim();
      if (op === 'ADD') {
        if (!text || isNearDuplicateFact(text, mem.facts)) continue;
        const rawCat = String(raw?.category || 'general').trim().toLowerCase();
        mem.facts.push({
          id: makeId('fact'),
          text,
          date: dateStr,
          category: VALID_CATEGORIES.has(rawCat) ? rawCat : 'general',
          pinned: false,
          importance: Math.max(1, Math.min(5, Math.round(Number(raw?.importance) || 3))),
          updatedAt: now,
          source: 'auto'
        });
        changes.push({ op: 'ADD', text, oldText: '' });
      } else if (op === 'UPDATE') {
        const idx = resolve(raw?.id);
        if (idx === -1 || !text || isLocked(mem.facts[idx])) continue;
        const oldText = mem.facts[idx].text;
        if (oldText === text) continue;
        const rawCat = String(raw?.category || mem.facts[idx].category).trim().toLowerCase();
        mem.facts[idx] = dropStaleAudience({
          ...mem.facts[idx],
          text,
          category: VALID_CATEGORIES.has(rawCat) ? rawCat : mem.facts[idx].category,
          importance: raw?.importance
            ? Math.max(1, Math.min(5, Math.round(Number(raw.importance) || 3)))
            : mem.facts[idx].importance,
          date: dateStr || mem.facts[idx].date,
          updatedAt: now
        });
        changes.push({ op: 'UPDATE', text, oldText });
      } else if (op === 'DELETE') {
        const idx = resolve(raw?.id);
        if (idx === -1 || isLocked(mem.facts[idx])) continue;
        const oldText = mem.facts[idx].text;
        mem.facts.splice(idx, 1);
        changes.push({ op: 'DELETE', text: '', oldText });
      }
    }

    if (changes.length > 0) {
      const saved = writeCharMemory(targetCharId, mem);
      const keptIds = new Set(saved.facts.map((f) => f.id));
      for (const f of mem.facts) {
        if (f && f.id && !keptIds.has(f.id)) {
          changes.push({ op: 'DELETE', text: '', oldText: f.text, evicted: true });
        }
      }
    }
    return { applied: changes.length, changes };
  }

  function readConvFile(charId, convId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = readJsonSafe(convFilePath(targetCharId, targetConvId), null);
    return { targetCharId, targetConvId, conv };
  }

  // New messages since the extraction cursor, oldest batch first. On the first
  // run over an old conversation only the latest batch is taken (no backfill).
  function getExtractionSlice(charId, convId, globalCfg = {}) {
    const { targetCharId, targetConvId, conv } = readConvFile(charId, convId, globalCfg);
    const msgs = Array.isArray(conv?.messages) ? conv.messages : [];
    const tsOf = (m) => Number(m?.ts) || 0;
    let cursor = Number(conv?.extractedUntilTs) || 0;
    if (!cursor && conv?.trackedFromStart !== true && msgs.length > EXTRACT_BATCH_MESSAGES) {
      cursor = tsOf(msgs[msgs.length - EXTRACT_BATCH_MESSAGES - 1]);
    }
    const newIdx = msgs.findIndex((m) => tsOf(m) > cursor);
    const allNew = newIdx === -1 ? [] : msgs.slice(newIdx);
    let batch = allNew;
    if (batch.length > EXTRACT_BATCH_MESSAGES) {
      const cutTs = tsOf(batch[EXTRACT_BATCH_MESSAGES - 1]);
      batch = batch.filter((m) => tsOf(m) <= cutTs);
    }
    return {
      characterId: targetCharId,
      conversationId: targetConvId,
      shareLongTermMemory: conv ? conv.shareLongTermMemory !== false : true,
      rollingSummary: typeof conv?.localSummary === 'string' ? conv.localSummary : '',
      messages: batch,
      contextMessages: newIdx > 0 ? msgs.slice(Math.max(0, newIdx - 2), newIdx) : [],
      hints: Array.isArray(conv?.pendingHints) ? conv.pendingHints.slice() : [],
      unextractedUserTurns: allNew.filter((m) => m.role === 'user').length,
      lastTs: batch.length > 0 ? tsOf(batch[batch.length - 1]) : cursor,
      lastMessageTs: msgs.length > 0 ? tsOf(msgs[msgs.length - 1]) : 0
    };
  }

  function updateConvFields(charId, convId, mutate, globalCfg = {}) {
    const { targetCharId, conv } = readConvFile(charId, convId, globalCfg);
    if (!conv) return false;
    mutate(conv);
    writeConversationFile(targetCharId, conv);
    return true;
  }

  function setExtractionCursor(charId, convId, ts, globalCfg = {}) {
    return updateConvFields(
      charId,
      convId,
      (conv) => {
        conv.extractedUntilTs = Math.max(Number(conv.extractedUntilTs) || 0, Number(ts) || 0);
      },
      globalCfg
    );
  }

  function queueMemoryHint(charId, convId, text, globalCfg = {}) {
    const clean = String(text || '').trim().slice(0, 200);
    if (!clean) return false;
    return updateConvFields(
      charId,
      convId,
      (conv) => {
        const hints = Array.isArray(conv.pendingHints) ? conv.pendingHints : [];
        if (!hints.includes(clean)) hints.push(clean);
        conv.pendingHints = hints.slice(-MAX_PENDING_HINTS);
      },
      globalCfg
    );
  }

  function takeMemoryHints(charId, convId, taken = [], globalCfg = {}) {
    const takenSet = new Set(taken);
    return updateConvFields(
      charId,
      convId,
      (conv) => {
        conv.pendingHints = (Array.isArray(conv.pendingHints) ? conv.pendingHints : []).filter(
          (h) => !takenSet.has(h)
        );
      },
      globalCfg
    );
  }

  function memoryLogPath(charId) {
    return path.join(charDir(charId), 'memory_log.json');
  }

  function appendMemoryLog(charId, entry = {}) {
    const file = memoryLogPath(charId);
    const raw = readJsonSafe(file, { runs: [] });
    const runs = Array.isArray(raw?.runs) ? raw.runs : [];
    runs.unshift({ ts: Date.now(), ...entry });
    writeJsonAtomic(file, { runs: runs.slice(0, MEMORY_LOG_MAX_RUNS) });
  }

  function readMemoryLog(charId, limit = 10) {
    const raw = readJsonSafe(memoryLogPath(charId), { runs: [] });
    const runs = Array.isArray(raw?.runs) ? raw.runs : [];
    return runs.slice(0, Math.max(0, limit));
  }

  function deleteCharacterEpisode(episodeId, charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const cleanEpId = sanitizeId(episodeId);
    const mem = readCharMemory(targetCharId);
    mem.episodes = mem.episodes.filter((ep) => ep.id !== cleanEpId);
    writeCharMemory(targetCharId, mem);
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  function clearCharacterEpisodes(charId, globalCfg = {}) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const mem = readCharMemory(targetCharId);
    mem.episodes = [];
    writeCharMemory(targetCharId, mem);
    return getCharacterMemoryView(targetCharId, null, globalCfg);
  }

  /**
   * Tìm lại vị trí hiện tại của tin nhắn neo (tin cuối cùng đã được nén).
   * Trong lúc chờ LLM nén, đầu mảng có thể bị cắt bớt (giới hạn 200 tin) nên
   * chỉ số cũ không còn đúng. Trả về số tin đã nén (vị trí neo + 1) hoặc null.
   */
  function locateAnchorCount(messages = [], anchor = null) {
    if (!anchor || !Array.isArray(messages)) return null;
    const anchorTs = Number(anchor.ts) || 0;
    const anchorContent = String(anchor.content ?? '');
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if ((Number(m?.ts) || 0) === anchorTs && String(m?.content ?? '') === anchorContent) {
        return i + 1;
      }
    }
    return 0; // Neo đã bị cắt khỏi mảng => mọi tin còn lại đều mới hơn phần đã nén
  }

  function applyConsolidationResult(
    {
      charId,
      convId,
      newSummarizedCount,
      anchor = null,
      factIdSnapshot = null,
      rollingSummary,
      episode,
      factOps = [],
      dateStr = ''
    } = {},
    globalCfg = {}
  ) {
    const targetCharId = resolveCharId(charId, globalCfg);
    const { profile } = ensureCharacterConversations(targetCharId, globalCfg);
    const targetConvId = sanitizeId(convId) || profile.activeConversationId;
    const conv = getConversation(targetCharId, targetConvId, globalCfg);

    if (typeof rollingSummary === 'string' && rollingSummary.trim()) {
      conv.localSummary = rollingSummary.trim();
    }
    const anchoredCount = locateAnchorCount(conv.messages, anchor);
    const nextCount =
      anchoredCount !== null
        ? anchoredCount
        : Number.isFinite(Number(newSummarizedCount))
          ? Math.round(Number(newSummarizedCount))
          : null;
    if (nextCount !== null) {
      conv.summarizedCount = Math.max(
        Number(conv.summarizedCount) || 0,
        Math.min(conv.messages.length, nextCount)
      );
    }
    writeConversationFile(targetCharId, conv);

    let opsApplied = 0;
    let episodeAdded = false;

    if (conv.shareLongTermMemory !== false) {
      const mem = readCharMemory(targetCharId);
      if (episode && typeof episode === 'object' && String(episode.summary || '').trim()) {
        const normEp = normalizeEpisode(
          {
            id: makeId('ep'),
            conversationId: targetConvId,
            date: dateStr || episode.date || '',
            ts: Date.now(),
            summary: episode.summary,
            keywords: episode.keywords,
            moodTag: episode.moodTag || episode.mood_tag,
            importance: episode.importance
          },
          mem.episodes.length
        );
        if (normEp) {
          mem.episodes.push(normEp);
          episodeAdded = true;
        }
      }

      if (Array.isArray(factOps) && factOps.length > 0) {
        const origFacts = [...mem.facts];
        const toDelete = new Set();
        const updates = new Map();
        const additions = [];

        // Index trong fact_ops là vị trí trong danh sách fact LLM đã thấy (snapshot).
        // Danh sách hiện tại có thể đã đổi (xóa tay, lần nén khác) => ánh xạ qua id.
        const resolveIndex = (rawIdx) => {
          const n = Number(rawIdx);
          if (!Number.isInteger(n) || n < 0) return -1;
          if (Array.isArray(factIdSnapshot)) {
            const id = factIdSnapshot[n];
            if (!id) return -1;
            return origFacts.findIndex((f) => f.id === id);
          }
          return n < origFacts.length ? n : -1;
        };

        for (const op of factOps) {
          if (!op || typeof op !== 'object') continue;
          const kind = String(op.op || '').trim().toUpperCase();
          const idx = resolveIndex(op.index);
          const validIdx = idx >= 0;

          if (kind === 'UPDATE' && validIdx) {
            // Anti-poisoning guard: never auto-overwrite pinned facts, nor one he
            // labelled by hand (its audience would carry over to a new text).
            if (origFacts[idx]?.pinned || origFacts[idx]?.audienceBy === 'owner') continue;
            const nextText = String(op.text || '').trim();
            if (!nextText) continue;
            updates.set(idx, {
              text: nextText,
              category: op.category,
              importance: op.importance
            });
          } else if (kind === 'DELETE' && validIdx) {
            // Anti-poisoning guard: never auto-delete pinned or hand-labelled facts
            if (origFacts[idx]?.pinned || origFacts[idx]?.audienceBy === 'owner') continue;
            toDelete.add(idx);
          } else if (kind === 'ADD') {
            const addText = String(op.text || '').trim();
            if (addText) {
              additions.push({
                text: addText,
                category: op.category,
                importance: op.importance
              });
            }
          }
        }

        const nextFacts = [];
        for (let i = 0; i < origFacts.length; i += 1) {
          if (toDelete.has(i)) {
            opsApplied += 1;
            continue;
          }
          if (updates.has(i)) {
            const u = updates.get(i);
            const changedText = String(u.text || '').trim() !== origFacts[i].text;
            const merged = normalizeFact(
              {
                ...(changedText ? dropStaleAudience(origFacts[i]) : origFacts[i]),
                text: u.text,
                category: u.category || origFacts[i].category,
                importance: u.importance || origFacts[i].importance,
                date: dateStr || origFacts[i].date,
                updatedAt: Date.now()
              },
              i
            );
            if (merged) nextFacts.push(merged);
            opsApplied += 1;
          } else {
            nextFacts.push(origFacts[i]);
          }
        }

        for (const addItem of additions) {
          const dup = nextFacts.some(
            (f) => String(f.text || '').toLowerCase() === addItem.text.toLowerCase()
          );
          if (!dup) {
            const added = normalizeFact(
              {
                id: makeId('fact'),
                text: addItem.text,
                date: dateStr || '',
                category: addItem.category || 'general',
                pinned: false,
                importance: addItem.importance || 3,
                updatedAt: Date.now()
              },
              nextFacts.length
            );
            if (added) {
              nextFacts.push(added);
              opsApplied += 1;
            }
          }
        }

        mem.facts = nextFacts;
      }

      writeCharMemory(targetCharId, mem);
    }

    return {
      ok: true,
      opsApplied,
      episodeAdded,
      memoryView: getCharacterMemoryView(targetCharId, targetConvId, globalCfg)
    };
  }

  return {
    charsRoot,
    characterExists,
    ensureInitialized,
    listCharacters,
    getActiveCharacter,
    getCharacter,
    createCharacter,
    updateCharacter,
    restorePersonaVersion,
    addEpisode,
    duplicateCharacter,
    deleteCharacter,
    switchCharacter,
    listConversations,
    getConversation,
    createConversation,
    selectConversation,
    renameConversation,
    updateConversationMeta,
    deleteConversation,
    getCharacterMemoryView,
    appendConversationMessages,
    trimLastAssistantReply,
    clearConversationMessages,
    addCharacterFact,
    updateCharacterFactById,
    deleteCharacterFactById,
    togglePinCharacterFactById,
    applyAudienceLabels,
    noteClassifyMisses,
    setFactAudience,
    deleteCharacterEpisode,
    clearCharacterEpisodes,
    applyConsolidationResult,
    applyFactOps,
    getExtractionSlice,
    setExtractionCursor,
    queueMemoryHint,
    takeMemoryHints,
    appendMemoryLog,
    readMemoryLog
  };
}

const defaultCharacterStore = createCharacterStore({
  dataDir: DATA_DIR,
  legacyMemoryPath: path.join(DATA_DIR, 'memory.json')
});

module.exports = {
  ...defaultCharacterStore,
  createCharacterStore,
  capFacts,
  isOwnerOnlyRow,
  personIdOr,
  personIdList,
  readJsonSafe,
  writeJsonAtomic,
  MAX_FACTS_PER_CHAR,
  MAX_PINNED_FACTS
};
