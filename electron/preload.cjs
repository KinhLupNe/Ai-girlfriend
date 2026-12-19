const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, handler) {
  const listener = (_event, data) => handler(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('yuiismAPI', {
  // Window controls
  setIgnoreMouseEvents: (ignore) => ipcRenderer.send('window:set-ignore-mouse', Boolean(ignore)),
  startDrag: () => ipcRenderer.send('window:drag-start'),
  stepDrag: () => ipcRenderer.send('window:drag-step'),
  endDrag: () => ipcRenderer.send('window:drag-end'),
  startResize: (corner) => ipcRenderer.send('window:resize-start', corner),
  stepResize: () => ipcRenderer.send('window:resize-step'),
  endResize: () => ipcRenderer.invoke('window:resize-end'),
  setWindowSize: (size) => ipcRenderer.invoke('window:set-size', size),
  getWindowBounds: () => ipcRenderer.invoke('window:get-bounds'),
  snapCorner: (side) => ipcRenderer.invoke('window:snap-corner', side),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('window:set-always-on-top', Boolean(flag)),
  closeApp: () => ipcRenderer.send('window:close'),
  openSettings: (options) => ipcRenderer.invoke('settings:open', options),
  onSettingsNavigate: (handler) => subscribe('settings:navigate', handler),

  // File & model operations
  pickVrmFile: (options) => ipcRenderer.invoke('file:pick-vrm', options),
  pickAvatarFile: () => ipcRenderer.invoke('file:pick-avatar'),
  pickVrmaFile: (opts) => ipcRenderer.invoke('file:pick-vrma', opts),
  readBinaryFile: (filePath) => ipcRenderer.invoke('file:read-binary', filePath),

  // Config & 2-layer memory
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (cfg) => ipcRenderer.invoke('config:save', cfg),
  exportConfig: () => ipcRenderer.invoke('config:export'),
  importConfig: () => ipcRenderer.invoke('config:import'),
  getMemory: () => ipcRenderer.invoke('memory:get'),
  clearHistory: () => ipcRenderer.invoke('memory:clear-history'),
  addMemoryFact: (text) => ipcRenderer.invoke('memory:add-fact', text),
  updateMemoryFact: (payload) => ipcRenderer.invoke('memory:update-fact', payload),
  deleteMemoryFact: (id) => ipcRenderer.invoke('memory:delete-fact', id),
  togglePinMemoryFact: (id) => ipcRenderer.invoke('memory:toggle-pin-fact', id),
  setFactAudience: (payload) => ipcRenderer.invoke('memory:set-fact-audience', payload),
  extractMemoryNow: () => ipcRenderer.invoke('memory:extract-now'),
  addSelfMemory: (payload) => ipcRenderer.invoke('memory:self-add', payload),
  updateSelfMemory: (payload) => ipcRenderer.invoke('memory:self-update', payload),
  deleteSelfMemory: (id) => ipcRenderer.invoke('memory:self-delete', id),
  insightAction: (payload) => ipcRenderer.invoke('memory:insight', payload),
  setCurrentSelf: (text) => ipcRenderer.invoke('memory:set-current-self', text),
  deleteMemoryEpisode: (episodeId) => ipcRenderer.invoke('memory:delete-episode', episodeId),
  clearMemoryEpisodes: () => ipcRenderer.invoke('memory:clear-episodes'),
  consolidateMemory: (payload) => ipcRenderer.invoke('memory:consolidate', payload),

  // Mood & Relationship State
  getMood: (charId) => ipcRenderer.invoke('mood:get', charId),
  setMood: (payload) => ipcRenderer.invoke('mood:set', payload),
  resetMood: (charId) => ipcRenderer.invoke('mood:reset', charId),
  onMoodUpdated: (handler) => subscribe('mood:updated', handler),

  // AI Streaming, Abort, Models & Test
  chat: (payload) => ipcRenderer.invoke('ai:chat', payload),
  chatStream: (payload) => ipcRenderer.invoke('ai:chat-stream', payload),
  abortTurn: (turnId) => ipcRenderer.invoke('ai:abort-turn', turnId),
  // 2.3f: he spoke over her; keep only the first keepTins messages of that reply.
  cutReply: (payload) => ipcRenderer.send('chat:cut-reply', payload),
  fetchLlmModels: (payload) => ipcRenderer.invoke('ai:fetch-models', payload),
  testLlmConnection: (cfgOverride) => ipcRenderer.invoke('ai:test-connection', cfgOverride),
  testLlmFallback: (cfgOverride) => ipcRenderer.invoke('ai:test-fallback', cfgOverride),

  // STT
  transcribeAudio: (payload) => ipcRenderer.invoke('stt:transcribe', payload),
  testSttConnection: (cfgOverride) => ipcRenderer.invoke('stt:test-connection', cfgOverride),
  testSttFallback: (cfgOverride) => ipcRenderer.invoke('stt:test-fallback', cfgOverride),
  readVadAsset: (filename) => ipcRenderer.invoke('vad:read-asset', filename),
  readAnimAsset: (filename) => ipcRenderer.invoke('anim:read-asset', filename),
  readMotion: (payload) => ipcRenderer.invoke('motion:read', payload),
  previewMotion: (payload) => ipcRenderer.invoke('motion:preview', payload),
  listLocalMotions: () => ipcRenderer.invoke('motion:list-local'),
  resetModelTransform: () => ipcRenderer.invoke('model:reset-transform'),
  onModelResetTransform: (handler) => subscribe('model:reset-transform', handler),
  onMotionPlay: (handler) => subscribe('motion:play', handler),
  onGlobalMicHotkey: (handler) => subscribe('mic:global-hotkey', handler),

  // TTS
  synthesizeSpeech: (payload) => ipcRenderer.invoke('tts:synthesize', payload),
  testTts: (cfgOverride) => ipcRenderer.invoke('tts:test', cfgOverride),
  previewMinimaxVoice: (payload) => ipcRenderer.invoke('tts:preview-voice', payload),
  saveVoiceAlias: (payload) => ipcRenderer.invoke('tts:save-voice-alias', payload),
  fetchMinimaxVoices: (payload) => ipcRenderer.invoke('tts:fetch-minimax-voices', payload),
  fetchFishVoices: (payload) => ipcRenderer.invoke('tts:fetch-fish-voices', payload),

  // Smart Screen Watch
  listScreenSources: () => ipcRenderer.invoke('screen:list-sources'),
  captureScreenOnce: (sourceId) => ipcRenderer.invoke('screen:capture-once', sourceId),
  // 2.3g: Live, mắt bật: Decision 1 đoán câu này có nói về màn hình không → { look, p } hoặc null.
  decideScreen: (text) => ipcRenderer.invoke('vision:decide-screen', { text }),
  evaluateScreenWatch: (payload) => ipcRenderer.invoke('screen:evaluate-watch', payload),

  // Telemetry & Usage
  getTelemetry: () => ipcRenderer.invoke('telemetry:get'),
  getModelStatus: () => ipcRenderer.invoke('llm:model-status'),
  clearTelemetry: () => ipcRenderer.invoke('telemetry:clear'),
  recordLatency: (entry) => ipcRenderer.send('telemetry:record-latency', entry),
  recordError: (entry) => ipcRenderer.send('telemetry:record-error', entry),
  openLogDir: () => ipcRenderer.invoke('telemetry:open-log-dir'),
  exportDiagnostics: () => ipcRenderer.invoke('telemetry:export-diagnostics'),
  getUsageSummary: () => ipcRenderer.invoke('usage:get'),
  getWellbeing: () => ipcRenderer.invoke('wellbeing:get'),
  tryProactive: (info) => ipcRenderer.invoke('proactive:try', info),
  onProactiveReschedule: (cb) => {
    const h = (_e, data) => cb(data);
    ipcRenderer.on('proactive:reschedule', h);
    return () => ipcRenderer.removeListener('proactive:reschedule', h);
  },
  notifyTyping: () => ipcRenderer.send('chat:typing'),
  resetUsage: () => ipcRenderer.invoke('usage:reset'),
  onOpsNotice: (handler) => subscribe('ops:notice', handler),

  // Characters & Multi-Conversations
  listCharacters: () => ipcRenderer.invoke('characters:list'),
  createCharacter: (payload) => ipcRenderer.invoke('characters:create', payload),
  updateCharacter: (payload) => ipcRenderer.invoke('characters:update', payload),
  duplicateCharacter: (id) => ipcRenderer.invoke('characters:duplicate', id),
  deleteCharacter: (id) => ipcRenderer.invoke('characters:delete', id),
  switchCharacter: (id) => ipcRenderer.invoke('characters:switch', id),
  restorePersona: (payload) => ipcRenderer.invoke('characters:restore-persona', payload),
  previewPersona: (payload) => ipcRenderer.invoke('persona:preview', payload),
  onCharactersUpdated: (handler) => subscribe('characters:updated', handler),

  listConversations: (charId) => ipcRenderer.invoke('conversations:list', charId),
  createConversation: (payload) => ipcRenderer.invoke('conversations:create', payload),
  selectConversation: (payload) => ipcRenderer.invoke('conversations:select', payload),
  renameConversation: (payload) => ipcRenderer.invoke('conversations:rename', payload),
  updateConversationMeta: (payload) => ipcRenderer.invoke('conversations:update-meta', payload),
  deleteConversation: (payload) => ipcRenderer.invoke('conversations:delete', payload),
  onConversationsUpdated: (handler) => subscribe('conversations:updated', handler),

  // Events
  onLlmChunk: (handler) => subscribe('ai:stream-chunk', handler),
  onToolEvent: (handler) => subscribe('ai:tool-event', handler),
  // 2.3g: mắt bật mà main quyết xem màn hình cho lượt này.
  onScreenAttached: (handler) => subscribe('ai:screen-attached', handler),
  onVrmToolAction: (handler) => subscribe('vrm:tool-action', handler),
  onConfigUpdated: (handler) => subscribe('config:updated', handler),
  onMemoryUpdated: (handler) => subscribe('memory:updated', handler),

  // Tools & Opera Extension Bridge
  getOperaBridgeStatus: () => ipcRenderer.invoke('tools:opera-bridge-status'),
  regenOperaBridgeToken: () => ipcRenderer.invoke('tools:opera-bridge-regen-token'),
  openOperaExtensionDir: () => ipcRenderer.invoke('tools:open-extension-dir'),
  onOperaBridgeStatus: (handler) => subscribe('opera-bridge:status', handler),

  // Floating Chat Window
  toggleChatWindow: () => ipcRenderer.invoke('chat:toggle'),
  closeChatWindow: () => ipcRenderer.invoke('chat:close'),
  setChatWindowPin: (flag) => ipcRenderer.invoke('chat:set-pin', Boolean(flag)),
  sendFromChatWindow: (payload) => ipcRenderer.send('chat:send-from-window', payload),
  interruptFromChatWindow: () => ipcRenderer.send('chat:interrupt-from-window'),
  toggleMicFromChatWindow: () => ipcRenderer.send('chat:toggle-mic-from-window'),
  pushChatLive: (payload) => ipcRenderer.send('chat:push-live', payload),
  onChatWindowState: (handler) => subscribe('chat:window-state', handler),
  onChatExternalSend: (handler) => subscribe('chat:external-send', handler),
  onChatExternalInterrupt: (handler) => subscribe('chat:external-interrupt', handler),
  onChatExternalToggleMic: (handler) => subscribe('chat:external-toggle-mic', handler),
  onChatLiveEvent: (handler) => subscribe('chat:live-event', handler),

  // Bottom-center HUD
  pushHudEvent: (payload) => ipcRenderer.send('hud:push', payload),
  onHudEvent: (handler) => subscribe('hud:event', handler),

  // Live Mode (Gemini 3.8 Live)
  liveConnect: () => ipcRenderer.invoke('live:connect'),
  liveDisconnect: () => ipcRenderer.invoke('live:disconnect'),
  liveGetStatus: () => ipcRenderer.invoke('live:status'),
  liveTest: (cfgOverride) => ipcRenderer.invoke('live:test', cfgOverride),
  liveSendText: (text) => ipcRenderer.invoke('live:send-text', text),
  liveSendVideo: (base64Jpeg) => ipcRenderer.invoke('live:send-video', base64Jpeg),
  liveSendAudio: (base64Pcm16k) => ipcRenderer.send('live:send-audio', base64Pcm16k),
  liveSendAudioStreamEnd: () => ipcRenderer.send('live:audio-stream-end'),
  onLiveEvent: (handler) => subscribe('live:event', handler),
  // 2.3h Live Duplex (nút DUPLEX riêng).
  duplexConnect: () => ipcRenderer.invoke('duplex:connect'),
  duplexDisconnect: () => ipcRenderer.invoke('duplex:disconnect'),
  duplexStatus: () => ipcRenderer.invoke('duplex:status'),
  duplexSendAudio: (base64Pcm16k) => ipcRenderer.send('duplex:send-audio', base64Pcm16k),
  duplexScreen: (on) => ipcRenderer.invoke('duplex:screen', Boolean(on)),
  duplexMic: (on) => ipcRenderer.send('duplex:mic', Boolean(on)),
  duplexFrame: (base64Jpeg) => ipcRenderer.send('duplex:frame', base64Jpeg),
  duplexVoices: () => ipcRenderer.invoke('duplex:voices'),
  onDuplexEvent: (handler) => subscribe('duplex:event', handler),

  // Who is listening and "Người thân" (2.2L)
  audienceGet: () => ipcRenderer.invoke('audience:get'),
  audienceSet: (payload) => ipcRenderer.invoke('audience:set', payload),
  onAudienceChanged: (handler) => subscribe('audience:changed', handler),
  listPeople: () => ipcRenderer.invoke('people:list'),
  savePerson: (partial) => ipcRenderer.invoke('people:save-person', partial),
  deletePerson: (id) => ipcRenderer.invoke('people:delete-person', id),
  setPeopleOwner: (patch) => ipcRenderer.invoke('people:set-owner', patch),
  addPeopleRelation: (input) => ipcRenderer.invoke('people:add-relation', input),
  addPeopleRelative: (input) => ipcRenderer.invoke('people:add-relative', input),
  previewPeopleRelative: (input) => ipcRenderer.invoke('people:preview-relative', input),
  removePeopleRelation: (id) => ipcRenderer.invoke('people:remove-relation', id),
  confirmPeopleRelation: (id) => ipcRenderer.invoke('people:confirm-relation', id),
  onPeopleUpdated: (handler) => subscribe('people:updated', handler),

  // "Luồng xử lý" window (2.3c)
  getTraces: () => ipcRenderer.invoke('trace:list'),
  getTrace: (id, opts) => ipcRenderer.invoke('trace:get', id, opts),
  getProactiveStatus: () => ipcRenderer.invoke('trace:proactive-status'),
  onTraceUpdated: (handler) => subscribe('trace:updated', handler),
  openTraceWindow: () => ipcRenderer.invoke('trace:open-window'),

  // Cursor Tracking
  onCursorPosition: (handler) => subscribe('cursor:position', handler)
});
