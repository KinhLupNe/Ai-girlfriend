// 2.3h Live Duplex: phiên song công với Gemini Live Duplex 1 qua Live Interactions
// API (WebSocket ở tiến trình chính, key gửi bằng header, không ra giao diện).
// Kế thừa LiveSessionManager để dùng lại phần lưu lời thoại, chấm câu, thẻ hỗ trợ,
// cửa sổ luồng và đổi người nghe (2.2L). Chỉ thay phần nối, gửi, nhận.
const telemetry = require('./telemetry.cjs');
const memoryStore = require('./memoryStore.cjs');
const moodService = require('./moodService.cjs');
const {
  LiveSessionManager,
  resolveLiveApiKey,
  buildLiveSystemInstruction,
  buildLiveToolsHint,
  liveToolSchemas
} = require('./liveService.cjs');
const {
  DUPLEX_MODEL,
  duplexSettings,
  buildDuplexCreateParams,
  createEventReader,
  createTurnAssembler
} = require('./duplexProtocol.cjs');

// 100 ms tiếng câm PCM 16 kHz 16-bit mono. Duplex cần luồng tiếng không ngắt:
// ngừng gửi thì model đứng, im 60 giây thì phiên đóng (tài liệu Google, đo 18/12).
const SILENCE_B64 = Buffer.alloc(3200).toString('base64');
const KEEPALIVE_TICK_MS = 100;
const KEEPALIVE_AFTER_MS = 200;
const MAX_RECONNECTS = 3;
const TEXT_BLOCKED = 'Live Duplex chỉ nghe giọng nói, chưa nhận chữ gõ. Anh nói với em nhé, hoặc tắt DUPLEX để gõ.';

async function defaultLoadSdk() {
  return import('@google/genai');
}

function friendlyDuplexError(err) {
  const msg = String(err?.message || err || '');
  const status = Number(err?.status || err?.code || err?.httpStatus);
  if (status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    return 'Hết lượt Live Duplex rồi anh (gói miễn phí 5 phiên/ngày, 1 phiên cùng lúc). Anh dùng nút LIVE nhé.';
  }
  if (status === 401 || status === 403 || /API key|permission|PERMISSION_DENIED/i.test(msg)) {
    return `Key Gemini không mở được Live Duplex (${msg.slice(0, 120)}).`;
  }
  return `Không kết nối được Live Duplex: ${msg.slice(0, 200) || 'lỗi không rõ'}`;
}

class DuplexSessionManager extends LiveSessionManager {
  constructor({ loadSdk = defaultLoadSdk, now = () => Date.now() } = {}) {
    super();
    this.activeModel = DUPLEX_MODEL;
    this.loadSdk = loadSdk;
    this.now = now;
    this.ai = null;
    this.interactionId = '';
    this.sessionSeq = 0;
    this.reconnects = 0;
    this.reconnectRequested = false;
    this.keepAliveTimer = null;
    this.lastAudioAt = 0;
    this.reader = null;
    this.assembler = null;
    this.appraiseNext = true;
    this.lastUsage = null;
    // Luồng màn hình (Task 4).
    this.screenTimer = null;
    this.screenBusy = false;
    this.captureFrame = null;
  }

  configureCallbacks(cbs = {}) {
    super.configureCallbacks(cbs);
    if (typeof cbs.captureFrame === 'function') this.captureFrame = cbs.captureFrame;
  }

  _shouldAppraise() {
    return this.appraiseNext;
  }

  // Prompt và lịch sử của phiên. Tách riêng để test không đọc data/.
  _buildSessionContext(cfg) {
    const memory = memoryStore.loadMemory();
    const mood = moodService.getMood(memory.characterId, cfg.personality);
    const tools = duplexSettings(cfg).tools ? liveToolSchemas(cfg) : [];
    const reflection = require('./reflectionService.cjs');
    const systemInstruction = buildLiveSystemInstruction({
      cfg,
      memory,
      moodBlock: moodService.formatMoodPromptBlock(mood),
      toolsHint: tools.length ? buildLiveToolsHint(tools, cfg) : '',
      selfMemory: memoryStore.loadSelfMemoryForPrompt(memory.characterId, ''),
      reflections: reflection.approvedForPrompt(reflection.defaultStore().read(memory.characterId)),
      mood,
      // Luật Duplex nằm trong buildDuplexCreateParams.
      modeRules: ''
    });
    return {
      systemInstruction,
      history: memory.recentMessages || [],
      tools,
      charId: memory.characterId,
      convId: memory.conversationId
    };
  }

  async connect(cfg = {}) {
    const apiKey = resolveLiveApiKey(cfg);
    if (!apiKey) {
      return { ok: false, error: 'Chưa có Gemini API Key cho Live Duplex. Anh nhập Live API Key trong Cài đặt nhé.' };
    }
    await this.disconnect({ silent: true });
    this.manualDisconnect = false;
    this.activeCfg = { ...cfg };
    this.activeModel = DUPLEX_MODEL;
    this.reconnects = 0;
    this.reconnectRequested = false;
    this.currentInputTranscript = '';
    this.currentOutputTranscript = '';
    this.reader = createEventReader();
    this.assembler = createTurnAssembler({ now: this.now });
    this.userSegWords = new Map();

    let ctx;
    let speakerName = null;
    try {
      speakerName = this.callbacks.speakerName?.() || null;
    } catch {
      speakerName = null;
    }
    try {
      ctx = this._buildSessionContext(cfg);
    } catch (err) {
      return { ok: false, error: `Không dựng được lời dặn cho Duplex: ${err?.message || err}` };
    }
    this.activeCharId = ctx.charId;
    this.activeConvId = ctx.convId;
    const params = buildDuplexCreateParams({
      cfg,
      systemInstruction: ctx.systemInstruction,
      history: ctx.history,
      speakerName,
      tools: ctx.tools || []
    });

    this._setStatus('connecting');
    const seq = ++this.sessionSeq;
    try {
      const { GoogleGenAI } = await this.loadSdk();
      this.ai = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
      const interaction = await this.ai.interactions.create(params, { api_version: 'v1beta' });
      if (seq !== this.sessionSeq || this.manualDisconnect) return { ok: false, error: 'Đã huỷ.' };
      this.interactionId = String(interaction?.id || '');
      if (!this.interactionId) throw new Error('Google không trả id phiên');
      await this._attach();
      telemetry.recordEvent('live', `Duplex connected (${DUPLEX_MODEL}, giọng ${duplexSettings(cfg).voice})`, 'info');
      return { ok: true, model: DUPLEX_MODEL };
    } catch (err) {
      const error = friendlyDuplexError(err);
      telemetry.recordError({ module: 'live', message: `Duplex: ${String(err?.message || err).slice(0, 300)}` });
      this._stopTimers();
      this.session = null;
      this._setStatus('error', { error });
      return { ok: false, error };
    }
  }

  async _attach() {
    const seq = ++this.sessionSeq;
    const session = await this.ai.interactions.connect(this.interactionId, { transport: 'websocket', api_version: 'v1beta' });
    if (seq !== this.sessionSeq || this.manualDisconnect) {
      try {
        session.detach();
      } catch {
        // ignore
      }
      return;
    }
    this.session = session;
    this.reconnectRequested = false;
    this._setStatus('connected');
    this._startKeepAlive();
    this._receiveLoop(session, seq);
  }

  async _receiveLoop(session, seq) {
    try {
      for await (const evt of session.receive()) {
        if (seq !== this.sessionSeq) return;
        this._handleDuplexEvent(evt);
      }
    } catch (err) {
      if (seq === this.sessionSeq && !this.manualDisconnect) this._fail(err);
      return;
    }
    if (seq !== this.sessionSeq || this.manualDisconnect) return;
    this.session = null;
    this._stopKeepAlive();
    if (this.reconnectRequested && this.reconnects < MAX_RECONNECTS) {
      this.reconnects += 1;
      this._setStatus('reconnecting');
      try {
        await this._attach();
        if (this.screenWanted) this.setScreenStreaming(true);
      } catch (err) {
        this._fail(err);
      }
      return;
    }
    this._persistTurns(this.assembler?.flush() || []);
    this._stopTimers();
    this._setStatus('disconnected', { reason: 'Phiên Duplex đã đóng' });
  }

  _handleDuplexEvent(raw) {
    for (const e of this.reader.read(raw)) {
      switch (e.type) {
        case 'audio':
          this._liveTracer().onOutput('audio');
          this._emit({ type: 'audio', base64: e.base64, mimeType: e.mimeType });
          break;
        case 'transcript': {
          this.assembler.onTranscript(e);
          if (!e.final) break;
          if (e.source !== 'model') {
            // Giao diện bỏ hàng chờ tiếng khi anh chen thật (từ 3 từ lúc Lym đang phát).
            const seg = `${this.userSegWords.get(e.id) || ''} ${e.text}`.trim();
            this.userSegWords.set(e.id, seg);
            this._emit({ type: 'duplex_user_words', id: e.id, words: seg.split(/\s+/).filter(Boolean).length });
          }
          const cur = this.assembler.current();
          if (e.source === 'model') {
            this._liveTracer().onOutput('text');
            this._emit({ type: 'output_transcript', text: cur.modelText });
          } else if (cur.userText) {
            this._liveTracer().onInput(cur.userText.length);
            this._emit({ type: 'input_transcript', text: cur.userText });
          }
          break;
        }
        case 'transcript_end':
          this.userSegWords.delete(e.id);
          this._persistTurns(this.assembler.onTranscriptEnd(e));
          break;
        case 'speaking':
          this._persistTurns(this.assembler.onSpeaking(e.on));
          break;
        case 'usage':
          this.lastUsage = e.usage;
          break;
        case 'reconnect':
          this.reconnectRequested = true;
          break;
        case 'tool_call':
          this._runTool(e);
          break;
        case 'error':
          this._fail(e);
          break;
        default:
          break;
      }
    }
  }

  _persistTurns(turns = []) {
    for (const t of turns) {
      this.currentInputTranscript = t.userText || '';
      this.currentOutputTranscript = t.modelText || '';
      this.appraiseNext = Boolean(t.appraise);
      try {
        this._persistTurnTranscripts({ interactionStatus: 'IDLE' });
      } catch (err) {
        telemetry.recordError({ module: 'live', message: `Duplex lưu lượt: ${err?.message || err}` });
      }
    }
  }

  async _runTool(e) {
    if (!duplexSettings(this.activeCfg).tools) {
      this._sendToolResult(e.callId, e.name, { ok: false, error: 'Chế độ Duplex chưa làm được việc này. Anh bấm LIVE để em làm nhé.' });
      return;
    }
    await this._executeToolCallsAsync([{ id: e.callId, name: e.name, args: e.args }]);
  }

  _sendToolResult(callId, name, responseObj) {
    if (!this.session) return;
    this.session
      .send({ event_type: 'function_result', call_id: callId, name, is_error: responseObj?.ok === false, result: responseObj })
      .catch(() => {});
  }

  _fail(errLike) {
    const error = friendlyDuplexError(errLike);
    telemetry.recordError({ module: 'live', message: `Duplex: ${String(errLike?.message || errLike).slice(0, 300)}` });
    const s = this.session;
    this.session = null;
    this.sessionSeq += 1;
    this._stopTimers();
    this._persistTurns(this.assembler?.flush() || []);
    try {
      s?.detach();
    } catch {
      // ignore
    }
    this._setStatus('error', { error });
  }

  _send(obj) {
    if (!this.session || this.status !== 'connected') return false;
    try {
      const p = this.session.send(obj);
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  _startKeepAlive() {
    this._stopKeepAlive();
    this.lastAudioAt = this.now();
    this.keepAliveTimer = setInterval(() => {
      if (this.now() - this.lastAudioAt >= KEEPALIVE_AFTER_MS) {
        this._send({ event_type: 'input.audio.append', data: SILENCE_B64 });
      }
    }, KEEPALIVE_TICK_MS);
  }

  _stopKeepAlive() {
    clearInterval(this.keepAliveTimer);
    this.keepAliveTimer = null;
  }

  _stopTimers() {
    this._stopKeepAlive();
    clearInterval(this.screenTimer);
    this.screenTimer = null;
  }

  sendAudio(base64Pcm16k) {
    if (!base64Pcm16k) return false;
    const ok = this._send({ event_type: 'input.audio.append', data: String(base64Pcm16k) });
    if (ok) this.lastAudioAt = this.now();
    return ok;
  }

  // Mic tắt hay im: KHÔNG gửi input.audio.stop (model sẽ đứng); đồng hồ tự gửi câm.
  sendAudioStreamEnd() {
    return true;
  }

  sendText() {
    return { ok: false, error: TEXT_BLOCKED };
  }

  sendVideoFrame(base64Jpeg = '') {
    const clean = String(base64Jpeg || '').replace(/^data:image\/\w+;base64,/, '').trim();
    if (!clean) return false;
    return this._send({ event_type: 'input.video.append', mime_type: 'image/jpeg', data: clean });
  }

  // Luồng màn hình (Task 4): con mắt bật thì gửi theo nhịp liveDuplexFrameMs.
  setScreenStreaming(on) {
    this.screenWanted = Boolean(on);
    clearInterval(this.screenTimer);
    this.screenTimer = null;
    if (!on || !this.captureFrame) return false;
    const every = duplexSettings(this.activeCfg).frameMs;
    this.screenTimer = setInterval(async () => {
      if (this.screenBusy || !this.session || this.status !== 'connected') return;
      this.screenBusy = true;
      try {
        const b64 = await this.captureFrame();
        if (this.screenWanted && b64) this.sendVideoFrame(b64);
      } catch {
        // một khung lỗi thì bỏ nhịp đó
      } finally {
        this.screenBusy = false;
      }
    }, every);
    return true;
  }

  async disconnect({ silent = false } = {}) {
    this.manualDisconnect = true;
    this.sessionSeq += 1;
    this.screenWanted = false;
    this._stopTimers();
    if (this.assembler) this._persistTurns(this.assembler.flush());
    const s = this.session;
    this.session = null;
    this.interactionId = '';
    if (s) {
      try {
        await Promise.race([s.complete(), new Promise((r) => setTimeout(r, 1500))]);
      } catch {
        // ignore
      }
      try {
        s.detach();
      } catch {
        // ignore
      }
    }
    if (!silent) this._setStatus('disconnected');
    else this.status = 'disconnected';
    return { ok: true };
  }

  getStatus() {
    return { ...super.getStatus(), mode: 'duplex' };
  }
}

const duplexSession = new DuplexSessionManager();

module.exports = {
  DuplexSessionManager,
  duplexSession,
  friendlyDuplexError,
  TEXT_BLOCKED,
  configureCallbacks: (cbs) => duplexSession.configureCallbacks(cbs),
  connect: (cfg) => duplexSession.connect(cfg),
  disconnect: (opts) => duplexSession.disconnect(opts),
  sendAudio: (b64) => duplexSession.sendAudio(b64),
  sendAudioStreamEnd: () => duplexSession.sendAudioStreamEnd(),
  sendText: (t) => duplexSession.sendText(t),
  sendVideoFrame: (b64) => duplexSession.sendVideoFrame(b64),
  setScreenStreaming: (on) => duplexSession.setScreenStreaming(on),
  getStatus: () => duplexSession.getStatus()
};
