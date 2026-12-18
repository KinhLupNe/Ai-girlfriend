<p align="center">
  <img width="320" src="docs/images/readme/companion.jpg" alt="Lym standing on the desktop with a speech bubble">
</p>

<h1 align="center">Yuiism</h1>

<p align="center">The journey of bringing a virtual girl to life: a 3D desktop companion who lives on your screen, talks with you in Vietnamese, remembers you, and moves like she's alive.</p>

<p align="center">
  [<a href="#getting-started">Get started</a>] [<a href="docs/ROADMAP.md">Roadmap (Tiếng Việt)</a>] [<a href="docs/bo-nao/README.md">Brain architecture (Tiếng Việt)</a>]
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-0078D6?style=flat&logo=windows&logoColor=white&colorA=080f12">
  <img alt="Electron" src="https://img.shields.io/badge/Electron-45-47848F?style=flat&logo=electron&logoColor=white&colorA=080f12">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-VRM-1fa669?style=flat&logo=threedotjs&logoColor=white&colorA=080f12">
  <img alt="Gemini" src="https://img.shields.io/badge/runs%20on-Gemini%20free%20tier-8E75B2?style=flat&logo=googlegemini&logoColor=white&colorA=080f12">
  <img alt="Tests" src="https://img.shields.io/badge/tests-1450%2B%20passing-1fa669?style=flat&colorA=080f12">
</p>

> Heavily inspired by **Yui (ユイ)** from *Sword Art Online*, and built in the spirit of [Project AIRI](https://github.com/moeru-ai/airi)

> [!NOTE]
> The character speaks **Vietnamese**. Her personality, voice and the app UI are all Vietnamese: she calls herself *em* and calls you *anh*. Her default name is **Lym**, and you can rename her in Settings.

> [!TIP]
> The only thing you need to start is a **free Gemini API key** from [Google AI Studio](https://aistudio.google.com/). The whole brain is designed around the free tier's limits.

> [!WARNING]
> Exported config files contain your API keys. Share them only with people you trust.

In *Sword Art Online*, Yui begins as a program, a mental-health counseling AI inside a game, and ends up as Kirito and Asuna's daughter: someone who remembers, cares, and is loved back. I have always loved that character. **Yuiism** is my attempt to make that story real, one piece at a time.

Have you ever wanted a companion who actually stays with you on your desktop? Not a chat tab you open and close, but someone who stands next to your windows, notices when you come back, asks how your day went, and remembers what you told her last week.

Chatting with an LLM in character is easy today. Making it feel like *someone* is harder: she needs a voice that doesn't lag, a memory that doesn't forget you between sessions, a mood that carries over, and a body that doesn't stand there like a plank of wood.

**Yuiism** is that companion: a VRM character in a transparent, always-on-top window, with a two-way voice, a layered memory, a stable personality, eyes on your screen, and a body that keeps moving on its own.

## What's So Special About This Project?

- **One chat call per reply.** The free Gemini tier allows about 500 chat calls a day, so everything else runs on cheaper side models: memory extraction, summaries, and a fast *decision* model (`gemini-decision-1`) that reads your line in parallel and decides whether she needs a tool, should look at your screen, or was asked to dance.
- **A brain built from research.** Memory, mood, persona and the "many listeners" logic follow a nine-block architecture distilled from work such as Generative Agents, Letta, Mem0, PersonaOS and ConfAIde. The design notes live in [`docs/bo-nao/`](docs/bo-nao/README.md).
- **She never stands still.** A motion-captured idle loop, random idle motions every 5–10 seconds, reactions to what you say, glances around the room, a listening pose when you talk, and subtle head motion while she speaks.
- **Her body follows the conversation.** The same emotion and situation labels the brain already produces pick her motions, so moving her costs zero extra model calls.
- **Safety first.** Every PowerShell command needs your confirmation, private stories never leak to other listeners, and a small safety pack nudges you to sleep, rest your eyes, and shows verified hotlines when someone is in crisis.

## Current Progress & Roadmap

Capable of

- [x] Brain
  - [x] Streamed replies, one chat call per reply
  - [x] Memory
    - [x] Recent turns, rolling summaries, a profile of you, an event diary
    - [x] Her own memories: promises, nicknames, opinions, stories about herself
    - [x] Background fact extraction (add / update / delete, pinned facts never lost)
    - [ ] Semantic search over memories (embeddings)
  - [x] Mood, closeness and relationship (sulking, making up, anniversaries)
  - [x] Stable persona core with boundaries
  - [x] Proactive: starts conversations when you're free, stays quiet when you're busy
  - [x] Reflects on your relationship and proposes insights for you to approve
  - [x] Decides before speaking (tools, screen, motions)
  - [x] Many listeners: talks to your family with the right forms of address
    - [ ] Separate memories per person
  - [ ] More natural voice: Q&A bank about herself, dialogue samples from Vietnamese films and novels (WIP)
- [x] Ears
  - [x] Speech-to-text with a fallback provider
  - [x] On-device voice activity detection (Silero VAD)
  - [x] Push-to-talk and a global mic hotkey
  - [x] Barge-in: talk over her and she stops
  - [x] Ignores music and videos playing on your PC
- [x] Mouth
  - [x] Multi-provider voice (Fish Audio, MiniMax) with automatic fallback
  - [x] Cloned voices, per-character voices
  - [x] Pronunciation dictionary for English and technical words
  - [x] Gemini Live (real-time voice)
  - [x] Gemini Live Duplex (listens, watches and talks at the same time)
  - [ ] Expressive tags (sighs, laughs, pauses) with MiniMax 2.8
  - [ ] Singing
- [x] Eyes
  - [x] Watch a screen or window you pick
  - [x] Looks only when you talk about what's on screen
  - [x] Cheers you on while you play
  - [ ] Webcam
- [x] Hands
  - [x] Media control, web search and page reading
  - [x] PowerShell with confirmation
  - [x] YouTube, Messenger and Zalo through an Opera extension
  - [ ] MCP servers as tool sources
  - [ ] Discord voice chat
  - [ ] Play Minecraft
- [x] Body
  - [x] VRM 0.x and 1.0 support
  - [x] VRM model animations
    - [x] Motion-captured idle loop
    - [x] Random idle motions when you're not talking
    - [x] Reactions and on-request performances (`.vrma` motion slots)
    - [x] Auto blink (paused during smiles)
    - [x] Auto look at, idle glances
    - [x] Listening pose
    - [x] Capped lip-sync and subtle head motion while talking
  - [ ] Phoneme-based lip-sync
  - [ ] Dancing to the music playing on your PC
- [x] App
  - [x] Settings grouped by purpose, with synonym-aware search
  - [x] Export / import your whole setup in one file (keys and personality, never memories)
  - [x] Turn-flow window to debug every step of a reply
  - [ ] Installer for the latest version
  - [ ] Android

<a id="getting-started"></a>

## Getting Started

You need Windows 10 or 11, [Node.js](https://nodejs.org/) 20+, Git, a free Gemini key, and a `.vrm` model (for example one made with [VRoid Studio](https://vroid.com/en/studio)).

```powershell
git clone https://github.com/KinhLupNe/Ai-girlfriend.git yuiism
cd yuiism
npm install
npm run build
.\start.bat
```

Then open **☰ → Cài đặt… (Settings)**:

1. **Key và dịch vụ AI** (Keys and AI services): paste your Gemini key.
2. **Nhân vật** (Character): pick your `.vrm` file.
3. Optional: a Fish Audio or MiniMax key for her voice, a Groq key for speech recognition, and the Opera extension (`browser-extension/`, loaded unpacked) for YouTube, Messenger and Zalo.

> [!TIP]
> Want more motions? Drop `.vrma` files into `data/dong-tac/`. Files under `data/dong-tac/dung-cho/` join her random idle motions automatically, and every motion slot can be reassigned in **Nhân vật → Động tác**. The free [VRoid motion pack](https://vroid.booth.pm/items/5512385) works well, but its license forbids redistribution, so keep it local.

## Development

| Task | Command |
|---|---|
| Run from source | `.\start.bat` |
| Rebuild the UI after editing `src/` or `*.html` | `npm run build` |
| Run all tests (offline, never touch `data/`) | `npm test` |
| Evaluate the persona against a real model (**uses quota**) | `npm run eval:persona -- --model gemini-3.1-flash-lite` |

```
electron/            main process: IPC, windows and services (LLM, TTS, STT, Live, memory, mood, persona, tools)
src/                 renderer (Vite): VRM stage, motion system, voice, chat, HUD, Settings, turn-flow window
browser-extension/   Opera extension for YouTube, Messenger and Zalo
public/animations/   bundled motions (idle loop + CC0 pack)
tests/               node:test suites
docs/                roadmap, brain architecture, research, designs and reports (Vietnamese)
```

The workflow (design → plan → tests first → review → report) is described in [`CLAUDE.md`](CLAUDE.md).

## Support of LLM API Providers

- [x] [Google Gemini](https://ai.google.dev/) (recommended, several keys with automatic rotation)
- [x] [OpenRouter](https://openrouter.ai/)
- [x] [OpenAI](https://platform.openai.com/)
- [x] Any OpenAI-compatible URL (local servers included)

Side models: `gemini-3.1-flash-lite` → `gemma-4-26b-a4b-it` → `gemma-4-31b-it` for memory and summaries, and `gemini-decision-1` for deciding before speaking.

## Support of Speech Providers

Speech-to-text

- [x] [Google Gemini](https://ai.google.dev/)
- [x] [Groq Whisper](https://groq.com/)
- [x] [OpenAI Whisper](https://platform.openai.com/docs/guides/speech-to-text)
- [x] Any Whisper-compatible server
- [x] Web Speech API (no key)

Text-to-speech

- [x] [Fish Audio](https://fish.audio/): `s3-pro-free`, `s3-pro`, `drama-3`, `s2.1-pro`, any voice ID or cloned voice, directions like `[sigh]` and `<whisper>…</whisper>`
- [x] [MiniMax](https://www.minimax.io/): `speech-2.6-turbo`, `speech-2.8-turbo`, `speech-2.6-hd`, `speech-02-hd`, `speech-02-turbo`, any voice ID or cloned voice

Real-time voice

- [x] Gemini Live: `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-live-1`, with voices Aoede, Kore, Leda, Zephyr, Puck, Charon, Fenrir and Orus
- [x] Gemini Live Duplex: `gemini-live-duplex-1`, with about 40 Vietnamese voices
- [x] Re-voice Live and Duplex with Fish Audio or MiniMax

## Acknowledgements

- **Yui** from *Sword Art Online* by Reki Kawahara: the character who inspired this project. Yuiism is a personal fan project; it is not affiliated with or endorsed by the authors or publishers of *Sword Art Online*, and it ships no assets from it.
- [Project AIRI](https://github.com/moeru-ai/airi): the model for how this project is built, and the reference for natural VRM motion.
- [`@pixiv/three-vrm`](https://github.com/pixiv/three-vrm) and [three.js](https://threejs.org/).
- `idle_loop.vrma` from [pixiv/ChatVRM](https://github.com/pixiv/ChatVRM) (MIT, © 2023 pixiv Inc.).
- CC0 motions from the *VRMA animation pack* by へすい / rerofumi ([@rerofumi](https://x.com/rerofumi)).
- [Silero VAD](https://github.com/snakers4/silero-vad).

## License

No license has been chosen for this repository yet. Bundled third-party assets keep their own licenses (see `public/animations/`).
