const characterStore = require('./characterStore.cjs');
const { isOwnerOnlyRow } = characterStore;
const { callMemoryLlm } = require('./memoryLlm.cjs');
const telemetry = require('./telemetry.cjs');
const selfMemoryStore = require('./selfMemoryStore.cjs');

const activeConsolidations = new Set();

function shouldAutoConsolidate(memoryView, cfg = {}) {
  if (cfg.memoryAutoCompress === false || !memoryView) return false;
  const threshold = Math.max(8, Number(cfg.memoryCompressThreshold) || 16);
  return Number(memoryView.unsummarizedCount || 0) >= threshold;
}

function parseConsolidationJson(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  if (!cleaned) return null;

  const normalizeObj = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    const rollingSummary =
      typeof obj.rolling_summary === 'string'
        ? obj.rolling_summary.trim()
        : typeof obj.rollingSummary === 'string'
          ? obj.rollingSummary.trim()
          : '';
    const episode =
      obj.episode && typeof obj.episode === 'object' && String(obj.episode.summary || '').trim()
        ? obj.episode
        : null;
    const currentSelf =
      typeof obj.current_self === 'string'
        ? obj.current_self.trim()
        : typeof obj.currentSelf === 'string'
          ? obj.currentSelf.trim()
          : '';
    return {
      rolling_summary: rollingSummary,
      episode,
      current_self: currentSelf
    };
  };

  try {
    const parsed = normalizeObj(JSON.parse(cleaned));
    if (parsed) return parsed;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        const parsed = normalizeObj(JSON.parse(cleaned.slice(start, end + 1)));
        if (parsed) return parsed;
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildConsolidationMessages({ memoryView, sliceToCompress, charName, currentSelf = '' }) {
  const transcript = sliceToCompress
    // Only his own lines (2.2L): a guest's words must not shape his summary,
    // episodes or her "em hiện tại".
    .filter(isOwnerOnlyRow)
    .map((m) => {
      const who = m.role === 'assistant' ? charName || 'AI' : 'Anh';
      const timeTag = m.time ? `[${m.time}] ` : '';
      return `${timeTag}${who}: ${m.content}`;
    })
    .join('\n');

  const systemPrompt = [
    `Bạn là module tổng hợp trí nhớ chạy nền cho bạn gái ảo tên ${charName || 'Lym'}.`,
    'Nhiệm vụ: từ đoạn hội thoại vừa diễn ra, hãy:',
    '1. Gộp Tóm tắt trước đó (nếu có) + đoạn chat mới thành "rolling_summary" ngắn gọn (3-5 câu tiếng Việt tự nhiên) để giữ mạch truyện trong đoạn chat này.',
    '2. Tạo "episode" (1-2 câu nhật ký sự kiện đáng nhớ + keywords + moodTag + importance 1..5). Nếu đoạn chat chỉ là chào hỏi xã giao không có sự kiện gì thì để "episode": null.',
    `3. Viết lại "current_self": tối đa 600 ký tự, ngôi thứ nhất của ${charName || 'Lym'} ("Em..."), mô tả tâm trạng, dự định và cảm nhận hiện tại của em về anh và mối quan hệ, dựa trên [EM HIỆN TẠI] cũ + đoạn chat mới. Giữ những ý cũ còn đúng, bỏ ý đã lỗi thời.`,
    'Không tự ghi hồ sơ về anh (đã có module khác lo).',
    '',
    'Chỉ trả về ĐÚNG 1 JSON object hợp lệ (không bọc ```json) theo mẫu:',
    '{"rolling_summary":"...","episode":{"summary":"...","keywords":["..."],"moodTag":"happy|teasing|caring|tired|sad|neutral","importance":3},"current_self":"Em ..."}'
  ].join('\n');

  const userPrompt = [
    memoryView.localSummary
      ? `[TÓM TẮT PHẦN TRƯỚC]:\n${memoryView.localSummary}`
      : '[TÓM TẮT PHẦN TRƯỚC]: (Chưa có)',
    '',
    memoryView.shareLongTermMemory === false
      ? '[LƯU Ý]: Đoạn chat này đang tắt chia sẻ trí nhớ dài hạn, hãy để episode=null và current_self="".'
      : `[EM HIỆN TẠI]:\n${currentSelf || '(Chưa có)'}`,
    '',
    '[ĐOẠN HỘI THOẠI CẦN NÉN]:',
    transcript
  ].join('\n');

  return [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ];
}

function nowDateLabel() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

async function consolidateConversation({
  charId = null,
  convId = null,
  cfg = {},
  force = false,
  llmCaller = null,
  store = characterStore,
  selfStore = selfMemoryStore
} = {}) {
  const memView = store.getCharacterMemoryView(charId, convId, cfg);
  const targetCharId = memView.characterId;
  const targetConvId = memView.conversationId;
  const lockKey = `${targetCharId}:${targetConvId}`;

  if (activeConsolidations.has(lockKey)) {
    return { ok: false, skipped: true, reason: 'busy', message: 'Đang nén đoạn chat này...' };
  }

  if (!llmCaller && !(cfg.llmApiKey || '').trim()) {
    return { ok: false, skipped: true, reason: 'no_api_key', message: 'Chưa có LLM API Key.' };
  }

  const allMsgs = Array.isArray(memView.recentMessages) ? memView.recentMessages : [];
  const startIdx = Math.max(0, Math.min(allMsgs.length, Number(memView.summarizedCount) || 0));
  const keepRecent = force ? 2 : 6;
  const threshold = force ? 4 : Math.max(8, Number(cfg.memoryCompressThreshold) || 16);
  const unsummarizedCount = allMsgs.length - startIdx;

  if (unsummarizedCount < threshold || allMsgs.length - keepRecent <= startIdx) {
    return {
      ok: false,
      skipped: true,
      reason: 'too_few_messages',
      message: force
        ? `Cần ít nhất 4 tin nhắn chưa nén để tóm tắt (hiện có ${unsummarizedCount}).`
        : 'Chưa đủ ngưỡng nén tự động.'
    };
  }

  const endIdx = allMsgs.length - keepRecent;
  const sliceToCompress = allMsgs.slice(startIdx, endIdx);
  if (sliceToCompress.length < 2) {
    return {
      ok: false,
      skipped: true,
      reason: 'too_few_messages',
      message: 'Chưa đủ tin nhắn cũ để nén.'
    };
  }

  activeConsolidations.add(lockKey);
  try {
    // Only guests' lines to compress (2.2L): nothing of his to summarise.
    // Mark them compressed without calling the model; summary stays as is.
    if (!sliceToCompress.some(isOwnerOnlyRow)) {
      const skipped = store.applyConsolidationResult(
        {
          charId: targetCharId,
          convId: targetConvId,
          newSummarizedCount: endIdx,
          anchor: {
            ts: sliceToCompress[sliceToCompress.length - 1]?.ts,
            content: sliceToCompress[sliceToCompress.length - 1]?.content
          },
          rollingSummary: '',
          episode: null,
          factOps: [],
          dateStr: nowDateLabel()
        },
        cfg
      );
      return {
        ok: true,
        skipped: true,
        reason: 'guests_only',
        compressedMessages: sliceToCompress.length,
        memoryView: skipped.memoryView
      };
    }

    const messages = buildConsolidationMessages({
      memoryView: memView,
      sliceToCompress,
      charName: memView.characterName,
      currentSelf: selfStore.read(targetCharId).currentSelf.text
    });

    let rawContent = '';
    if (typeof llmCaller === 'function') {
      rawContent = await llmCaller({ messages, cfg });
    } else {
      const res = await callMemoryLlm({ cfg, messages, maxTokens: 900, moduleName: 'memory' });
      if (!res.ok) {
        telemetry.recordEvent(
          'memory',
          `Nén ký ức hoãn lại: ${res.reason} (${res.errors.length} model lỗi/bận)`,
          'warn'
        );
        return { ok: false, skipped: true, reason: res.reason, error: 'Các model trí nhớ đang bận, sẽ thử lại sau.' };
      }
      rawContent = res.content;
    }

    // The character may have been deleted while the model was answering.
    if (typeof store.characterExists === 'function' && !store.characterExists(targetCharId)) {
      return { ok: false, skipped: true, reason: 'character_missing' };
    }

    const parsed = parseConsolidationJson(rawContent);
    if (!parsed) {
      telemetry.recordEvent('memory', 'Nén ký ức thất bại: JSON không hợp lệ', 'warn');
      return {
        ok: false,
        error: 'Model trả về định dạng JSON không hợp lệ khi nén ký ức.'
      };
    }

    const applied = store.applyConsolidationResult(
      {
        charId: targetCharId,
        convId: targetConvId,
        newSummarizedCount: endIdx,
        anchor: {
          ts: sliceToCompress[sliceToCompress.length - 1]?.ts,
          content: sliceToCompress[sliceToCompress.length - 1]?.content
        },
        rollingSummary: parsed.rolling_summary,
        episode: memView.shareLongTermMemory === false ? null : parsed.episode,
        factOps: [],
        dateStr: nowDateLabel()
      },
      cfg
    );

    const selfUpdated = memView.shareLongTermMemory !== false && Boolean(parsed.current_self);
    if (selfUpdated) selfStore.setCurrentSelf(targetCharId, parsed.current_self);
    store.appendMemoryLog(targetCharId, {
      kind: 'consolidate',
      compressedMessages: sliceToCompress.length,
      episodeAdded: Boolean(applied.episodeAdded),
      currentSelfUpdated: selfUpdated
    });

    telemetry.recordEvent(
      'memory',
      `Đã nén ${sliceToCompress.length} tin (${memView.characterName})${applied.episodeAdded ? ', +1 nhật ký' : ''}${selfUpdated ? ', cập nhật "em hiện tại"' : ''}`,
      'info'
    );

    return {
      ok: true,
      compressedMessages: sliceToCompress.length,
      opsApplied: applied.opsApplied,
      episodeAdded: applied.episodeAdded,
      memoryView: applied.memoryView
    };
  } catch (err) {
    telemetry.recordEvent('memory', `Lỗi nén ký ức: ${err.message}`, 'warn');
    return { ok: false, error: err.message };
  } finally {
    activeConsolidations.delete(lockKey);
  }
}

module.exports = {
  shouldAutoConsolidate,
  parseConsolidationJson,
  consolidateConversation
};
