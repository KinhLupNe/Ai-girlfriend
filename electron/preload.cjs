const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, handler) {
  const listener = (_event, data) => handler(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('lymAPI', {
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
  openSettings: () => ipcRenderer.invoke('settings:open'),

  // File & model operations
  pickVrmFile: () => ipcRenderer.invoke('file:pick-vrm'),
  pickVrmaFile: () => ipcRenderer.invoke('file:pick-vrma'),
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
  deleteMemoryFact: (index) => ipcRenderer.invoke('memory:delete-fact', index),

  // AI Streaming, Abort, Models & Test
  chat: (payload) => ipcRenderer.invoke('ai:chat', payload),
  chatStream: (payload) => ipcRenderer.invoke('ai:chat-stream', payload),
  abortTurn: (turnId) => ipcRenderer.invoke('ai:abort-turn', turnId),
  fetchLlmModels: (payload) => ipcRenderer.invoke('ai:fetch-models', payload),
  testLlmConnection: (cfgOverride) => ipcRenderer.invoke('ai:test-connection', cfgOverride),

  // STT
  transcribeAudio: (payload) => ipcRenderer.invoke('stt:transcribe', payload),
  testSttConnection: (cfgOverride) => ipcRenderer.invoke('stt:test-connection', cfgOverride),

  // TTS
  synthesizeSpeech: (payload) => ipcRenderer.invoke('tts:synthesize', payload),
  testTts: (cfgOverride) => ipcRenderer.invoke('tts:test', cfgOverride),
  previewMinimaxVoice: (payload) => ipcRenderer.invoke('tts:preview-voice', payload),
  saveVoiceAlias: (payload) => ipcRenderer.invoke('tts:save-voice-alias', payload),
  fetchMinimaxVoices: (payload) => ipcRenderer.invoke('tts:fetch-minimax-voices', payload),

  // Smart Screen Watch
  listScreenSources: () => ipcRenderer.invoke('screen:list-sources'),
  captureScreenOnce: (sourceId) => ipcRenderer.invoke('screen:capture-once', sourceId),
  evaluateScreenWatch: (payload) => ipcRenderer.invoke('screen:evaluate-watch', payload),

  // Telemetry
  getTelemetry: () => ipcRenderer.invoke('telemetry:get'),
  clearTelemetry: () => ipcRenderer.invoke('telemetry:clear'),
  recordLatency: (entry) => ipcRenderer.send('telemetry:record-latency', entry),
  recordError: (entry) => ipcRenderer.send('telemetry:record-error', entry),

  // Events
  onLlmChunk: (handler) => subscribe('ai:stream-chunk', handler),
  onConfigUpdated: (handler) => subscribe('config:updated', handler),
  onMemoryUpdated: (handler) => subscribe('memory:updated', handler),

  // Floating Chat Window
  toggleChatWindow: () => ipcRenderer.invoke('chat:toggle'),
  closeChatWindow: () => ipcRenderer.invoke('chat:close'),
  setChatWindowPin: (flag) => ipcRenderer.invoke('chat:set-pin', Boolean(flag)),
  sendFromChatWindow: (payload) => ipcRenderer.send('chat:send-from-window', payload),
  interruptFromChatWindow: () => ipcRenderer.send('chat:interrupt-from-window'),
  pushChatLive: (payload) => ipcRenderer.send('chat:push-live', payload),
  onChatWindowState: (handler) => subscribe('chat:window-state', handler),
  onChatExternalSend: (handler) => subscribe('chat:external-send', handler),
  onChatExternalInterrupt: (handler) => subscribe('chat:external-interrupt', handler),
  onChatLiveEvent: (handler) => subscribe('chat:live-event', handler),

  // Bottom-center HUD
  pushHudEvent: (payload) => ipcRenderer.send('hud:push', payload),
  onHudEvent: (handler) => subscribe('hud:event', handler),

  // Cursor Tracking
  onCursorPosition: (handler) => subscribe('cursor:position', handler)
});
