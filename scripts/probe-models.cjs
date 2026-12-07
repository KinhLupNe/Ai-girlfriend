// Gửi 1 request ngắn tới từng model trong chuỗi trí nhớ (và model chat fallback nếu có)
// để xem model nào đang dùng được. Không in API key.
// Chạy: node scripts/probe-models.cjs [model1 model2 ...]
const { loadConfig } = require('../electron/services/configStore.cjs');
const { resolveMemoryChain, foldSystemForModel } = require('../electron/services/memoryLlm.cjs');

async function probe(cfg, model) {
  const baseUrl = String(cfg.llmBaseUrl || '').replace(/\/+$/, '');
  const messages = foldSystemForModel(model, [
    { role: 'system', content: 'Chỉ trả về đúng JSON {"ok":true}, không thêm chữ nào khác.' },
    { role: 'user', content: 'Kiểm tra kết nối.' }
  ]);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  const t0 = Date.now();
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: { Authorization: `Bearer ${String(cfg.llmApiKey || '').trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, max_tokens: 40 })
    });
    const txt = await res.text();
    let detail = '';
    if (res.ok) {
      try {
        detail = JSON.parse(txt)?.choices?.[0]?.message?.content || '';
      } catch {
        detail = txt;
      }
    } else {
      detail = txt;
    }
    return `${model.padEnd(28)} HTTP ${res.status}  ${String(Date.now() - t0).padStart(6)}ms  ${detail.replace(/\s+/g, ' ').slice(0, 90)}`;
  } catch (err) {
    const why = err.name === 'AbortError' ? 'timeout 30s' : err.message;
    return `${model.padEnd(28)} LỖI      ${String(Date.now() - t0).padStart(6)}ms  ${why}`;
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const cfg = loadConfig();
  if (!String(cfg.llmApiKey || '').trim()) {
    console.log('Chưa có LLM API key trong cấu hình.');
    process.exit(1);
  }
  const models = process.argv.slice(2).length > 0 ? process.argv.slice(2) : resolveMemoryChain(cfg);
  console.log(`Thử ${models.length} model (chuỗi trí nhớ):`);
  for (const m of models) console.log(await probe(cfg, m));
}

main();
