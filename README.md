<div align="center">

# Lym Companion

**A 3D desktop companion that lives on your screen, talks with you by voice, remembers you, and moves like she's alive.**

<p>
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-0078D6?logo=windows&logoColor=white">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-VRM-000000?logo=threedotjs&logoColor=white">
  <img alt="Gemini" src="https://img.shields.io/badge/brain-Gemini%20(free%20tier)-8E75B2?logo=googlegemini&logoColor=white">
  <img alt="Language" src="https://img.shields.io/badge/speaks-Vietnamese-DA251D">
</p>

<img src="docs/images/readme/companion.jpg" alt="Lym standing on the desktop with a speech bubble and the chat bar" width="360">

</div>

---

Lym is a VRM character that floats on top of your desktop in a transparent, always-on-top window. You talk to her by typing or speaking; she answers in a natural Vietnamese voice, lip-syncs, reacts with her face and body, glances around while you're quiet, and remembers what you told her days ago. She can watch your screen with you, play music, search the web and message people for you.

The project is inspired by [Project AIRI](https://github.com/moeru-ai/airi) and is built around one constraint: **everything should run on the free Gemini tier**, so the "brain" is designed to make one chat call per reply and push the rest onto cheaper side models.

> **Note:** Lym's personality, voice and UI are Vietnamese. She calls herself *em* and the user *anh*.

## ✨ Features

### 🗣️ Conversation
- **Text and voice chat** with streamed replies: Lym starts talking while the model is still writing.
- **Barge-in**: speak over her and she stops immediately; unsaid sentences are dropped, not stored.
- **Live mode** (Gemini Live) for low-latency real-time voice, and **Live Duplex** for full-duplex talk where she listens, watches your screen and speaks at the same time.
- **Speech-to-text** via Groq Whisper or Gemini, with on-device **Silero VAD**, push-to-talk, and a global mic hotkey (`Alt+V` by default).
- **Voices**: Fish Audio and MiniMax (including cloned voices) back each other up; if both fail, the error is shown on screen instead of silence. Fish understands directions like `[sigh]` or `<whisper>…</whisper>`.

### 🧠 A brain that remembers
- **Layered memory**: recent turns, rolling summaries, a core profile of you, and an event diary, extracted in the background after each reply.
- **Her own memories**: promises, nicknames, opinions and small stories about herself.
- **Mood and relationship**: mood with inertia, closeness that grows over days, sulking and making up, anniversaries.
- **A stable persona core** with boundaries, so long chats don't drift into "assistant voice".
- **Proactive**: she may start a conversation when you're free, and stays quiet when you're busy or in fullscreen.
- **Decides before speaking**: a fast side model (Gemini Decision) reads your line in parallel and decides whether a tool is needed, whether to look at the screen, or whether you asked her to perform a motion.
- **Family mode**: she can talk to other people in the room with the right forms of address, and keeps your private matters private.
- **Small safety pack**: late-night sleep nudges, eye-break reminders, daily usage stats, and a support card with verified hotlines when someone shows signs of crisis.

### 🧍 A character that feels alive
- **Natural idle body** from a motion-captured `.vrma` loop instead of hand-written bone math.
- **Never frozen**: when you're not chatting she stands still for only 5–10 s, then plays a random idle motion (posing, checking her phone, drinking water…).
- **Reacts with her body**: a peace sign when praised, a finger-gun when teasing, cheering you up when you're tired, a greeting when you open the app. Rate-limited so it never feels spammy.
- **Performs on request**: "dance for me", "spin around", "let's exercise".
- **Glances around** when your mouse is idle, with her head following part of the turn; **looks at you** while either of you is talking.
- **Listening pose**: when you start speaking or typing she stops what she's doing, turns to you and tilts her head.
- **Capped lip-sync**, eye blinks that pause during smiles, one clear expression per emotion that fades back after a few seconds, and subtle head motion that gets livelier while she talks.

### 👀 Screen and tools
- **Eye toggle**: pick a screen or window; she looks only when you're talking about something on it.
- **Desktop tools**: media control, web search and page reading, PowerShell (with a confirmation dialog for every command).
- **Browser tools** through an Opera extension (`browser-extension/`): YouTube, Messenger and Zalo Web.

### ⚙️ Settings and debugging
- A **Settings window** grouped into *Connections, Lym, Conversation, Abilities, System*, with synonym-aware search.
- **Share your setup**: export one config file (API keys and the character's personality, never memories or chats) and import it on another machine.
- **Turn-flow window**: inspect every step of a turn, including which model ran, how long it took, and which tool failed and why.

## 🔌 Supported providers and models

Everything is picked from drop-downs in **Settings → Keys and AI services**. The only required key is a free Gemini key; the rest is optional.

### Chat (the brain)
| Provider | Notes |
|---|---|
| **Google Gemini** (OpenAI-compatible API) | Recommended. Default chat model `gemini-3.5-flash-lite`, fallback `gemini-3.1-flash-lite`. Several keys can be listed; when one runs out the app switches to the next. |
| **OpenRouter** | Any model OpenRouter offers. |
| **OpenAI** | Any chat model on your account. |
| **Custom / local** | Any OpenAI-compatible URL (e.g. a local server). |

Side models run in the background so they don't eat the chat quota:
- **Memory and summaries:** `gemini-3.1-flash-lite` → `gemma-4-26b-a4b-it` → `gemma-4-31b-it`
- **Decide before speaking** (tool use, screen, motions): `gemini-decision-1`
- **Screen understanding:** the chat model, or a separate vision model of your choice

### Speech-to-text
| Provider | Notes |
|---|---|
| **Google Gemini** | Uses the same Gemini key. |
| **Groq Whisper** | Very fast, generous free tier. |
| **OpenAI Whisper** | |
| **Custom / local Whisper** | Any Whisper-compatible server. |
| **Web Speech API** | Browser speech recognition, no key. |

A second provider can be set as a fallback. Voice activity detection runs on-device with **Silero VAD**.

### Text-to-speech (her voice)
| Provider | Models | Voices |
|---|---|---|
| **Fish Audio** | `s3-pro-free` (free), `s3-pro`, `drama-3`, `s2.1-pro` | Any Fish voice ID, including your own cloned voice; voices can be browsed and named in Settings. Understands directions like `[sigh]`, `<whisper>…</whisper>`. |
| **MiniMax** | `speech-2.6-turbo`, `speech-2.8-turbo`, `speech-2.6-hd`, `speech-02-hd`, `speech-02-turbo` | Any MiniMax voice ID, including cloned voices; searchable by name in Settings. |

Fish Audio and MiniMax back each other up; each character can also have its own voice.

### Real-time voice
| Mode | Models | Voices |
|---|---|---|
| **Live** | `gemini-3.8-live`, `gemini-3.8-live-extended-thinking` (low / medium / high thinking), `gemini-live-1` | Gemini voices: Aoede, Kore, Leda, Zephyr, Puck, Charon, Fenrir, Orus, or re-voiced with Fish Audio / MiniMax |
| **Live Duplex** | `gemini-live-duplex-1` (full-duplex: listens, watches the screen and talks at once) | ~40 Vietnamese voices loaded from Google, or re-voiced with Fish Audio / MiniMax |

### Character
- Any **VRM 0.x or 1.0** model.
- Motions in **VRM Animation (`.vrma`)** format.

## 🚀 Getting started

### Requirements
- Windows 10 or 11
- [Node.js](https://nodejs.org/) 20 or newer, and Git
- A free **Gemini API key** from [Google AI Studio](https://aistudio.google.com/) (the only required key)
- A `.vrm` character model, for example one made with [VRoid Studio](https://vroid.com/en/studio)

### Install and run

```powershell
git clone https://github.com/KinhLupNe/Ai-girlfriend.git lym-companion
cd lym-companion
npm install
npm run build
.\start.bat
```

### First launch
1. Open **Settings** from the ☰ menu (*Cài đặt…*).
2. Go to **Keys and AI services** (*Key và dịch vụ AI*) and paste your **Gemini key**.
3. Go to **Lym → Character** (*Nhân vật*) and pick your `.vrm` file.
4. Optional:
   - a **Fish Audio** or **MiniMax** key for her voice,
   - a **Groq** key for speech recognition,
   - the Opera extension for YouTube, Messenger and Zalo: load `browser-extension/` as an *unpacked* extension, then enable it under **Abilities → Tools**.

### Optional: more motions
Six CC0 motions ship with the app. For more, drop `.vrma` files into `data/dong-tac/` (the folder is git-ignored). Files placed under `data/dong-tac/dung-cho/` join the random idle motions automatically; other slots can be assigned in **Settings → Character → Motions** (*Động tác*). The free [VRoid motion pack](https://vroid.booth.pm/items/5512385) works well; its license does not allow redistribution, so keep it local.

## 🛠️ Development

| Task | Command |
|---|---|
| Run the app from source | `.\start.bat` |
| Rebuild the UI after editing `src/` or `*.html` | `npm run build` |
| Run all tests (offline, never touches `data/`) | `npm test` |
| Evaluate the persona with a real model (**uses Gemini quota**) | `npm run eval:persona -- --model gemini-3.1-flash-lite` |

```
electron/            main process: IPC, windows, services (LLM, TTS, STT, Live, memory, mood, persona, tools)
src/                 renderer (Vite): VRM stage, motion system, voice, chat, HUD, Settings, turn-flow window
browser-extension/   Opera extension for YouTube, Messenger and Zalo
public/animations/   bundled motions (idle loop + CC0 pack)
tests/               node:test suites (1,450+ tests)
docs/                roadmap, design docs, research and reports (Vietnamese)
```

The project roadmap, the "brain" architecture and every feature's design, plan and report live in [`docs/`](docs/ROADMAP.md) (in Vietnamese).

## 🔒 Privacy

- API keys, chat history, memories and logs stay in `data/` on your machine. The folder is git-ignored and never committed.
- Exported config files contain your API keys, so share them only with people you trust. They never contain memories or chats.
- Logs and the turn-flow window record lengths and kinds of actions, not message contents.

## 🙏 Acknowledgements

- [Project AIRI](https://github.com/moeru-ai/airi): the inspiration for this project, and a reference for natural motion.
- [`@pixiv/three-vrm`](https://github.com/pixiv/three-vrm) and [three.js](https://threejs.org/) for VRM rendering and animation.
- `idle_loop.vrma` from [pixiv/ChatVRM](https://github.com/pixiv/ChatVRM) (MIT, © 2023 pixiv Inc.).
- The bundled CC0 motions from the *VRMA animation pack* by へすい / rerofumi ([@rerofumi](https://x.com/rerofumi)).
- [Silero VAD](https://github.com/snakers4/silero-vad) for on-device voice activity detection.

## 📄 License

No license has been chosen for this repository yet. Bundled third-party assets keep their own licenses (see `public/animations/README.md` and `public/animations/cc0/README.md`).
