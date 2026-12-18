// 2.3h: bộ quản lý phiên Live Duplex với SDK giả (không mạng, không ghi data/).
const test = require('node:test');
const assert = require('node:assert/strict');
const { DuplexSessionManager, friendlyDuplexError } = require('../electron/services/liveDuplexService.cjs');

// Hàng đợi sự kiện server giả cho session.receive().
function fakeSession() {
  const sent = [];
  const queue = [];
  let wake = null;
  let ended = false;
  const s = {
    sent,
    completed: false,
    detached: false,
    push(evt) {
      queue.push(evt);
      wake?.();
    },
    end() {
      ended = true;
      wake?.();
    },
    async send(obj) {
      sent.push(obj);
    },
    async complete() {
      s.completed = true;
      s.end();
    },
    detach() {
      s.detached = true;
      s.end();
    },
    async *receive() {
      while (true) {
        if (queue.length) {
          yield queue.shift();
          continue;
        }
        if (ended) return;
        await new Promise((r) => (wake = r));
        wake = null;
      }
    }
  };
  return s;
}

function fakeSdk({ createError = null } = {}) {
  const calls = { create: [], connect: [] };
  const sessions = [];
  class GoogleGenAI {
    constructor(opts) {
      calls.opts = opts;
      this.interactions = {
        create: async (params, o) => {
          calls.create.push({ params, o });
          if (createError) throw createError;
          return { id: 'v1_test', status: 'idle' };
        },
        connect: async (id, o) => {
          calls.connect.push({ id, o });
          const s = fakeSession();
          sessions.push(s);
          return s;
        }
      };
    }
  }
  return { calls, sessions, loadSdk: async () => ({ GoogleGenAI }) };
}

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const CFG = { liveApiKey: 'k-test' };

function make(sdk, extra = {}) {
  const m = new DuplexSessionManager({ loadSdk: sdk.loadSdk, ...extra });
  const events = [];
  const turns = [];
  m.configureCallbacks({ onEvent: (e) => events.push(e) });
  m._buildSessionContext = () => ({ systemInstruction: 'Em là Lym.', history: [{ role: 'user', content: 'anh thích phở' }], charId: 'c', convId: 'v' });
  m._persistTurnTranscripts = () => turns.push({ user: m.currentInputTranscript, model: m.currentOutputTranscript, appraise: m._shouldAppraise() });
  return { m, events, turns };
}

test('không có key thì báo lỗi, không gọi SDK', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  const r = await m.connect({});
  assert.equal(r.ok, false);
  assert.match(r.error, /API Key/);
  assert.equal(sdk.calls.create.length, 0);
});

test('tạo phiên rồi nối WebSocket cùng id; tham số đúng hình; trạng thái connected', async () => {
  const sdk = fakeSdk();
  const { m, events } = make(sdk);
  const r = await m.connect(CFG);
  assert.equal(r.ok, true);
  assert.equal(sdk.calls.opts.apiKey, 'k-test');
  const p = sdk.calls.create[0].params;
  assert.equal(p.model, 'gemini-live-duplex-1');
  assert.equal(p.store, false);
  assert.equal(p.input_mode, 'silent');
  assert.deepEqual(sdk.calls.connect[0], { id: 'v1_test', o: { transport: 'websocket', api_version: 'v1beta' } });
  assert.equal(m.getStatus().status, 'connected');
  assert.ok(events.some((e) => e.type === 'status' && e.status === 'connected'));
  await m.disconnect();
});

test('giữ tiếng liên tục: im thì tự gửi gói câm 100 ms; có tiếng mic thì không chèn câm', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  const s = sdk.sessions[0];
  await tick(1050);
  const silent = s.sent.filter((x) => x.event_type === 'input.audio.append');
  assert.ok(silent.length >= 3, `chỉ có ${silent.length} gói`);
  assert.equal(Buffer.from(silent[0].data, 'base64').length, 3200);
  const mic = Buffer.alloc(3200, 1).toString('base64');
  m.sendAudio(mic);
  s.sent.length = 0;
  const timer = setInterval(() => m.sendAudio(mic), 50);
  await tick(400);
  clearInterval(timer);
  const zeros = s.sent.filter((x) => x.event_type === 'input.audio.append' && x.data !== mic);
  assert.equal(zeros.length, 0, 'không chèn câm khi mic đang gửi');
  await m.disconnect();
  const n = s.sent.length;
  await tick(300);
  assert.equal(s.sent.length, n, 'ngắt rồi thì dừng đồng hồ');
});

test('không gửi audio stop khi mic tắt; câu gõ bị chặn với lời báo', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  m.sendAudioStreamEnd();
  await tick(10);
  assert.ok(!sdk.sessions[0].sent.some((x) => x.event_type === 'input.audio.stop'));
  const r = m.sendText('em ơi');
  assert.equal(r.ok, false);
  assert.match(r.error, /chỉ nghe giọng nói/);
  await m.disconnect();
});

test('sự kiện: tiếng chuyển ra giao diện; lời thoại gom thành lượt và lưu khi Lym nói xong', async () => {
  const sdk = fakeSdk();
  const { m, events, turns } = make(sdk);
  await m.connect(CFG);
  const s = sdk.sessions[0];
  s.push({ event_type: 'output.audio.start', stream_id: 'out_0', mime_type: 'audio/pcm;rate=24000' });
  s.push({ event_type: 'output.audio.append', stream_id: 'out_0', data: 'QUJD' });
  s.push({ event_type: 'output.transcript.start', transcript_id: 'tr_0', source: 'user' });
  s.push({ event_type: 'output.transcript.delta', transcript_id: 'tr_0', text: ' Hôm nay anh mệt quá em ạ', transcription_type: 'final' });
  s.push({ event_type: 'output.transcript.stop', transcript_id: 'tr_0' });
  s.push({ event_type: 'interaction.status_update', status: 'in_progress' });
  s.push({ event_type: 'output.transcript.start', transcript_id: 'tr_1', source: 'model' });
  s.push({ event_type: 'output.transcript.delta', transcript_id: 'tr_1', text: ' Thương anh quá.', transcription_type: 'final' });
  s.push({ event_type: 'interaction.status_update', status: 'idle' });
  await tick(20);
  assert.deepEqual(events.find((e) => e.type === 'audio'), { type: 'audio', base64: 'QUJD', mimeType: 'audio/pcm;rate=24000' });
  assert.ok(events.some((e) => e.type === 'input_transcript' && e.text === 'Hôm nay anh mệt quá em ạ'));
  assert.ok(events.some((e) => e.type === 'output_transcript' && e.text === 'Thương anh quá.'));
  assert.deepEqual(turns, [{ user: 'Hôm nay anh mệt quá em ạ', model: 'Thương anh quá.', appraise: true }]);
  await m.disconnect();
});

test('ngắt kết nối thì lưu phần còn dở và gửi complete', async () => {
  const sdk = fakeSdk();
  const { m, turns } = make(sdk);
  await m.connect(CFG);
  const s = sdk.sessions[0];
  s.push({ event_type: 'output.transcript.start', transcript_id: 'tr_0', source: 'user' });
  s.push({ event_type: 'output.transcript.delta', transcript_id: 'tr_0', text: ' Thôi anh đi ngủ đây em', transcription_type: 'final' });
  s.push({ event_type: 'output.transcript.stop', transcript_id: 'tr_0' });
  await tick(10);
  await m.disconnect();
  assert.equal(s.completed, true);
  assert.equal(turns.at(-1).user, 'Thôi anh đi ngủ đây em');
  assert.equal(m.getStatus().status, 'disconnected');
});

test('nối lại: Google báo requires_reconnection rồi đóng thì nối lại cùng id, đúng một lần', async () => {
  const sdk = fakeSdk();
  const { m, events } = make(sdk);
  await m.connect(CFG);
  sdk.sessions[0].push({ event_type: 'interaction.requires_reconnection' });
  sdk.sessions[0].end();
  await tick(30);
  assert.equal(sdk.calls.connect.length, 2);
  assert.equal(sdk.calls.connect[1].id, 'v1_test');
  assert.equal(sdk.calls.create.length, 1, 'không tạo phiên mới');
  assert.ok(events.some((e) => e.type === 'status' && e.status === 'reconnecting'));
  assert.equal(m.getStatus().status, 'connected');
  await m.disconnect();
});

test('phiên đóng không báo nối lại thì về disconnected, không nối lại', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  sdk.sessions[0].push({ event_type: 'interaction.completed', usage: {} });
  sdk.sessions[0].end();
  await tick(30);
  assert.equal(sdk.calls.connect.length, 1);
  assert.equal(m.getStatus().status, 'disconnected');
});

test('lỗi 429 khi tạo phiên: lời dễ hiểu, không thử lại', async () => {
  const err = Object.assign(new Error('429 RESOURCE_EXHAUSTED quota'), { status: 429 });
  const sdk = fakeSdk({ createError: err });
  const { m, events } = make(sdk);
  const r = await m.connect(CFG);
  assert.equal(r.ok, false);
  assert.match(r.error, /5 phiên\/ngày/);
  assert.equal(sdk.calls.create.length, 1);
  assert.ok(events.some((e) => e.type === 'status' && e.status === 'error'));
  assert.match(friendlyDuplexError(new Error('boom')), /boom/);
});

test('công cụ chưa bật: lệnh gọi công cụ được trả lời là chưa làm được', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  sdk.sessions[0].push({ event_type: 'function_call', call_id: 'c1', name: 'youtube_action', arguments: {} });
  await tick(20);
  const r = sdk.sessions[0].sent.find((x) => x.event_type === 'function_result');
  assert.equal(r.call_id, 'c1');
  assert.equal(r.is_error, true);
  await m.disconnect();
});

test('gửi hình: input.video.append JPEG, bỏ tiền tố data URL', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  assert.equal(m.sendVideoFrame('data:image/jpeg;base64,QUJD'), true);
  await tick(5);
  assert.deepEqual(sdk.sessions[0].sent.find((x) => x.event_type === 'input.video.append'), { event_type: 'input.video.append', mime_type: 'image/jpeg', data: 'QUJD' });
  await m.disconnect();
  assert.equal(m.sendVideoFrame('QUJD'), false, 'không có phiên thì không gửi');
});

// ---- Task 4: luồng màn hình ----

test('luồng màn hình: bật thì gửi theo nhịp 1 giây; tắt thì dừng ngay; chưa có hàm chụp thì không bật', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  assert.equal(m.setScreenStreaming(true), false, 'chưa có hàm chụp');
  let shots = 0;
  m.configureCallbacks({ captureFrame: async () => ((shots += 1), 'SU1H') });
  assert.equal(m.setScreenStreaming(true), true);
  await tick(2150);
  const frames = () => sdk.sessions[0].sent.filter((x) => x.event_type === 'input.video.append').length;
  assert.ok(frames() >= 2 && frames() <= 3, `gửi ${frames()} khung trong 2,1 giây`);
  m.setScreenStreaming(false);
  const n = frames();
  await tick(1200);
  assert.equal(frames(), n, 'tắt rồi thì không gửi nữa');
  await m.disconnect();
});

test('luồng màn hình: khung chụp chậm thì bỏ nhịp, không dồn; chụp lỗi không làm đổ phiên; nhịp 2 giây theo Cài đặt', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect({ ...CFG, liveDuplexFrameMs: 2000 });
  let calls = 0;
  m.configureCallbacks({
    captureFrame: async () => {
      calls += 1;
      if (calls === 1) throw new Error('chụp lỗi');
      return 'SU1H';
    }
  });
  m.setScreenStreaming(true);
  await tick(2200);
  assert.equal(calls, 1, 'nhịp 2 giây: mới chụp một lần');
  assert.equal(m.getStatus().status, 'connected');
  await m.disconnect();
  assert.equal(m.screenTimer, null);
});

test('luồng màn hình: một khung chụp lâu hơn nhịp thì không chụp chồng', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  let calls = 0;
  m.configureCallbacks({ captureFrame: () => new Promise((r) => ((calls += 1), setTimeout(() => r('SU1H'), 1600))) });
  m.setScreenStreaming(true);
  await tick(2300);
  assert.equal(calls, 1);
  await m.disconnect();
});

test('Task 5: lời anh tới thì báo số từ của đoạn đang nói (giao diện dùng để bỏ hàng chờ khi anh chen thật)', async () => {
  const sdk = fakeSdk();
  const { m, events } = make(sdk);
  await m.connect(CFG);
  const s = sdk.sessions[0];
  s.push({ event_type: 'output.transcript.start', transcript_id: 'tr_5', source: 'user' });
  s.push({ event_type: 'output.transcript.delta', transcript_id: 'tr_5', text: ' khoan', transcription_type: 'final' });
  s.push({ event_type: 'output.transcript.delta', transcript_id: 'tr_5', text: ' đã em ơi', transcription_type: 'final' });
  await tick(10);
  const w = events.filter((e) => e.type === 'duplex_user_words');
  assert.deepEqual(w.map((e) => e.words), [1, 4]);
  assert.equal(w[0].id, 'tr_5');
  await m.disconnect();
});

// ---- rà soát 2.3h ----

test('rà soát 1: huỷ lúc đang nối thì connect trả ok:false (cancelled), không để phiên sống', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  // connect chậm để kịp huỷ giữa chừng
  const realLoad = sdk.loadSdk;
  m.loadSdk = async () => {
    const mod = await realLoad();
    return {
      GoogleGenAI: class extends mod.GoogleGenAI {
        constructor(o) {
          super(o);
          const c = this.interactions.connect;
          this.interactions.connect = async (...args) => {
            await tick(50);
            return c(...args);
          };
        }
      }
    };
  };
  const p = m.connect(CFG);
  await tick(20);
  await m.disconnect();
  const r = await p;
  assert.equal(r.ok, false);
  assert.equal(r.cancelled, true);
  await tick(20);
  assert.equal(m.session, null);
  assert.equal(sdk.sessions[0].completed, true, 'phiên bị thay chỗ được complete trên server');
  assert.equal(m.keepAliveTimer, null);
});

test('rà soát 2: mic đang gửi đều (khung 256 ms) thì không chèn câm; mic tắt thì gửi câm ngay', async (t) => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  t.after(() => m.disconnect());
  await m.connect(CFG);
  const s = sdk.sessions[0];
  const mic = Buffer.alloc(8192, 1).toString('base64');
  m.sendAudio(mic);
  s.sent.length = 0;
  const timer = setInterval(() => m.sendAudio(mic), 256);
  await tick(900);
  clearInterval(timer);
  assert.equal(s.sent.filter((x) => x.event_type === 'input.audio.append' && x.data !== mic).length, 0);
  m.setMicActive(false);
  s.sent.length = 0;
  await tick(350);
  assert.ok(s.sent.filter((x) => x.data !== mic).length >= 2, 'mic tắt: gửi câm đều');
});

test('rà soát 3: ngắt kết nối thì complete rồi chờ vòng nhận kết thúc (tối đa 1,5 s) mới detach', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  const s = sdk.sessions[0];
  const order = [];
  s.complete = async () => {
    order.push('complete');
    setTimeout(() => {
      s.push({ event_type: 'interaction.completed', usage: {} });
      s.end();
    }, 30);
  };
  const det = s.detach;
  s.detach = () => (order.push('detach'), det());
  await m.disconnect();
  assert.deepEqual(order, ['complete', 'detach']);
});

test('rà soát 3: báo 429 nói cả trường hợp phiên trước chưa đóng', () => {
  assert.match(friendlyDuplexError({ status: 429, message: 'x' }), /chờ khoảng 1 phút/);
});

test('rà soát 5–6: đếm nối lại đặt lại khi phiên chạy ổn; socket đóng lỗi sau requires_reconnection vẫn nối lại', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  for (let i = 0; i < 4; i += 1) {
    const s = sdk.sessions.at(-1);
    s.push({ event_type: 'interaction.connected' });
    s.push({ event_type: 'interaction.requires_reconnection' });
    s.end();
    await tick(20);
  }
  assert.equal(sdk.calls.connect.length, 5, 'nối lại cả 4 lần vì mỗi lần đều chạy ổn');
  const s = sdk.sessions.at(-1);
  s.push({ event_type: 'interaction.requires_reconnection' });
  await tick(5);
  s.receive = async function* () {
    throw new Error('closed 1006');
  };
  // mô phỏng vòng nhận ném lỗi: gọi thẳng nhánh kết thúc có lỗi
  await m._afterReceive(m.sessionSeq, new Error('closed 1006'));
  await tick(20);
  assert.equal(sdk.calls.connect.length, 6);
  assert.equal(m.getStatus().status, 'connected');
  await m.disconnect();
});

test('rà soát 10: không có phiên thì không bật luồng màn hình', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  m.configureCallbacks({ captureFrame: async () => 'SU1H' });
  assert.equal(m.setScreenStreaming(true), false);
  assert.equal(m.screenTimer, null);
});

// ---- sửa lag 18/12: khung màn hình do giao diện gửi lên ----

test('nhận khung từ giao diện: chỉ gửi khi con mắt đang bật cho Duplex', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect(CFG);
  const frames = () => sdk.sessions[0].sent.filter((x) => x.event_type === 'input.video.append').length;
  assert.equal(m.acceptFrame('QUJD'), false, 'chưa bật mắt');
  m.setScreenStreaming(true);
  assert.equal(m.acceptFrame('QUJD'), true);
  m.setScreenStreaming(false);
  assert.equal(m.acceptFrame('QUJD'), false);
  await tick(5);
  assert.equal(frames(), 1);
  await m.disconnect();
});

test('nhãn giọng trong cửa sổ luồng: Duplex luôn là giọng gốc, không phải giọng Fish của Live', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect({ ...CFG, liveOutputVoiceMode: 'fish', liveDuplexVoice: 'vi-vn-tutor-5' });
  assert.equal(m.activeCfg.liveOutputVoiceMode, 'native');
  assert.equal(m.activeCfg.liveVoice, 'vi-vn-tutor-5');
  await m.disconnect();
});

test('nhãn giọng: Duplex chọn Fish thì cửa sổ luồng ghi giọng app đọc lại', async () => {
  const sdk = fakeSdk();
  const { m } = make(sdk);
  await m.connect({ ...CFG, liveDuplexVoiceMode: 'fish' });
  assert.equal(m.activeCfg.liveOutputVoiceMode, 'fish');
  await m.disconnect();
});
