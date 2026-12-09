"""Server giọng VieNeu-TTS cho Lym (chặng 2.1c).

Chạy bằng môi trường Python của VieNeu (D:\\My gf\\VieNeu-TTS\\.venv), app tự bật:
    python tools/vieneu/server.py --port 8765 --voice "Trúc Ly"

Nạp model một lần, chỉ nghe 127.0.0.1. Tạo cả câu một lần (infer): trên GTX 1650
nhanh hơn nhiều so với kiểu streaming của server có sẵn trong VieNeu.

    GET  /health  -> {"ready": bool, "loading": bool, "error": str|null, "voice": str}
    POST /tts     {"text": "...", "voice": "Trúc Ly"} -> audio/wav (16-bit, mono)
    POST /voices  {"name": "...", "path": "D:/...wav"} -> {"ok": true}   (clone giọng từ file ghi âm)
    POST /voices/remove {"name": "..."} -> {"ok": true}

Giọng anh tự clone nằm trong --voices-file (data/vieneu-voices/voices.json), nạp lại mỗi lần bật.

Chỉ dùng thư viện chuẩn Python, numpy và vieneu (đã có trong .venv của VieNeu).
"""
import argparse
import io
import json
import os
import sys
import threading
import time
import traceback
import wave
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

STATE = {"tts": None, "ready": False, "loading": True, "error": None, "voice": None, "voices": {}, "custom": set()}
INFER_LOCK = threading.Lock()  # GPU chỉ tạo một câu một lúc


def log(msg):
    print(f"[vieneu] {msg}", flush=True)


def pick_voice(voices, name):
    """voices: {mô tả: id}. Nhận id hoặc một phần tên (vd "Trúc Ly")."""
    name = (name or "").strip()
    if not name:
        return None
    for desc, vid in voices.items():
        if name == vid:
            return vid
    for desc, vid in voices.items():
        if name.lower() in desc.lower():
            return vid
    return None


def to_wav_bytes(audio, sample_rate):
    data = np.clip(np.asarray(audio, dtype=np.float32).reshape(-1), -1.0, 1.0)
    pcm = (data * 32767.0).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(int(sample_rate))
        w.writeframes(pcm)
    return buf.getvalue()


def load_custom_voices(tts, voices_file):
    """Nạp lại các giọng anh đã clone; giọng nào hỏng thì bỏ qua."""
    if not voices_file:
        return
    try:
        with open(voices_file, "r", encoding="utf-8") as fh:
            entries = json.load(fh).get("voices") or []
    except FileNotFoundError:
        return
    except Exception as exc:  # noqa: BLE001
        log(f"đọc danh sách giọng clone lỗi: {exc}")
        return
    base = os.path.dirname(os.path.abspath(voices_file))
    for entry in entries:
        name = str(entry.get("name") or "").strip()
        file = os.path.basename(str(entry.get("file") or ""))
        path = os.path.join(base, file)
        if not name or not file or not os.path.exists(path):
            continue
        try:
            tts.add_voice(name, path)
            STATE["custom"].add(name)
        except Exception as exc:  # noqa: BLE001
            log(f"nạp giọng clone '{name}' lỗi: {exc}")
    if STATE["custom"]:
        log(f"nạp {len(STATE['custom'])} giọng clone")


def load_model(default_voice, voices_file=None):
    try:
        t = time.time()
        from vieneu import Vieneu

        tts = Vieneu()
        load_custom_voices(tts, voices_file)
        voices = dict(tts.list_preset_voices())
        vid = pick_voice(voices, default_voice)
        if vid is None:
            log(f"không thấy giọng '{default_voice}', dùng giọng mặc định của thư viện")
        tts.infer("Xin chào.", voice=vid)  # chạy nóng một câu để câu thật không chậm
        STATE.update(tts=tts, voices=voices, voice=vid, ready=True)
        log(f"sẵn sàng sau {time.time() - t:.1f}s, giọng {vid}")
    except Exception as exc:  # noqa: BLE001
        STATE["error"] = f"{type(exc).__name__}: {exc}"
        traceback.print_exc()
        log(f"nạp model lỗi: {STATE['error']}")
    finally:
        STATE["loading"] = False


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # bớt log mỗi request
        pass

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {k: STATE[k] for k in ("ready", "loading", "error", "voice")})
        else:
            self._json(404, {"error": "not found"})

    def _read_json(self):
        length = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(length).decode("utf-8") or "{}")

    def _voices(self):
        if not STATE["ready"]:
            self._json(503, {"error": STATE["error"] or "đang nạp model"})
            return
        try:
            payload = self._read_json()
            name = str(payload.get("name") or "").strip()
            if not name:
                self._json(400, {"error": "thiếu tên giọng"})
                return
            tts = STATE["tts"]
            if self.path == "/voices/remove":
                if name not in STATE["custom"]:
                    self._json(200, {"ok": True})  # không có, coi như đã xoá
                    return
                with INFER_LOCK:
                    tts.remove_voice(name)
                    STATE["custom"].discard(name)
                    STATE["voices"] = dict(tts.list_preset_voices())
                log(f"xoá giọng clone '{name}'")
                self._json(200, {"ok": True})
                return
            path = str(payload.get("path") or "")
            if not path or not os.path.exists(path):
                self._json(400, {"error": "không thấy file ghi âm"})
                return
            if name not in STATE["custom"] and name in dict((v, k) for k, v in STATE["voices"].items()):
                self._json(400, {"error": "trùng tên giọng có sẵn"})
                return
            t = time.time()
            with INFER_LOCK:
                tts.add_voice(name, path)
                try:
                    tts.infer("Xin chào anh.", voice=name)  # thử ngay: hỏng thì báo luôn
                except Exception:
                    if name not in STATE["custom"]:
                        tts.remove_voice(name)
                    raise
                STATE["custom"].add(name)
                STATE["voices"] = dict(tts.list_preset_voices())
            log(f"clone giọng '{name}' xong sau {time.time() - t:.1f}s")
            self._json(200, {"ok": True})
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            try:
                self._json(400, {"error": f"{type(exc).__name__}: {exc}"})
            except OSError:
                pass

    def do_POST(self):
        if self.path in ("/voices", "/voices/remove"):
            self._voices()
            return
        if self.path != "/tts":
            self._json(404, {"error": "not found"})
            return
        if not STATE["ready"]:
            self._json(503, {"error": STATE["error"] or "đang nạp model"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length).decode("utf-8") or "{}")
            text = str(payload.get("text") or "").strip()
            if not text:
                self._json(400, {"error": "thiếu text"})
                return
            vid = pick_voice(STATE["voices"], payload.get("voice")) or STATE["voice"]
            t = time.time()
            with INFER_LOCK:
                tts = STATE["tts"]
                audio = tts.infer(text, voice=vid)
                wav = to_wav_bytes(audio, tts.sample_rate)
            log(f"{len(text)} ký tự -> {time.time() - t:.2f}s")
            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(wav)))
            self.end_headers()
            self.wfile.write(wav)
        except (BrokenPipeError, ConnectionResetError):
            pass  # app đã huỷ câu này (anh nói chen)
        except Exception as exc:  # noqa: BLE001
            traceback.print_exc()
            try:
                self._json(500, {"error": f"{type(exc).__name__}: {exc}"})
            except OSError:
                pass


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--voice", default="Trúc Ly")
    parser.add_argument("--voices-file", default="")
    args = parser.parse_args()

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    server.daemon_threads = True
    threading.Thread(target=load_model, args=(args.voice, args.voices_file), daemon=True).start()
    log(f"nghe ở 127.0.0.1:{args.port}, đang nạp model...")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    sys.exit(main())
