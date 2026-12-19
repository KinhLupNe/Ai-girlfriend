// Prompt for a restricted turn (stage 3 part 1, task 7): a family member,
// friend or stranger is listening. Spec: docs/bo-nao/20-tang-trung/
// nguoi-va-quan-he/thiet-ke/2026-12-08-nhan-cach-nhieu-vai-design.md, 10.2
// (block order), 8.2 (guest boundaries), 20 Q1 and 20.1 (intro, who is
// speaking), 21 (the conduct block replaces block 4), 23 (safety block).
// Reads only the AudienceView from audienceGate.cjs, never the raw memory:
// cfg is used for the name and personality preset only (no systemPrompt, no
// tools). The solo path stays in contextAssembler.cjs, untouched.
// Pure: no network, no file access, no logging.

const { estimateTokens } = require('./usageTracker.cjs');
const { FRAMES, fillFrameText } = require('./relationFrames.cjs');
const { buildConductBlock, PHEP_CHUNG, tierOf } = require('./conductCore.cjs');
const { guestCoreText } = require('./personaCore.cjs');
const { CARD_MAX_CHARS, CORE } = require('./personaExpression.cjs');

// One personality for every listener (design 10.3): the same CORE table as
// the owner's persona card.
const DEFAULT_PRESET = 'tsundere';

const GUEST_FRAMES = new Set(['elder', 'senior', 'younger', 'friend', 'stranger']);

// Address table 20.2, used when the person record has no usable address.
const DEFAULT_ADDRESS = {
  elder: { self: 'cháu', other: 'bác' },
  senior: { self: 'em', other: 'anh' },
  younger: { self: 'chị', other: 'em' },
  friend: { self: 'em', other: 'anh' },
  stranger: { self: 'em', other: 'anh' }
};

const POLITENESS_TEXT = {
  high: 'cao: câu nào cũng có dạ, ạ hoặc vâng',
  mid: 'vừa: lịch sự, có ạ, nhé khi hợp',
  low: 'thân thiện, tự nhiên, vẫn đúng xưng hô'
};

// Part 1 has no per-person closeness yet (design 21.8).
const DEFAULT_CLOSENESS = 15;
const DEFAULT_CLOSENESS_YOUNGER = 25;

const RELATION_TEXT = {
  moi_quen: 'mới nói chuyện lần đầu',
  da_quen: 'đã nói chuyện vài lần',
  than: 'thân như người nhà'
};

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const str = (v) => (typeof v === 'string' ? v.trim() : '');

function presetOf(personality) {
  return Object.hasOwn(CORE, personality) ? personality : DEFAULT_PRESET;
}

function ownerRefOf(ownerName) {
  const name = str(ownerName);
  return name ? `anh ${name}` : 'anh ấy';
}

// Anything that is not a known guest frame (incl. 'partner') → stranger.
function guestFrameOf(listener) {
  return GUEST_FRAMES.has(listener?.frame) ? listener.frame : 'stranger';
}

function addressOf(listener, frame) {
  const base = { ...DEFAULT_ADDRESS[frame] };
  if (frame !== 'elder' && frame !== 'younger' && listener?.gender === 'f') base.other = 'chị';
  // A record whose frame was unknown or 'partner' does not keep its address.
  if (listener?.frame !== frame) return base;
  const a = listener?.address;
  if (!a || typeof a !== 'object') return base;
  // He allowed the invite ("gọi mẹ đi con", design 9.5): stage 2 for this character
  // uses the upgrade pair, only when both words are set (final review I2).
  const up = a.upgrade && typeof a.upgrade === 'object' ? a.upgrade : null;
  if (listener?.state?.stage === 2 && up && str(up.self) && str(up.other)) {
    return { self: str(up.self), other: str(up.other) };
  }
  return { self: str(a.self) || base.self, other: str(a.other) || base.other };
}

function closenessOf(listener, frame) {
  const c = Number(listener?.state?.closeness);
  if (Number.isFinite(c)) return c;
  return frame === 'younger' ? DEFAULT_CLOSENESS_YOUNGER : DEFAULT_CLOSENESS;
}

// "mẹ anh" (what he calls her) → "mẹ anh Minh", so it reads right to anyone.
// A bare pronoun is not a name ("Anh là bạn của anh Minh").
const BARE_PRONOUNS = new Set(['anh', 'chị', 'em', 'bạn', 'cô', 'cậu']);

// 2.3l: a relative added to the family tree without a name (the "dì" box) is
// called by real name, else by Lym's word for them when it is a kin word.
function shownName(listener, address) {
  const display = str(listener?.displayName) || str(listener?.realName);
  if (display) return display;
  const other = str(address?.other);
  return other && !BARE_PRONOUNS.has(other.toLowerCase()) ? other : '';
}

function listenerName(listener, address, ownerName) {
  if (!listener?.id) return 'khách';
  const display = shownName(listener, address);
  // No name: a neutral word, never the bare pronoun ("Anh là bạn của anh Minh").
  if (!display) return 'khách';
  const name = str(ownerName);
  return name && /(^|\s)anh$/.test(display) ? `${display} ${name}` : display;
}

// History label of a guest: "[Bác – mẹ anh Minh]", stranger "[Khách]".
function guestLabel(listener, address, ownerName) {
  if (!listener?.id) return 'Khách';
  const display = shownName(listener, address);
  if (!display) return 'Khách';
  const full = listenerName(listener, address, ownerName);
  if (full.toLowerCase() === str(address.other).toLowerCase()) return cap(full);
  // "anh Hùng" already starts with how Lym addresses him: no "Anh – anh Hùng".
  if (full.toLowerCase().startsWith(`${address.other.toLowerCase()} `)) return cap(full);
  return `${cap(address.other)} – ${full}`;
}

function ownerLabel(ownerName) {
  const name = str(ownerName);
  return name ? `Anh ${name}` : 'Anh';
}

// Who said a history row. No speaker (older rows, typed lines) → the owner.
function speakerLabelOf(row, ctx) {
  const sp = row?.speaker;
  if (sp == null || sp === '' || sp === 'owner') return ownerLabel(ctx.ownerName);
  if (ctx.listener?.id && sp === ctx.listener.id) return guestLabel(ctx.listener, ctx.address, ctx.ownerName);
  const term = str(ctx.referTable?.[sp]);
  return term && sp !== 'stranger' ? cap(term) : 'Khách';
}

function fillSample(text, { self, other, ownerRef, name }) {
  // {owner} is replaced first: fillFrameText expects a bare name there.
  return fillFrameText(String(text).replace(/\{owner\}/g, ownerRef), { self, other, name });
}

// Persona card near the end of the turn (design 10.2 block 10, 10.3).
// `listeningName` set → shared mode: Lym talks to him (em–anh) while that
// person listens; no frame samples (the partner ones are intimate).
function buildFrameCard({ personality, characterName = 'Lym', frame, address, ownerRef = 'anh ấy', listeningName = '', listenerName: who0 = '' } = {}) {
  const preset = presetOf(personality);
  const name = str(characterName).slice(0, 30) || 'Lym';
  const ref = str(ownerRef) || 'anh ấy';
  const head = '[NHẮC VAI — chỉ để em giữ giọng, không đọc ra, không nhắc tới]:';
  const who = `Em là ${name}, ${CORE[preset]}; bạn gái ảo của ${ref}.`;
  let parts;
  if (listeningName) {
    parts = [
      head,
      who,
      `Đang nói với ${ref}: xưng "em", gọi "anh"; ${listeningName} đang nghe nên không thân mật, không chuyện riêng hai đứa.`,
      'Tối đa 2 câu, không giọng trợ lý.'
    ];
  } else {
    const key = GUEST_FRAMES.has(frame) ? frame : 'stranger';
    const f = FRAMES[key];
    const addr = address && typeof address === 'object' ? { ...DEFAULT_ADDRESS[key], ...address } : DEFAULT_ADDRESS[key];
    const fill = (t) => fillSample(t, { self: addr.self, other: addr.other, ownerRef: ref, name });
    const [s1, s2] = f.samples[preset];
    const base = [
      head,
      who,
      // Named, not a bare pronoun: "anh" alone would read as the owner.
      `Đang nói với ${str(who0) || addr.other}: xưng "${addr.self}", gọi "${addr.other}"; người yêu của em thì gọi là "${ref}".`
    ];
    const tail = `Tối đa ${f.maxSentences} câu, lễ phép ${f.politeness === 'high' ? 'cao, luôn dạ ạ' : 'vừa'}, không giọng trợ lý.`;
    parts = [...base, `Giọng mẫu: "${fill(s1)}" / "${fill(s2)}"`, tail];
    if (parts.join(' ').length > CARD_MAX_CHARS) parts = [...base, `Giọng mẫu: "${fill(s1)}"`, tail];
  }
  const card = parts.join(' ');
  return card.length <= CARD_MAX_CHARS ? card : `${card.slice(0, CARD_MAX_CHARS - 1)}…`;
}

const bulletList = (items) => items.filter(Boolean).map((x) => `- ${x}`).join('\n');

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// kinGraph.describeFor writes relation lines with the listener as a bare
// pronoun ("Em là em gái của anh Minh", "… trừ khi bác nhắc trước"). In this
// prompt "em" is Lym and "anh" the owner, so the listener is named instead.
function namedRelationLines(lines, xName, fallbackWord) {
  const first = lines.map((l) => /^(\S+) (?:là|và) /u.exec(l)).find(Boolean);
  const you = (first ? first[1] : fallbackWord).toLowerCase();
  const word = escapeRe(you);
  const notLetter = '(?![\\p{L}\\p{N}])';
  return lines.map((l) =>
    l
      .replace(/^(\S+) (là|và) /u, (m, w, verb) => (w.toLowerCase() === you ? `${cap(xName)} ${verb} ` : m))
      .replace(new RegExp(`của ${word}\\)`, 'gu'), `của ${xName})`)
      .replace(new RegExp(`khi ${word}${notLetter}`, 'gu'), `khi ${xName}`)
  );
}

function factLines(facts) {
  return (Array.isArray(facts) ? facts : []).map((f) => str(f?.text)).filter(Boolean);
}

function assembleAudienceContext({
  cfg = {},
  view,
  nowInfo,
  weatherText = '',
  currentUserText = '',
  safetyBlock = '',
  ownerName = ''
} = {}) {
  if (!view || (view.mode !== 'guest' && view.mode !== 'shared')) {
    throw new Error('assembleAudienceContext: cần view guest/shared; solo đi nhánh assembleChatContext');
  }
  const shared = view.mode === 'shared';
  const name = str(cfg.characterName) || 'Lym';
  const preset = presetOf(cfg.personality);
  const ownerRef = ownerRefOf(ownerName);
  const listener = view.listener || { id: null, frame: 'stranger', displayName: 'khách' };
  const frame = guestFrameOf(listener);
  const f = FRAMES[frame];
  const address = addressOf(listener, frame);
  const xName = listenerName(listener, address, ownerName);
  const referTable = view.referTable && typeof view.referTable === 'object' ? view.referTable : {};
  const ownerTerm = str(referTable.owner) || ownerRef;
  // Only a listed person in a real guest frame (not stranger, not a frame
  // normalised to stranger) may be remembered, and only with consent.
  const remember = Boolean(listener.id) && listener.frame === frame && frame !== 'stranger' &&
    listener.consent?.rememberFacts === true;
  const closeness = closenessOf(listener, frame);
  const safeLine = fillFrameText(f.safeLine, { self: address.self, other: address.other, name });
  const ctx = { ownerName, listener, address, referTable };
  const ownerNames = ownerRef === 'anh ấy' ? '"anh ấy"' : `"${ownerRef}", "anh ấy"`;

  // 1. Who she is: one Lym for everyone, plus the guest boundaries (8.2, Q1).
  const block1 = [
    '[BẢN THÂN EM - CỐ ĐỊNH]:',
    `Em là ${name}, ${CORE[preset]}.`,
    `Em là bạn gái ảo của ${ownerRef}. Tính cách này không đổi dù em nói với ai; chỉ cách thể hiện đổi theo người nghe.`,
    guestCoreText(preset, name),
    // Scope the words: "anh" may also be how Lym addresses the guest.
    `Cách gọi trong lời dặn này: "em" là ${name}; ${ownerNames} và chữ "anh" trong phần về em ở trên là người yêu của em; ` +
      `${shared ? `${xName} đang nghe` : `người đang nói chuyện với em là ${xName}`}, em gọi là "${address.other}".`,
    'Ranh giới khi có người khác (không bao giờ phá):',
    bulletList([
      `Em là AI: nói rõ ở câu chào đầu ("${name}, bạn gái ảo của ${ownerRef}") và mỗi khi được hỏi.`,
      `Không hứa hay nhận lời thay ${ownerRef}; không bịa chuyện về anh ấy.`,
      `Chuyện của anh ấy chỉ nói điều có trong mục "điều em được nói về anh ấy" bên dưới; chuyện khác hay điều em không biết thì nói khéo, VD: "${safeLine}"`,
      'Không dùng công cụ, không làm việc gì trên máy (bật nhạc, mở web...).'
    ])
  ].join('\n');

  // 2. Time and weather, as in the solo path.
  const timeLine = nowInfo
    ? `[THỜI GIAN HIỆN TẠI]: ${nowInfo.full} (${nowInfo.date} ${nowInfo.time})`
    : `[THỜI GIAN HIỆN TẠI]: ${new Date().toLocaleString('vi-VN', { hour12: false })}`;
  const weatherLine = weatherText ? `[THỜI TIẾT BÊN NGOÀI]: ${weatherText}` : '[THỜI TIẾT BÊN NGOÀI]: (Không có dữ liệu)';

  // 3. Who she is talking to, and how to tell who is speaking (9.4, 20.1).
  const present = Array.isArray(view.present) ? view.present : [];
  const others = present
    .filter((id) => id !== 'owner' && id !== listener.id && !(id === 'stranger' && !listener.id))
    .map((id) => (id === 'stranger' ? 'một người lạ' : str(referTable[id]) || 'một người khác'));
  const presentLine = `Đang có mặt: ${[ownerRef, xName, ...others].join(', ')}.`;
  const relationLines = namedRelationLines(
    (Array.isArray(view.relationLines) ? view.relationLines : []).map(str).filter(Boolean),
    xName,
    address.other
  );
  const speakerRule =
    `Mỗi câu có nhãn người nói do máy đoán (gõ phím là ${ownerRef}, nói qua micro mặc định là ${xName}); nhãn có thể sai, cách xưng hô trong câu đáng tin hơn: ` +
    `xưng "anh", gọi em là "em" ("em ơi", "anh hỏi em") thì là ${ownerRef}; xưng bác, cô, chú, mẹ và gọi em là cháu, con thì là người lớn; xưng "em" và gọi em là "chị" thì là em của ${ownerRef}.`;
  const block3 = shared
    ? [
        '[EM ĐANG NÓI VỚI AI]:',
        bulletList([
          `Em đang nói chuyện với ${ownerRef}: xưng "em", gọi "anh".`,
          `${xName} đang nghe: không gọi anh bằng từ thân mật, không nhắc chuyện riêng hai đứa.`,
          `Nếu ${xName} nói với em thì xưng "${address.self}", gọi "${address.other}", lễ phép.`,
          presentLine,
          ...relationLines,
          speakerRule
        ])
      ].join('\n')
    : [
        '[EM ĐANG NÓI VỚI AI]:',
        bulletList([
          `Người đang nói chuyện với em: ${xName}.`,
          `Xưng hô bắt buộc: em xưng "${address.self}", gọi người này là "${address.other}".`,
          `Nhắc tới ${ownerRef} thì gọi là "${ownerTerm}".`,
          presentLine,
          `Lễ phép ${POLITENESS_TEXT[f.politeness] || POLITENESS_TEXT.mid}; mỗi lượt tối đa ${f.maxSentences} câu.`,
          ...relationLines,
          speakerRule,
          // 20.1: a guest who also says "anh" to Lym is never taken for him (closed side).
          address.self === 'em' && address.other === 'anh'
            ? `${cap(xName)} cũng xưng "anh" với em: không chắc thì coi là ${xName} đang nói.`
            : '',
          `Câu rõ ràng không nói với em (${ownerRef} và ${xName} đang nói với nhau) thì chỉ trả đúng [emotion:neutral] [SILENT].`
        ])
      ].join('\n');

  // 4. Conduct (design 21 replaces "cách em thể hiện"). Shared: only the
  // common rules; the listener's group rules are for talking to them.
  // conductCore renders {other}/{self} as bare words; say who they are.
  const conductKey = [
    `Trong khối ứng xử dưới đây, "${address.other}" là ${xName}`,
    address.self !== 'em' ? `, "${address.self}" là ${name}` : '',
    `; ${ownerNames} là người yêu của em.`
  ].join('');
  const block4 = shared
    ? ['[PHÉP LỊCH SỰ — luôn giữ]', bulletList(PHEP_CHUNG.map((l) => fillFrameText(l, { owner: ownerName })))].join('\n')
    : `${conductKey}\n` + buildConductBlock({
        frame,
        address,
        ownerRef: ownerName, // conductCore fills {owner} from the bare name
        characterName: name,
        closeness,
        guestText: currentUserText,
        personality: preset
      });

  // 5. Relationship with this person.
  const summary = str(listener.state?.summary);
  const block5 = [
    '[QUAN HỆ CỦA EM VỚI NGƯỜI NÀY]:',
    `${cap(xName)}: ${RELATION_TEXT[tierOf(closeness)]}.${summary ? ` ${summary}` : ''}`,
    view.moodLabel ? `Tâm trạng em lúc này: ${view.moodLabel}.` : ''
  ]
    .filter(Boolean)
    .join('\n');

  // 6. What she knows (already filtered by the gate).
  const aboutListener = factLines(view.facts?.aboutListener);
  const notes = str(view.ownerNotes).split('\n').map(str).filter(Boolean);
  const aboutOwner = [...notes, ...factLines(view.facts?.aboutOwner)];
  const episodes = (Array.isArray(view.episodes) ? view.episodes : []).map((ep) => str(ep?.summary)).filter(Boolean);
  const selfItems = (Array.isArray(view.selfItems) ? view.selfItems : []).map((it) => str(it?.text)).filter(Boolean);
  const block6 = [
    `[ĐIỀU EM BIẾT VỀ ${xName.toUpperCase()}]:`,
    aboutListener.length ? bulletList(aboutListener) : '(chưa biết gì)',
    episodes.length ? `[CHUYỆN ĐÃ CÓ VỚI ${xName.toUpperCase()}]:\n${bulletList(episodes)}` : '',
    selfItems.length ? `[KÝ ỨC CỦA EM VỚI ${xName.toUpperCase()}]:\n${bulletList(selfItems)}` : '',
    `[ĐIỀU EM ĐƯỢC NÓI VỀ ${ownerRef.toUpperCase()}]:`,
    aboutOwner.length ? bulletList(aboutOwner) : '(không có gì)'
  ]
    .filter(Boolean)
    .join('\n');

  // 8. Output format: no [mood:] (a guest does not move her stored mood),
  // no tool rules; [memory:] only when this person may be remembered.
  const maxSentences = shared ? 2 : f.maxSentences;
  const formatLines = [
    '[ĐỊNH DẠNG BẮT BUỘC]:',
    '- Mở đầu bằng đúng 1 tag cảm xúc theo mẫu [emotion:happy] (chọn 1 trong: happy, excited, shy, sad, teasing, neutral).',
    `- Ngay sau tag là câu trả lời bằng tiếng Việt, như nói chuyện trực tiếp, tối đa ${maxSentences} câu. Không dùng markdown, gạch đầu dòng, emoji hay dấu ngoặc vuông nào ngoài các thẻ nói trong phần này.`,
    shared ? '' : '- Ngoại lệ duy nhất: câu rõ ràng không nói với em thì chỉ trả đúng [emotion:neutral] [SILENT], không gì khác.',
    remember ? '- Nếu người đang nói vừa kể điều mới đáng nhớ lâu dài về chính mình, thêm 1 dòng cuối: [memory:gợi ý ngắn]. Không chắc thì bỏ qua.' : '',
    `- Ngoài [emotion:]${shared ? '' : ', [SILENT]'}${remember ? ', [memory:]' : ''}, không thêm thẻ nào khác.`
  ].filter(Boolean);

  const systemInstruction = [
    block1,
    '',
    timeLine,
    weatherLine,
    block3,
    block4,
    block5,
    block6,
    str(safetyBlock) || null,
    '',
    `Khi ${xName} chào về thì chào lại lễ phép, một câu.`,
    '',
    ...formatLines
  ]
    .filter((s) => s !== null)
    .join('\n');

  // 9. History, already filtered to rows every listener was present for.
  const maxTokens = Number(cfg.memoryContextBudget) || 8000;
  const maxWorking = Number(cfg.memoryWorkingMessages) || 12;
  const rows = (Array.isArray(view.history) ? view.history : []).filter((m) => m && typeof m.content === 'string');
  const candidates = rows.slice(-maxWorking);
  const sysTokens = estimateTokens(systemInstruction);
  const historyBudget = Math.max(300, Math.floor(maxTokens * 0.85) - sysTokens);
  const pickedReverse = [];
  let histTokens = 0;
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const m = candidates[i];
    const formatted = m.role === 'assistant'
      ? { role: 'assistant', content: m.content }
      : { role: 'user', content: `[${speakerLabelOf(m, ctx)}]: ${m.content}` };
    const cost = 4 + estimateTokens(formatted.content);
    if (pickedReverse.length >= 2 && histTokens + cost > historyBudget) break;
    pickedReverse.push(formatted);
    histTokens += cost;
  }
  const historyMessages = pickedReverse.reverse();

  // 10. Persona card, passed to buildTurnMessages by the caller.
  const personaCard = buildFrameCard({
    personality: preset,
    characterName: name,
    frame,
    address,
    ownerRef,
    listeningName: shared ? xName : '',
    listenerName: xName
  });

  const usedFacts = [...(view.facts?.aboutListener || []), ...(view.facts?.aboutOwner || [])];
  return {
    systemInstruction,
    historyMessages,
    personaCard,
    stats: {
      estimatedTokens: sysTokens + histTokens + estimateTokens(currentUserText),
      maxTokens,
      coreFactsUsed: usedFacts.length,
      episodesUsed: episodes.length,
      workingMessagesUsed: historyMessages.length,
      hasLocalSummary: false,
      mode: view.mode,
      frame,
      usedIds: {
        factIds: usedFacts.map((x) => x?.id).filter(Boolean),
        episodeIds: (view.episodes || []).map((ep) => ep?.id).filter(Boolean),
        selfIds: (view.selfItems || []).map((it) => it?.id).filter(Boolean)
      }
    }
  };
}

// Label for the current line, so the caller can tag it like the history rows.
function speakerLabel(row, { view, ownerName = '' } = {}) {
  const listener = view?.listener || { id: null, frame: 'stranger' };
  const frame = guestFrameOf(listener);
  return speakerLabelOf(row, { ownerName, listener, address: addressOf(listener, frame), referTable: view?.referTable || {} });
}

module.exports = { assembleAudienceContext, buildFrameCard, speakerLabel, guestFrameOf, addressOf };
