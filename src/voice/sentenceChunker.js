const MIN_SENTENCE_CHARS = 12;
const BARE_EMOTION_RE =
  /^\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]$/i;

export class SentenceChunker {
  constructor({ onEmotion, onSentence, onMemory } = {}) {
    this.onEmotion = onEmotion || (() => {});
    this.onSentence = onSentence || (() => {});
    this.onMemory = onMemory || (() => {});

    this.rawBuffer = '';
    this.emotionResolved = false;
    this.emotion = 'neutral';
    this.visibleText = '';
    this.pendingSpeech = '';
    this.finished = false;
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

    // Hold back from any trailing '[' in case a [memory:...] tag is streaming in
    const bracketIdx = this.rawBuffer.indexOf('[');
    let safePart = '';
    if (bracketIdx !== -1) {
      const closeIdx = this.rawBuffer.indexOf(']', bracketIdx);
      if (closeIdx === -1) {
        safePart = this.rawBuffer.slice(0, bracketIdx);
        this.rawBuffer = this.rawBuffer.slice(bracketIdx);
      } else {
        const fullTag = this.rawBuffer.slice(bracketIdx, closeIdx + 1);
        const memMatch = fullTag.match(/^\[memory:([^\]]+)\]$/i);
        const emoMatch =
          fullTag.match(/^\[emotion:([a-zA-Z_-]+)\]$/i) ||
          fullTag.match(BARE_EMOTION_RE);
        if (memMatch) {
          this.onMemory(memMatch[1].trim());
          safePart = this.rawBuffer.slice(0, bracketIdx);
          this.rawBuffer = this.rawBuffer.slice(closeIdx + 1);
        } else if (emoMatch) {
          this.emotion = emoMatch[1].toLowerCase();
          this.onEmotion(this.emotion);
          safePart = this.rawBuffer.slice(0, bracketIdx);
          this.rawBuffer = this.rawBuffer.slice(closeIdx + 1);
        } else {
          safePart = this.rawBuffer.slice(0, closeIdx + 1);
          this.rawBuffer = this.rawBuffer.slice(closeIdx + 1);
        }
      }
    } else {
      safePart = this.rawBuffer;
      this.rawBuffer = '';
    }

    if (!safePart) return;

    this.visibleText += safePart;
    this.pendingSpeech += safePart;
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

      const sentence = this.pendingSpeech.slice(0, splitIdx).trim();
      this.pendingSpeech = this.pendingSpeech.slice(splitIdx).replace(/^\s+/, '');
      if (sentence) {
        this.onSentence(sentence);
      }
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

      leftover = leftover
        .replace(/\[(?:emotion|memory):[^\]]*\]/gi, '')
        .replace(/\[(tsundere|teasing|excited|happy|angry|sad|shy|neutral)\]/gi, '')
        .trim();
      if (leftover) {
        this.visibleText = (this.visibleText + ' ' + leftover).trim();
        this.pendingSpeech = (this.pendingSpeech + ' ' + leftover).trim();
      }
    }

    this._drainSentences();

    const tail = this.pendingSpeech.trim();
    this.pendingSpeech = '';
    if (tail) {
      this.onSentence(tail);
    }
  }

  getVisibleText() {
    return this.visibleText.trim();
  }
}
