// 2.3h Task 1: đo giao thức Gemini Live Duplex 1 thật (không đụng app).
// Mỗi lần chạy tốn 1 phiên (gói miễn phí: 5 phiên/ngày). Gặp 429 thì dừng.
//
// node scripts/probe-live-duplex.cjs --out <thư mục> [--video <ảnh.jpg>] [--tool] [--history] [--voice <id>] [--secs 25]
//
// Ghi ra <thư mục>/events.json (mỗi loại sự kiện tối đa 3 mẫu, dữ liệu âm thanh/ảnh
// thay bằng độ dài), <thư mục>/summary.json và <thư mục>/lym.wav (tiếng Lym nhận được).
// Không in, không ghi API key.
const fs = require('fs');
const path = require('path');
const { loadConfig } = require('../electron/services/configStore.cjs');
const { resolveLiveApiKey } = require('../electron/services/liveService.cjs');

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const OUT = arg('out');
const VIDEO = arg('video');
const WITH_TOOL = Boolean(arg('tool'));
const WITH_HISTORY = Boolean(arg('history'));
const VOICE = arg('voice', 'vi-vn-assistant-8');
const SECS = Number(arg('secs', 25)) || 25;
// --speak <file.wav>: WAV PCM 16-bit mono (rate bất kỳ, chia hết cho 16000), phát như tiếng mic sau 6 giây.
const SPEAK = arg('speak');
const THINKING = arg('thinking', 'low');

if (!OUT || OUT === true) {
  console.error('Thiếu --out <thư mục>');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });

// Thay dữ liệu dài (âm thanh, ảnh) bằng độ dài để mẫu gọn và không chứa tiếng.
function redact(value) {
  if (typeof value === 'string') return value.length > 300 ? `<${value.length} ký tự>` : value;
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = k === 'data' && typeof v === 'string' ? `<base64 ${v.length} ký tự>` : redact(v);
    return out;
  }
  return value;
}

function wavFromPcm24k(chunks) {
  const pcm = Buffer.concat(chunks);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(24000, 24);
  h.writeUInt32LE(48000, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

(async () => {
  const key = resolveLiveApiKey(loadConfig());
  if (!key) {
    console.error('Không có key Gemini cho Live.');
    process.exit(1);
  }
  const { GoogleGenAI } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey: key, httpOptions: { apiVersion: 'v1beta' } });

  const instruction = [
    'Em là Lym, bạn gái ảo, xưng em, gọi người dùng là anh, nói tiếng Việt, câu ngắn.',
    'Ngay khi bắt đầu, chào anh một câu thật ngắn.',
    VIDEO ? 'Rồi nói ngắn gọn em đang thấy gì trên màn hình của anh.' : '',
    WITH_TOOL ? 'Sau câu chào, gọi công cụ xem_gio để biết bây giờ mấy giờ rồi nói giờ cho anh.' : '',
    WITH_HISTORY ? 'Cuối cùng nhắc lại món anh thích ăn mà anh kể hồi nãy.' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const params = {
    model: 'gemini-live-duplex-1',
    store: false,
    system_instruction: instruction,
    generation_config: {
      thinking_level: THINKING,
      // SDK 3.7.0: speech_config là mảng [{ voice, language }] (hoặc { speakers: [...] }).
      speech_config: [{ voice: VOICE, language: 'vi-VN' }]
    }
  };
  if (WITH_TOOL) {
    params.tools = [
      {
        type: 'function',
        name: 'xem_gio',
        description: 'Xem bây giờ là mấy giờ.',
        parameters: { type: 'object', properties: {} }
      }
    ];
  }
  if (WITH_HISTORY) {
    // Dạng bước (step_list): user_input / model_output, mỗi bước có content [{ type: 'text', text }].
    params.input = [
      { type: 'user_input', content: [{ type: 'text', text: 'Hồi nãy anh kể là anh thích ăn phở bò.' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'Dạ, em nhớ rồi.' }] }
    ];
    params.input_mode = 'silent';
  }

  const summary = { thinking: THINKING, speak: Boolean(SPEAK), voice: VOICE, video: Boolean(VIDEO), tool: WITH_TOOL, history: WITH_HISTORY, steps: [] };
  const samples = {};
  const counts = {};
  const audio = [];
  const t0 = Date.now();
  const note = (s) => {
    summary.steps.push(`${((Date.now() - t0) / 1000).toFixed(2)}s ${s}`);
    console.log(summary.steps.at(-1));
  };
  const finish = (code) => {
    summary.counts = counts;
    fs.writeFileSync(path.join(OUT, 'events.json'), JSON.stringify(samples, null, 1));
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
    if (audio.length) fs.writeFileSync(path.join(OUT, 'lym.wav'), wavFromPcm24k(audio));
    process.exit(code);
  };

  let interaction;
  try {
    interaction = await ai.interactions.create(params, { api_version: 'v1beta' });
    note(`tạo phiên: id ${String(interaction?.id || '').slice(0, 12)}…`);
    samples['(create response)'] = [redact(interaction)];
  } catch (err) {
    summary.createError = { status: err?.status, message: String(err?.message || err).slice(0, 800) };
    note(`tạo phiên lỗi: ${summary.createError.status} ${summary.createError.message.slice(0, 300)}`);
    finish(2);
    return;
  }

  let session;
  try {
    session = await ai.interactions.connect(interaction.id, { transport: 'websocket', api_version: 'v1beta' });
    note('nối WebSocket xong');
  } catch (err) {
    summary.connectError = { message: String(err?.message || err).slice(0, 800), closeCode: err?.closeCode, httpStatus: err?.httpStatus };
    note(`nối lỗi: ${summary.connectError.message.slice(0, 300)}`);
    finish(3);
    return;
  }

  // Tiếng câm liên tục: 100 ms PCM 16 kHz 16-bit mono = 3.200 byte.
  const silence = Buffer.alloc(3200);
  let speech = [];
  if (SPEAK && SPEAK !== true) {
    const wav = fs.readFileSync(SPEAK);
    const rate = wav.readUInt32LE(24);
    const dataAt = wav.indexOf(Buffer.from('data')) + 8;
    const step = Math.max(1, Math.round(rate / 16000));
    const n = Math.floor((wav.length - dataAt) / 2 / step);
    const pcm = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i += 1) {
      let sum = 0;
      for (let k = 0; k < step; k += 1) sum += wav.readInt16LE(dataAt + (i * step + k) * 2);
      pcm.writeInt16LE(Math.round(sum / step), i * 2);
    }
    for (let o = 0; o < pcm.length; o += 3200) {
      const c = Buffer.alloc(3200);
      pcm.copy(c, 0, o, Math.min(o + 3200, pcm.length));
      speech.push(c);
    }
    setTimeout(() => note(`bắt đầu phát câu hỏi (${(speech.length / 10).toFixed(1)}s)`), 6000);
  }
  const speakAt = Date.now() + 6000;
  const audioTimer = setInterval(() => {
    const chunk = speech.length && Date.now() >= speakAt ? speech.shift() : silence;
    session.send({ event_type: 'input.audio.append', data: chunk.toString('base64') }).catch(() => {});
  }, 100);

  let videoTimer = null;
  if (VIDEO) {
    const jpeg = fs.readFileSync(VIDEO).toString('base64');
    let sent = 0;
    videoTimer = setInterval(() => {
      if (sent >= 10) return;
      sent += 1;
      session.send({ event_type: 'input.video.append', mime_type: 'image/jpeg', data: jpeg }).catch((e) => note(`gửi hình lỗi: ${e?.message}`));
    }, 1000);
  }

  let firstAudio = null;
  const stopAt = setTimeout(async () => {
    note('hết giờ: gửi complete');
    clearInterval(audioTimer);
    clearInterval(videoTimer);
    try {
      await session.complete();
    } catch (e) {
      note(`complete lỗi: ${e?.message}`);
    }
    setTimeout(() => finish(0), 4000);
  }, SECS * 1000);

  try {
    for await (const evt of session.receive()) {
      const type = evt?.event_type || '(không có event_type)';
      counts[type] = (counts[type] || 0) + 1;
      if (!samples[type]) samples[type] = [];
      if (samples[type].length < 3) samples[type].push(redact(evt));
      if (type === 'output.audio.append' && typeof evt.data === 'string') {
        audio.push(Buffer.from(evt.data, 'base64'));
        if (firstAudio === null) {
          firstAudio = Date.now() - t0;
          note(`tiếng đầu tiên sau ${(firstAudio / 1000).toFixed(2)}s (${evt.mime_type || '?'})`);
        }
      } else if (type.startsWith('output.transcript') && evt.text && evt.transcription_type !== 'interim') {
        note(`chữ (${evt.source}, ${evt.transcription_type || '?'}): ${String(evt.text).slice(0, 200)}`);
      } else if (type === 'function_call') {
        note(`gọi công cụ ${evt.name} (${evt.call_id})`);
        const now = new Date();
        await session
          .send({ event_type: 'function_result', call_id: evt.call_id, name: evt.name, is_error: false, result: { gio: `${now.getHours()} giờ ${now.getMinutes()} phút` } })
          .catch((e) => note(`gửi kết quả công cụ lỗi: ${e?.message}`));
      } else if (type === 'error') {
        note(`lỗi: ${JSON.stringify(redact(evt)).slice(0, 400)}`);
      } else if (!type.startsWith('output.audio')) {
        note(`sự kiện ${type}`);
      }
    }
    note('vòng nhận kết thúc');
  } catch (err) {
    summary.receiveError = String(err?.message || err).slice(0, 800);
    note(`vòng nhận lỗi: ${summary.receiveError.slice(0, 300)}`);
  }
  clearTimeout(stopAt);
  clearInterval(audioTimer);
  clearInterval(videoTimer);
  summary.firstAudioMs = firstAudio;
  summary.speak = Boolean(SPEAK);
  finish(0);
})();
