const MIN_SENTENCE_CHARS = 12;
// A tool call the model wrote out as text, e.g. [vrm_action emotion="happy"]:
// never shown or spoken. Plain brackets like [2] or [Mướp] stay.
const PSEUDO_TOOL_TAG_RE = /^\[[a-z][a-z0-9_]*(?:\s+[a-z_]+\s*=[^\]]*|\s*\/)\]$|^\[[a-z][a-z0-9]*_[a-z0-9_]*\s*[:{(][^\]]*\]$/i;
// The model's hidden appraisal of his line, e.g. [anh:buon|bi_che]: never shown or spoken.
const APPRAISAL_TAG_RE = /^\[\s*anh\s*:[^\]]*\]$/i;
// The labels his prompt puts on guests' rows (2.2L), if the model copies them:
// "[em nói với mẹ anh]: …", "[lúc có mẹ anh] mẹ anh: …". Never shown or spoken.
const GUEST_LABEL_RE = /^\[(?:em nói với|lúc có)[^\]]*\]$/iu;
// 11/12/2026: chỉ đạo giọng cho Fish, model viết [giọng: thở dài khẽ]. Gửi giọng đọc dạng
// [thở dài khẽ], không bao giờ hiện lên màn hình.
const VOICE_TAG_RE = /^\[\s*giọng\s*:\s*([^\]]{1,120})\]$/iu;
// Cặp thẻ của Fish (<whisper>…</whisper>, <stress>…</stress>): giữ cho giọng đọc, giấu khỏi chữ hiện.
const SCOPED_TAG_RE = /<\/?[a-z][a-z-]{1,30}>/g;
const BARE_EMOTION_RE =
  /^\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]$/i;

export class SentenceChunker {
  constructor({ onEmotion, onSentence, onMemory, onMood, onTinBreak } = {}) {
    this.onEmotion = onEmotion || (() => {});
    // Her reply is 1–3 messages, one per line: called between two messages,
    // right before the first sentence of the next one (bổ sung 3).
    this.onTinBreak = onTinBreak || (() => {});
    this.pendingBreak = false;
    this.emittedAny = false;
    this.onSentence = onSentence || (() => {});
    this.onMemory = onMemory || (() => {});
    this.onMood = onMood || (() => {});

    this.rawBuffer = '';
    this.emotionResolved = false;
    this.emotion = 'neutral';
    this.visibleText = '';
    this.pendingSpeech = '';
    this.labelTail = false;
    this.finished = false;
    // Cặp thẻ đang mở dở khi một câu bị cắt (vd. <whisper> kéo qua hai câu).
    this.openScoped = '';
  }

  push(delta) {
    if (this.finished || !delta) return;
    this.rawBuffer += delta;

    // Wait until leading [emotion:...] tag is resolved or definitely absent
    if (!this.emotionResolved) {
      const trimmedStart = this.rawBuffer.trimStart();
      if (trimmedStart.startsWith('[')) {
        const closeIdx = trimmedStart.indexOf(']');
        if (closeIdx === -1) {
          if (trimmedStart.length < 40) {
            return; // Still buffering [emotion:...]
          }
          // Malformed bracket > 40 chars, treat as normal text
          this.emotionResolved = true;
        } else {
          const tag = trimmedStart.slice(0, closeIdx + 1);
          const match =
            tag.match(/^\[emotion:([a-zA-Z_-]+)\]$/i) || tag.match(BARE_EMOTION_RE);
          if (match) {
            this.emotion = match[1].toLowerCase();
            this.onEmotion(this.emotion);
            this.rawBuffer = trimmedStart.slice(closeIdx + 1).replace(/^\s+/, '');
          }
          this.emotionResolved = true;
        }
      } else if (trimmedStart.length > 0) {
        this.emotionResolved = true;
      } else {
        return;
      }
    }

    // Hold back from any trailing '[' in case a [memory:...] or [mood:...] tag is streaming in
    let safePart = '';
    // Chữ chỉ gửi giọng đọc (thẻ chỉ đạo), không hiện.
    let speechOnly = [];
    while (this.rawBuffer.length > 0) {
      // After a copied guest label: drop the "<name>:" that follows it.
      if (this.labelTail) {
        const colon = this.rawBuffer.indexOf(':');
        const nl = this.rawBuffer.indexOf('\n');
        if (colon !== -1 && colon <= 40 && (nl === -1 || colon < nl)) {
          this.rawBuffer = this.rawBuffer.slice(colon + 1).replace(/^ +/, '');
          this.labelTail = false;
          continue;
        }
        if (this.rawBuffer.length <= 40 && nl === -1) break; // wait for more
        this.labelTail = false;
      }
      const bracketIdx = this.rawBuffer.indexOf('[');
      if (bracketIdx === -1) {
        safePart += this.rawBuffer;
        this.rawBuffer = '';
        break;
      }

      if (bracketIdx > 0) {
        safePart += this.rawBuffer.slice(0, bracketIdx);
        this.rawBuffer = this.rawBuffer.slice(bracketIdx);
      }

      const closeIdx = this.rawBuffer.indexOf(']');
      if (closeIdx === -1) {
        if (this.rawBuffer.length > 180) {
          safePart += this.rawBuffer;
          this.rawBuffer = '';
        }
        break;
      }

      const fullTag = this.rawBuffer.slice(0, closeIdx + 1);
      const rest = this.rawBuffer.slice(closeIdx + 1);
      const memMatch = fullTag.match(/^\[memory:([^\]]+)\]$/i);
      const moodMatch = fullTag.match(/^\[mood:([^\]]+)\]$/i);
      const emoMatch =
        fullTag.match(/^\[emotion:([a-zA-Z_-]+)\]$/i) ||
        fullTag.match(BARE_EMOTION_RE);

      const voiceMatch = fullTag.match(VOICE_TAG_RE);
      if (voiceMatch) {
        speechOnly.push({ at: safePart.length, tag: `[${voiceMatch[1].trim()}] ` });
        this.rawBuffer = rest.replace(/^ +/, '');
      } else if (memMatch) {
        this.onMemory(memMatch[1].trim());
        this.rawBuffer = rest;
      } else if (moodMatch) {
        this.onMood(moodMatch[1].trim());
        this.rawBuffer = rest;
      } else if (emoMatch) {
        this.emotion = emoMatch[1].toLowerCase();
        this.onEmotion(this.emotion);
        this.rawBuffer = rest;
      } else if (APPRAISAL_TAG_RE.test(fullTag)) {
        this.rawBuffer = rest;
      } else if (PSEUDO_TOOL_TAG_RE.test(fullTag)) {
        this.rawBuffer = rest.replace(/^ +/, '');
      } else if (GUEST_LABEL_RE.test(fullTag)) {
        this.rawBuffer = rest.replace(/^ +/, '');
        this.labelTail = true;
      } else {
        safePart += fullTag;
        this.rawBuffer = rest;
      }
    }

    if (!safePart && !speechOnly.length) return;

    this.visibleText += safePart;
    let speech = safePart;
    for (let i = speechOnly.length - 1; i >= 0; i -= 1) {
      const { at, tag } = speechOnly[i];
      speech = speech.slice(0, at) + tag + speech.slice(at);
    }
    this.pendingSpeech += speech;
    this._drainSentences();
  }

  _drainSentences() {
    while (this.pendingSpeech.length > 0) {
      let splitIdx = -1;
      for (let i = 0; i < this.pendingSpeech.length; i++) {
        const ch = this.pendingSpeech[i];
        if (ch === '\n' || ch === '!' || ch === '?' || ch === '~' || ch === '…') {
          if (i + 1 >= MIN_SENTENCE_CHARS || ch === '\n') {
            splitIdx = i + 1;
            break;
          }
        } else if (ch === '.') {
          const prev = this.pendingSpeech[i - 1] || '';
          const next = this.pendingSpeech[i + 1] || '';
          const isDecimal = /\d/.test(prev) && /\d/.test(next);
          const isEllipsis = next === '.';
          if (!isDecimal && !isEllipsis && i + 1 >= MIN_SENTENCE_CHARS) {
            splitIdx = i + 1;
            break;
          }
        }
      }

      if (splitIdx === -1) break;

      const consumed = this.pendingSpeech.slice(0, splitIdx);
      const sentence = consumed.trim();
      const rest = this.pendingSpeech.slice(splitIdx);
      const lead = rest.match(/^\s*/)[0];
      this.pendingSpeech = rest.slice(lead.length);
      if (sentence) this._emitSentence(sentence);
      if (consumed.endsWith('\n') || lead.includes('\n')) this.pendingBreak = true;
    }
  }

  finish() {
    if (this.finished) return;
    this.finished = true;

    if (this.rawBuffer) {
      let leftover = this.rawBuffer;
      this.rawBuffer = '';

      const emoMatch =
        leftover.match(/^\s*\[emotion:([a-zA-Z_-]+)\]\s*/i) ||
        leftover.match(/^\s*\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]\s*/i);
      if (emoMatch && !this.emotionResolved) {
        this.emotion = emoMatch[1].toLowerCase();
        this.onEmotion(this.emotion);
        leftover = leftover.slice(emoMatch[0].length);
      }

      const memMatch = leftover.match(/\[memory:([^\]]+)\]/i);
      if (memMatch) {
        this.onMemory(memMatch[1].trim());
        leftover = leftover.replace(memMatch[0], '');
      }

      const moodMatch = leftover.match(/\[mood:([^\]]+)\]/i);
      if (moodMatch) {
        this.onMood(moodMatch[1].trim());
        leftover = leftover.replace(moodMatch[0], '');
      }

      const speechLeft = leftover.replace(/\[\s*giọng\s*:\s*([^\]]{1,120})\]/giu, '[$1]');
      leftover = leftover.replace(/\[\s*giọng\s*:[^\]]*\]/giu, '');
      leftover = leftover
        .replace(/\[(?:emotion|memory|mood):[^\]]*\]/gi, '')
        .replace(/\[\s*anh\s*:[^\]]*\]/gi, '')
        .replace(/\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/gi, '')
        .trim();
      if (leftover) {
        this.visibleText = (this.visibleText + ' ' + leftover).trim();
        const spoken = speechLeft
          .replace(/\[(?:emotion|memory|mood):[^\]]*\]/gi, '')
          .replace(/\[\s*anh\s*:[^\]]*\]/gi, '')
          .replace(/\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/gi, '')
          .trim();
        this.pendingSpeech = (this.pendingSpeech + ' ' + spoken).trim();
      }
    }

    this._drainSentences();

    const tail = this.pendingSpeech.trim();
    this.pendingSpeech = '';
    if (tail) {
      this._emitSentence(tail);
    }
  }

  _emitSentence(raw) {
    // Cặp thẻ bị cắt ngang câu: mở lại ở đầu câu sau, đóng ở cuối câu này.
    let sentence = this.openScoped ? `<${this.openScoped}>${raw}` : raw;
    const stack = [];
    for (const m of sentence.matchAll(/<(\/?)([a-z][a-z-]{1,30})>/g)) {
      if (!m[1]) stack.push(m[2]);
      else {
        const idx = stack.lastIndexOf(m[2]);
        if (idx >= 0) stack.splice(idx, 1);
      }
    }
    this.openScoped = stack.at(-1) || '';
    if (stack.length) sentence += stack.reverse().map((t) => `</${t}>`).join('');
    // Câu chỉ toàn thẻ (không có chữ để đọc) thì bỏ.
    const words = sentence.replace(SCOPED_TAG_RE, '').replace(/\[[^\]]*\]/g, '').trim();
    if (!words) return;
    if (this.pendingBreak && this.emittedAny) this.onTinBreak();
    this.pendingBreak = false;
    this.emittedAny = true;
    this.onSentence(sentence);
  }

  getVisibleText() {
    // Giấu cặp thẻ của Fish, kể cả mẩu "<whis" còn đang stream tới.
    return this.visibleText
      .replace(SCOPED_TAG_RE, '')
      .replace(/<\/?[a-z-]*$/, '')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/ +([,.!?…])/g, '$1')
      .trim();
  }
}
