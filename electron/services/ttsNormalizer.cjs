const CASE_SENSITIVE_TECH_DICT = {
  AI: 'ây ai',
  UI: 'iu ai',
  UX: 'iu ích',
  OS: 'ô ét'
};

const DEFAULT_TECH_DICT = {
  'Node.js': 'nốt gi ét',
  'VS Code': 'vi ét cốt',
  'C#': 'xi thăng',
  'C++': 'xi cộng cộng',
  API: 'ây pi ai',
  LLM: 'eo eo em',
  TTS: 'ti ti ét',
  STT: 'ét ti ti',
  VAD: 'vi ây đi',
  CPU: 'xi pi iu',
  GPU: 'gi pi iu',
  RAM: 'ram',
  FPS: 'ép pi ét',
  URL: 'iu a eo',
  JSON: 'giây xơn',
  HTTP: 'hát ti ti pi',
  HTTPS: 'hát ti ti pi ét',
  SQL: 'ét qui eo',
  HTML: 'hát ti em eo',
  CSS: 'xi ét ét',
  GitHub: 'gít hắp',
  Git: 'gít',
  Electron: 'i lếch tron',
  Python: 'pai thần',
  JavaScript: 'gia va xờ cờ ríp',
  TypeScript: 'tai xờ cờ ríp',
  React: 'ri ắc',
  localhost: 'lô cồ hốt',
  deploy: 'đi pờ loi',
  debug: 'đì bắc',
  bug: 'bắc',
  commit: 'cơm mít',
  push: 'pút',
  pull: 'pun',
  merge: 'mớt',
  MiniMax: 'mi ni mắc',
  Gemini: 'gie mi nai',
  OpenAI: 'âu pần ây ai',
  OpenRouter: 'âu pần rao tơ',
  Groq: 'gờ róc',
  Whisper: 'guýt xờ pơ',
  VRM: 'vi a em',
  VRMA: 'vi a em ây',
  Minecraft: 'mai cờ ráp',
  Discord: 'đít cót',
  Facebook: 'phây búc',
  YouTube: 'diu túp'
};

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceWithUnicodeBounds(text, term, replacement, caseSensitive = false) {
  const escaped = escapeRegExp(term);
  const flags = caseSensitive ? 'gu' : 'giu';
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, flags);
  return text.replace(re, replacement);
}

function normalizeForTts(text, cfg = {}) {
  let out = String(text || '').trim();
  if (!out) return '';
  if (cfg.ttsNormalizeEnabled === false) {
    return out;
  }

  // Strip stray markdown & replace raw URLs
  out = out
    .replace(/https?:\/\/\S+/gi, 'đường dẫn')
    .replace(/[`*_#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Common units
  out = out
    .replace(/(\d+(?:[.,]\d+)?)\s*ms(?![\p{L}\p{N}])/giu, '$1 mili giây')
    .replace(/(\d+(?:[.,]\d+)?)\s*fps(?![\p{L}\p{N}])/giu, '$1 khung hình mỗi giây')
    .replace(/(\d+(?:[.,]\d+)?)\s*%/g, '$1 phần trăm')
    .replace(/(\d+(?:[.,]\d+)?)\s*°C/gi, '$1 độ C');

  // Apply user custom pronunciation dictionary first (longest keys first)
  const customDict =
    cfg.ttsPronunciationDict && typeof cfg.ttsPronunciationDict === 'object'
      ? cfg.ttsPronunciationDict
      : {};
  const customEntries = Object.entries(customDict)
    .filter(([k, v]) => String(k).trim() && String(v).trim())
    .sort((a, b) => b[0].length - a[0].length);

  for (const [term, spoken] of customEntries) {
    out = replaceWithUnicodeBounds(out, term.trim(), String(spoken).trim(), false);
  }

  // Apply built-in case-sensitive tech acronyms (avoid matching Vietnamese words like "ai")
  for (const [term, spoken] of Object.entries(CASE_SENSITIVE_TECH_DICT)) {
    out = replaceWithUnicodeBounds(out, term, spoken, true);
  }

  // Apply built-in tech dictionary (longest keys first)
  const builtInEntries = Object.entries(DEFAULT_TECH_DICT).sort(
    (a, b) => b[0].length - a[0].length
  );
  for (const [term, spoken] of builtInEntries) {
    out = replaceWithUnicodeBounds(out, term, spoken, false);
  }

  return out.replace(/\s+/g, ' ').trim();
}

module.exports = {
  CASE_SENSITIVE_TECH_DICT,
  DEFAULT_TECH_DICT,
  normalizeForTts
};
