import { SentenceChunker } from './sentenceChunker.js';
import { AudioQueue, randomTinPauseMs } from './audioQueue.js';
import { gestureForEmotion } from './emotionGesture.js';
import { VadController } from './vadController.js';
import { screenPlan } from '../vision/screenAttachPolicy.js';

export const TURN_STATES = {
  IDLE: 'IDLE',
  LISTENING: 'LISTENING',
  TRANSCRIBING: 'TRANSCRIBING',
  THINKING: 'THINKING',
  SPEAKING: 'SPEAKING'
};

export class TurnManager {
  constructor({
    api,
    stage,
    onStateChange,
    onBubbleUpdate,
    onBubbleFade,
    onMicVolume,
    onUserMessage,
    onAssistantFinal,
    // A message (tin) of her reply starts being spoken: show it now.
    onTinStart,
    // 2.3f: he spoke over her: keep only the first n messages on screen.
    onReplyCut
  } = {}) {
    this.api = api;
    this.stage = stage;
    this.onStateChange = onStateChange || (() => {});
    this.onBubbleUpdate = onBubbleUpdate || (() => {});
    this.onBubbleFade = onBubbleFade || (() => {});
    this.onMicVolume = onMicVolume || (() => {});
    this.onUserMessage = onUserMessage || (() => {});
    this.onAssistantFinal = onAssistantFinal || (() => {});
    this.onTinStart = onTinStart || (() => {});
    this.onReplyCut = onReplyCut || (() => {});
    // 2.3f: the reply main has saved and she is still saying, and how many of
    // its messages really started playing ({ turnId, heard }).
    this.speakingReply = null;
    this.heardTins = { turnId: null, count: 0 };
    this.lateCut = null;

    this.state = TURN_STATES.IDLE;
    this.activeSource = null;
    this.turnSeq = 0;
    this.activeTurnId = null;
    this.config = {};
    this.activeChunker = null;
    this.lastSceneSummary = '';

    this.turnMetrics = null;

    this.audioQueue = new AudioQueue({
      api,
      stage,
      onTinStart: (turnId, index) => this.onTinStart(turnId, index),
      onTinAudible: (turnId, index) => {
        if (this.heardTins.turnId !== turnId) this.heardTins = { turnId, count: 0 };
        this.heardTins.count = Math.max(this.heardTins.count, index + 1);
      },
      onSpeakingChange: (speaking) => {
        this.vad.setAiSpeaking(speaking);
        if (speaking && this.state === TURN_STATES.THINKING) {
          this._setState(TURN_STATES.SPEAKING);
        }
      },
      onFirstAudio: (turnId) => {
        if (this.turnMetrics && this.turnMetrics.turnId === turnId && this.turnMetrics.ttsStartTs) {
          this.turnMetrics.ttsFirstAudioMs = Math.round(
            performance.now() - this.turnMetrics.ttsStartTs
          );
        }
      },
      onAllFinished: (turnId) => {
        if (turnId !== this.activeTurnId) return;
        if (this.speakingReply?.turnId === turnId) this.speakingReply = null;
        this._finishTurnMetrics();
        this._setState(TURN_STATES.IDLE);
        this.onBubbleFade(7000);
      }
    });

    this.vad = new VadController({
      api,
      onSpeechStart: () => {
        if (this.state === TURN_STATES.IDLE) {
          this.activeSource = 'voice';
          this._setState(TURN_STATES.LISTENING);
        }
      },
      onSpeechEnd: (wavBytes) => {
        if (!wavBytes) {
          if (this.state === TURN_STATES.LISTENING) {
            this._setState(TURN_STATES.IDLE);
          }
          return;
        }
        this.handleVoiceAudio(wavBytes);
      },
      onBargeIn: () => {
        this.interruptCurrentTurn('barge_in');
      },
      onVolume: (lvl) => this.onMicVolume(lvl),
      onError: (msg) => {
        this.api.recordError?.({ module: 'vad', message: msg });
        this.onBubbleUpdate(`Lỗi Micro: ${msg}`, 'micro');
        this.onBubbleFade(6000);
      }
    });

    this.fillerSpokenForTurn = false;
    this._unsubscribeToolEvent = this.api.onToolEvent?.((evt = {}) => {
      if (evt.turnId !== this.activeTurnId) return;
      if (evt.phase === 'start') {
        const label = evt.label || evt.toolName || 'tool';
        this.onBubbleUpdate(`${label}...`, 'đang xử lý...', {
          isPlaceholder: true,
          turnId: evt.turnId
        });
        if (evt.slow && evt.fillerText && !this.fillerSpokenForTurn) {
          this.fillerSpokenForTurn = true;
          this.audioQueue.enqueue(evt.turnId, evt.fillerText, 'neutral');
        }
      }
    });

    // 2.3g: mắt bật mà main quyết xem màn hình thì mới hiện "Đang nhìn màn hình...".
    this._unsubscribeScreen = this.api.onScreenAttached?.(({ turnId } = {}) => {
      if (turnId !== this.activeTurnId || this.state !== TURN_STATES.THINKING) return;
      this.onBubbleUpdate('Đang nhìn màn hình...', 'đang nghĩ...', { isPlaceholder: true, turnId });
    });

    this._unsubscribeChunk = this.api.onLlmChunk(({ turnId, delta }) => {
      if (turnId !== this.activeTurnId || !this.activeChunker) return;
      if (this.turnMetrics && this.turnMetrics.llmFirstTokenMs === null) {
        this.turnMetrics.llmFirstTokenMs = Math.round(
          performance.now() - this.turnMetrics.llmStartTs
        );
      }
      this.activeChunker.push(delta);
      const visible = this.activeChunker.getVisibleText();
      if (visible) {
        const badgePrefix = this.config.badgePrefix || 'Gatebox';
        this.onBubbleUpdate(visible, `${badgePrefix} · ${this.activeChunker.emotion}`, {
          isPlaceholder: false,
          turnId,
          emotion: this.activeChunker.emotion
        });
      }
    });
  }

  _setState(next) {
    if (next === TURN_STATES.IDLE) {
      this.activeSource = null;
    }
    if (this.state !== next) {
      this.state = next;
      this.onStateChange(next, { source: this.activeSource });
    }
  }

  isBusy() {
    return this.state !== TURN_STATES.IDLE;
  }

  isAiSpeaking() {
    return this.state === TURN_STATES.SPEAKING || this.audioQueue.isPlaying;
  }

  // Con mắt bật (2.3g): main tự quyết câu nào nói về màn hình mới kèm ảnh.
  setAlwaysAttachScreen(on) {
    this.alwaysAttachScreen = Boolean(on);
  }

  setSceneSummary(summary) {
    if (summary) this.lastSceneSummary = summary;
  }

  async applyConfig(cfg) {
    this.config = cfg || {};
    if (this.config.ttsEnabled === false) this.stopVoice();
    this.audioQueue.setTtsEnabled(this.config.ttsEnabled !== false);
    await this.vad.configure(cfg);
  }

  interruptCurrentTurn(reason = 'manual') {
    const prevTurnId = this.activeTurnId;
    if (prevTurnId !== null) {
      this.api.abortTurn(prevTurnId);
    }
    // 2.3f: cut while still saying a saved reply: only what she said stays.
    const cut = this.speakingReply;
    this.speakingReply = null;
    const heard = (id) => (this.heardTins.turnId === id ? this.heardTins.count : 0);
    if (this.config.ttsEnabled !== false && prevTurnId !== null) {
      if (cut && cut.turnId === prevTurnId) {
        this._sendCut(prevTurnId, heard(prevTurnId));
      } else if (this.state === TURN_STATES.THINKING || this.state === TURN_STATES.SPEAKING) {
        // Main may have saved the reply already while its answer is still on
        // the way here: if it comes back saved, cut it then (review finding 3).
        this.lateCut = { turnId: prevTurnId, keepTins: heard(prevTurnId) };
      }
    }
    this.audioQueue.stopAndClear();
    this.activeChunker = null;
    this.vad.setAiSpeaking(false);
    this.vad.setTranscribing(false);
    this.activeTurnId = null;

    if (reason === 'barge_in') {
      this.activeSource = 'voice';
      this._setState(TURN_STATES.LISTENING);
    } else {
      this._setState(TURN_STATES.IDLE);
    }
  }

  _sendCut(turnId, keepTins) {
    try {
      this.api.cutReply?.({ turnId, keepTins });
      this.onReplyCut(turnId, keepTins);
    } catch {
      // the screen and history stay as they were; never break the interrupt
    }
  }

  // Voice switched off while she speaks (2.3f, review finding 2): the turn
  // ends here, every message stays (the chat shows them all), nothing is cut.
  stopVoice() {
    this.audioQueue.stopAndClear();
    if (this.speakingReply?.turnId === this.activeTurnId) {
      this.speakingReply = null;
      this._finishTurnMetrics();
      this._setState(TURN_STATES.IDLE);
      this.onBubbleFade(8000);
    }
    this.speakingReply = null;
  }

  async handleVoiceAudio(wavBytes) {
    if (this.state === TURN_STATES.TRANSCRIBING) {
      return;
    }
    if (this.state === TURN_STATES.THINKING || this.state === TURN_STATES.SPEAKING) {
      this.interruptCurrentTurn('new_voice');
    }

    const turnId = ++this.turnSeq;
    this.activeTurnId = turnId;
    this.activeSource = 'voice';
    this._setState(TURN_STATES.TRANSCRIBING);
    this.onBubbleUpdate('Đang nghe anh nói...', 'mic', { isPlaceholder: true, turnId });

    const t0 = performance.now();
    this.turnMetrics = {
      turnId,
      source: 'voice',
      turnStartTs: t0,
      sttMs: null,
      llmStartTs: null,
      llmFirstTokenMs: null,
      ttsStartTs: null,
      ttsFirstAudioMs: null
    };

    let res;
    this.vad.setTranscribing(true);
    try {
      res = await this.api.transcribeAudio({ turnId, wavBytes });
    } catch (err) {
      if (turnId !== this.activeTurnId) return;
      this.onBubbleUpdate(`Lỗi STT: ${err?.message || 'Không nhận diện được'}`, 'lỗi mic');
      this.onBubbleFade(6000);
      this.activeTurnId = null;
      this._setState(TURN_STATES.IDLE);
      return;
    } finally {
      this.vad.setTranscribing(false);
    }

    if (turnId !== this.activeTurnId) return;

    if (!res?.ok) {
      if (res?.aborted) {
        this._setState(TURN_STATES.IDLE);
        return;
      }
      this.onBubbleUpdate(`Lỗi STT: ${res?.error || 'Không nhận diện được'}`, 'lỗi mic');
      this.onBubbleFade(6000);
      this.activeTurnId = null;
      this._setState(TURN_STATES.IDLE);
      return;
    }

    this.turnMetrics.sttMs = res.latencyMs ?? Math.round(performance.now() - t0);
    const text = (res.text || '').trim();
    if (!text) {
      this.activeTurnId = null;
      this._setState(TURN_STATES.IDLE);
      this.onBubbleFade(2000);
      return;
    }

    const plan = screenPlan({ eyeOn: this.alwaysAttachScreen, text });
    this.onUserMessage(text, { source: 'voice', attachScreen: plan.attachScreen, turnId });
    await this._runLlmTurn({
      turnId,
      text,
      ...plan,
      source: 'voice',
      inputSource: 'voice'
    });
  }

  // inputSource: 'typed' (keyboard) or 'voice'; unknown means voice (2.2L: a voice line may be a guest's).
  // 2.3k: tín hiệu cho phần động tác (chỉ tên tình huống và lời anh bảo biểu diễn).
  _motionMeta(res = {}, userText = '', isGreeting = false) {
    return {
      situationIds: Array.isArray(res.situationIds) ? res.situationIds : [],
      perform: res.perform || null,
      isFarewell: Boolean(res.isFarewell),
      userText,
      isGreeting: Boolean(isGreeting)
    };
  }

  async sendText(text, { attachScreen = false, isGreeting = false, inputSource = 'voice' } = {}) {
    const clean = String(text || '').trim();
    if (!isGreeting && !clean) return;

    if (this.state === TURN_STATES.THINKING || this.state === TURN_STATES.SPEAKING) {
      this.interruptCurrentTurn('new_text');
    }

    const turnId = ++this.turnSeq;
    this.activeTurnId = turnId;
    this.activeSource = isGreeting ? 'greeting' : 'text';
    this.turnMetrics = {
      turnId,
      source: isGreeting ? 'greeting' : 'text',
      turnStartTs: performance.now(),
      sttMs: null,
      llmStartTs: null,
      llmFirstTokenMs: null,
      ttsStartTs: null,
      ttsFirstAudioMs: null
    };

    const plan = screenPlan({ eyeOn: this.alwaysAttachScreen, text: clean, attachScreen, isGreeting });
    if (!isGreeting) {
      this.onUserMessage(clean, { source: 'text', attachScreen: plan.attachScreen, turnId });
    }
    await this._runLlmTurn({
      turnId,
      text: clean,
      ...plan,
      isGreeting,
      source: isGreeting ? 'greeting' : 'text',
      inputSource: inputSource === 'typed' ? 'typed' : 'voice'
    });
  }

  async _runLlmTurn({ turnId, text, attachScreen = false, eyeOn = false, screenFallback = false, isGreeting = false, inputSource = 'voice' }) {
    if (turnId !== this.activeTurnId) return;

    this._setState(TURN_STATES.THINKING);
    if (!isGreeting) {
      this.onBubbleUpdate(attachScreen ? 'Đang nhìn màn hình...' : '...', 'đang nghĩ...', {
        isPlaceholder: true,
        turnId
      });
    }

    this.fillerSpokenForTurn = false;
    this.audioQueue.startTurn(turnId);
    const badgePrefix = this.config.badgePrefix || 'Gatebox';

    if (this.turnMetrics) {
      this.turnMetrics.llmStartTs = performance.now();
    }

    let tinIndex = 0;
    let gestured = false;
    const chunker = new SentenceChunker({
      onEmotion: (emotion) => {
        if (turnId !== this.activeTurnId) return;
        this.stage?.setEmotion(emotion, 9);
        // One movement per reply, picked from her emotion tag.
        if (!gestured) {
          gestured = true;
          this._gestureFor(emotion, isGreeting);
        }
      },
      onSentence: (sentence) => {
        if (turnId !== this.activeTurnId) return;
        if (this.turnMetrics && !this.turnMetrics.ttsStartTs) {
          this.turnMetrics.ttsStartTs = performance.now();
        }
        this.audioQueue.enqueue(turnId, sentence, chunker.emotion, { tinIndex });
      },
      // Between two of her messages: a short random pause, like typing the next one.
      onTinBreak: () => {
        if (turnId !== this.activeTurnId) return;
        tinIndex += 1;
        this.audioQueue.enqueuePause(turnId, randomTinPauseMs());
      },
      onMemory: () => {}
    });
    this.activeChunker = chunker;

    const res = await this.api.chatStream({
      turnId,
      text,
      attachScreen,
      // 2.3g: mắt bật thì main hỏi Decision có xem màn hình không.
      eyeOn,
      screenFallback,
      isGreeting,
      inputSource,
      sceneSummary: this.lastSceneSummary,
      // 2.3f: main holds back the memory jobs only when she will speak.
      ttsEnabled: this.config.ttsEnabled !== false
    });

    if (turnId !== this.activeTurnId) {
      // Cut while main was saving: the saved reply is trimmed to what she said.
      const late = this.lateCut;
      if (late?.turnId === turnId) {
        this.lateCut = null;
        if (res?.ok && !res.silent && res.reply) this._sendCut(turnId, late.keepTins);
      }
      return;
    }

    if (!res?.ok) {
      if (res?.aborted) {
        this._setState(TURN_STATES.IDLE);
        return;
      }
      this.stage?.setEmotion('sad', 5);
      // Main already turns model errors into a sentence he understands.
      this.onBubbleUpdate(res?.friendly ? res.error : `Lỗi kết nối AI: ${res?.error || 'Không rõ'}`, 'lỗi');
      this.onBubbleFade(9000);
      this.activeTurnId = null;
      this.activeChunker = null;
      this._setState(TURN_STATES.IDLE);
      return;
    }

    if (res.silent) {
      this.activeTurnId = null;
      this.activeChunker = null;
      this._setState(TURN_STATES.IDLE);
      this.onBubbleFade(0);
      return;
    }

    // If provider returned non-streamed fallback or leftover text
    const fallbackSuffix = res.usedFallback ? ' · dự phòng' : '';
    if (!chunker.getVisibleText() && res.reply) {
      this.stage?.setEmotion(res.emotion || 'neutral', 9);
      if (!gestured) this._gestureFor(res.emotion, isGreeting);
      this.onBubbleUpdate(
        res.reply,
        (res.badge || `${badgePrefix} · ${res.emotion}`) + fallbackSuffix,
        {
          isPlaceholder: false,
          turnId,
          emotion: res.emotion || 'neutral'
        }
      );
      this.onAssistantFinal(res.reply, res.emotion || 'neutral', { turnId, ...this._motionMeta(res, text, isGreeting) });
      if (this.turnMetrics && !this.turnMetrics.ttsStartTs) {
        this.turnMetrics.ttsStartTs = performance.now();
      }
      this._enqueueTins(turnId, res.reply, res.emotion);
    } else {
      chunker.finish();
      const finalText = chunker.getVisibleText() || res.reply;
      const finalEmo = res.emotion || chunker.emotion;
      this.onBubbleUpdate(
        finalText,
        (res.badge || `${badgePrefix} · ${finalEmo}`) + fallbackSuffix,
        {
          isPlaceholder: false,
          turnId,
          emotion: finalEmo
        }
      );
      this.onAssistantFinal(finalText, finalEmo, { turnId, ...this._motionMeta(res, text, isGreeting) });
    }

    this.activeChunker = null;

    if (this.config.ttsEnabled !== false) {
      // 2.3f: main has saved her reply; until she has said all of it, an
      // interrupt trims it to what she said.
      this.speakingReply = { turnId };
      this.audioQueue.markStreamDone(turnId);
      if (!this.audioQueue.isPlaying && !this.audioQueue.draining && this.audioQueue.queue.length === 0) {
        if (this.speakingReply?.turnId === turnId) this.speakingReply = null;
        this._finishTurnMetrics();
        this._setState(TURN_STATES.IDLE);
        this.onBubbleFade(8000);
      }
    } else {
      this._finishTurnMetrics();
      this._setState(TURN_STATES.IDLE);
      this.onBubbleFade(8000);
    }
  }

  _gestureFor(emotion, isGreeting) {
    try {
      const g = gestureForEmotion(emotion, { isGreeting });
      if (g !== 'none') this.stage?.playGesture?.(g, 2.5);
    } catch {
      // a gesture must never break a turn
    }
  }

  // Her whole reply at once (not streamed): each message in turn, a short
  // random pause between them.
  _enqueueTins(turnId, text, emotion) {
    const tins = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    tins.forEach((tin, i) => {
      if (i > 0) this.audioQueue.enqueuePause(turnId, randomTinPauseMs());
      this.audioQueue.enqueue(turnId, tin, emotion, { tinIndex: i });
    });
  }

  presentProactiveTurn({ reply, emotion = 'neutral', badge, turnId: givenTurnId } = {}) {
    const clean = String(reply || '').trim();
    if (!clean || this.isBusy()) return false;

    // Main's id when it has one (proactive message), so the trace window
    // records its voice and screen on the right turn.
    const turnId = Number.isFinite(givenTurnId) ? givenTurnId : ++this.turnSeq;
    this.activeTurnId = turnId;
    this.activeSource = 'vision';
    const badgePrefix = this.config.badgePrefix || 'Gatebox';

    this.turnMetrics = {
      turnId,
      source: 'vision',
      turnStartTs: performance.now(),
      sttMs: null,
      llmStartTs: null,
      llmFirstTokenMs: null,
      ttsStartTs: performance.now(),
      ttsFirstAudioMs: null
    };

    this.stage?.setEmotion(emotion, 8);
    this._gestureFor(emotion, false);
    this.onBubbleUpdate(clean, badge || `${badgePrefix} · ${emotion}`, {
      isPlaceholder: false,
      turnId,
      emotion,
      isProactive: true
    });
    this.onAssistantFinal(clean, emotion, { turnId, isProactive: true });

    if (this.config.ttsEnabled !== false) {
      this._setState(TURN_STATES.SPEAKING);
      this.fillerSpokenForTurn = false;
    this.audioQueue.startTurn(turnId);
      this._enqueueTins(turnId, clean, emotion);
      this.audioQueue.markStreamDone(turnId);
    } else {
      this._finishTurnMetrics();
      this._setState(TURN_STATES.IDLE);
      this.onBubbleFade(8000);
    }
    return true;
  }

  _finishTurnMetrics() {
    if (!this.turnMetrics) return;
    const totalMs = Math.round(performance.now() - this.turnMetrics.turnStartTs);
    this.api.recordLatency?.({
      turnId: this.turnMetrics.turnId,
      source: this.turnMetrics.source,
      sttMs: this.turnMetrics.sttMs,
      llmFirstTokenMs: this.turnMetrics.llmFirstTokenMs,
      ttsFirstAudioMs: this.turnMetrics.ttsFirstAudioMs,
      totalMs
    });
    this.turnMetrics = null;
  }

  async playPreviewAudio(base64) {
    return this.audioQueue.playSingleDirect(base64);
  }

  destroy() {
    this.interruptCurrentTurn('destroy');
    this.vad.stopStream();
    this._unsubscribeChunk?.();
    this._unsubscribeToolEvent?.();
    this._unsubscribeScreen?.();
  }
}
