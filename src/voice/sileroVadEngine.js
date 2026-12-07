import * as ort from 'onnxruntime-web';

const CHUNK_SIZE = 512;
const CONTEXT_SIZE = 64;

export class SileroVadEngine {
  constructor() {
    this.session = null;
    this.ready = false;
    this.initPromise = null;
    this.state = null;
    this.sr = null;
    this.context = new Float32Array(CONTEXT_SIZE);
    this.pending = new Float32Array(0);
    this.lastProb = 0;
    this.inferenceChain = Promise.resolve();
    this.blobUrls = [];
    // Tăng mỗi lần reset: kết quả suy luận của chunk thuộc lượt cũ sẽ bị bỏ qua
    this.epoch = 0;
  }

  isReady() {
    return this.ready && Boolean(this.session);
  }

  getLastProb() {
    return this.lastProb;
  }

  async init(api, opts = {}) {
    if (this.ready && this.session) return true;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;

        let modelBytes = opts.modelBytes || null;
        if (opts.wasmPaths) {
          ort.env.wasm.wasmPaths = opts.wasmPaths;
        } else if (api?.readVadAsset) {
          const [onnxArr, wasmArr, mjsArr] = await Promise.all([
            api.readVadAsset('silero_vad_v5.onnx'),
            api.readVadAsset('ort-wasm-simd-threaded.wasm'),
            api.readVadAsset('ort-wasm-simd-threaded.mjs')
          ]);
          modelBytes = onnxArr instanceof Uint8Array ? onnxArr : new Uint8Array(onnxArr);
          const wasmUint = wasmArr instanceof Uint8Array ? wasmArr : new Uint8Array(wasmArr);
          const mjsUint = mjsArr instanceof Uint8Array ? mjsArr : new Uint8Array(mjsArr);

          if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined') {
            const mjsUrl = URL.createObjectURL(new Blob([mjsUint], { type: 'text/javascript' }));
            const wasmUrl = URL.createObjectURL(new Blob([wasmUint], { type: 'application/wasm' }));
            this.blobUrls.push(mjsUrl, wasmUrl);
            ort.env.wasm.wasmPaths = { mjs: mjsUrl, wasm: wasmUrl };
          } else {
            ort.env.wasm.wasmBinary = wasmUint;
          }
        } else {
          return false;
        }

        if (!modelBytes) return false;
        this.session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ['wasm']
        });
        this.reset();
        this.ready = true;
        return true;
      } catch (err) {
        this.ready = false;
        this.session = null;
        api?.recordError?.({ module: 'vad_silero', message: err?.message || String(err) });
        return false;
      } finally {
        if (!this.ready) {
          this.initPromise = null;
        }
      }
    })();

    return this.initPromise;
  }

  reset() {
    this.epoch += 1;
    this.state = new ort.Tensor('float32', new Float32Array(2 * 1 * 128), [2, 1, 128]);
    this.sr = new ort.Tensor('int64', BigInt64Array.from([16000n]), [1]);
    this.context.fill(0);
    this.pending = new Float32Array(0);
    this.lastProb = 0;
  }

  async processChunk512(chunk512, epoch = this.epoch) {
    if (!this.session || !chunk512 || chunk512.length !== CHUNK_SIZE) {
      return 0;
    }
    if (epoch !== this.epoch) return 0;
    if (!this.state || !this.sr) {
      this.reset();
    }
    const windowBuf = new Float32Array(CONTEXT_SIZE + CHUNK_SIZE);
    windowBuf.set(this.context, 0);
    windowBuf.set(chunk512, CONTEXT_SIZE);
    this.context.set(chunk512.subarray(CHUNK_SIZE - CONTEXT_SIZE));

    const inputTensor = new ort.Tensor('float32', windowBuf, [1, CONTEXT_SIZE + CHUNK_SIZE]);
    const res = await this.session.run({
      input: inputTensor,
      state: this.state,
      sr: this.sr
    });
    // reset() xảy ra trong lúc đang suy luận => không ghi đè state/prob mới bằng kết quả cũ
    if (epoch !== this.epoch) return 0;
    if (res?.stateN) {
      this.state = res.stateN;
    }
    const prob = Number(res?.output?.data?.[0] ?? 0);
    this.lastProb = prob;
    return prob;
  }

  feedSamples16k(float32At16k) {
    if (!this.isReady() || !float32At16k || float32At16k.length === 0) return;

    const merged = new Float32Array(this.pending.length + float32At16k.length);
    merged.set(this.pending, 0);
    merged.set(float32At16k, this.pending.length);

    const chunks = [];
    let offset = 0;
    while (offset + CHUNK_SIZE <= merged.length) {
      chunks.push(merged.slice(offset, offset + CHUNK_SIZE));
      offset += CHUNK_SIZE;
    }
    this.pending = merged.slice(offset);

    if (chunks.length === 0) return;

    const epoch = this.epoch;
    this.inferenceChain = this.inferenceChain
      .then(async () => {
        if (!this.isReady() || epoch !== this.epoch) return;
        let maxProb = 0;
        for (const chunk of chunks) {
          const p = await this.processChunk512(chunk, epoch);
          if (epoch !== this.epoch) return;
          if (p > maxProb) maxProb = p;
        }
        this.lastProb = maxProb;
      })
      .catch(() => {});
  }

  dispose() {
    this.ready = false;
    this.initPromise = null;
    try {
      this.session?.release?.();
    } catch {
      // ignore
    }
    this.session = null;
    for (const u of this.blobUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    }
    this.blobUrls = [];
  }
}
