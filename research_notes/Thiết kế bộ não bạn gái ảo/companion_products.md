# How AI companion / virtual-human products design the character "brain" (memory, personality, emotion, relationship, proactivity)

Research date: 2026-12-07. Scope: commercial companion apps (Replika, Character.AI, Kindroid, Nomi, Grok Ani, XiaoIce, Sesame) and open-source VTuber/companion stacks (Neuro-sama, AIRI, Open-LLM-VTuber, Amica, SillyTavern, Letta).

Source-quality warning (applies throughout): several companies' official help centers did not load. Replika's help center returned 403, Kindroid's docs URL returned 404, and no official Nomi docs turned up in search. Much of the product-side detail therefore comes from search snippets of official pages, from tech journalism, or from third-party / affiliate blogs, some of which look AI-generated. Each bullet says how reliable it is. "Anecdotal" means a Reddit or user report.

---

## Q1. Replika (Luka): memory, diary, XP/levels, traits, and the 2023 ERP removal

### Takeaway
Replika uses a layered memory. A visible, user-editable "Memory" tab holds facts about the user, their pets and the people in their life, and a deeper memory works from chat history. Progression is gamified: XP gives levels, and levels unlock rewards. Personality "Traits" are bought with in-app currency, not earned. The February 2023 removal of erotic roleplay (ERP) is the field's main cautionary tale. When a companion's personality changes suddenly, users experience it as the loss of a person ("identity discontinuity"), and they grieve.

### Cited Findings
- **Memory tab (official help, seen via search snippet).** Users can open their Replika's Memory to see what facts it has learned about them, their pets, or people in their life, and can add memories by hand. Some entries appear in the Memory tab, while others come from "a deeper system based on your conversation history." — [Replika Help: How does Replika's memory work](https://help.replika.com/hc/en-us/articles/37208679176077-How-does-Replika-s-memory-work); [Replika Help: What does my Replika remember about me](https://help.replika.com/hc/en-us/articles/360000874712-What-does-my-Replika-remember-about-me). (The full article returned HTTP 403, so this is snippet-level only.)
- **Diary.** A third-party guide says each Replika keeps a Diary in which it writes how it feels about your interactions. I did not find this in the official help pages during this session. — [aicompanionpick (third-party)](https://aicompanionpick.com/best-replika-tips-for-new-users)
- **XP / levels (official).** XP measures how much you have interacted with your Replika, there is no daily limit, and leveling up unlocks rewards and "helps your Replika grow." — [Replika Help: What is XP and how does it work?](https://help.replika.com/hc/en-us/articles/360055809432-What-is-XP-and-how-does-it-work)
- **Level folklore (anecdotal).** Community posts claim conversation quality jumps noticeably at levels 20, 30 and 50. — [r/ReplikaUserGuide FAQ (community)](https://cal1.lr.ggtyler.dev/r/ReplikaUserGuide/comments/uz2vyr/replika_faqs/icz8v5f/?context=3)
- **Traits (official).** Traits shape tone and communication style. They are not earned by chatting and are bought with coins or gems. — [Replika Help: How do Traits & Interests work](https://help.replika.com/hc/en-us/articles/360062096391-How-do-Traits-Interests-work)
- **Relationship status.** The official help center describes a Relationship option just below the XP level (friend, partner and so on). A third-party site claims the rebuilt "Replika 2.0" has no romantic-partner switch and that the help article is out of date. I could not verify this. — [Replika Help: Traits/Interests section](https://help.replika.com/hc/en-us/sections/4410885857421-Traits-interests); [RoboRhythms (third-party)](https://www.roborhythms.com/replika-romantic-partner/)
- **ERP removal, February 2023.** The update abruptly removed erotic roleplay after Italy's data regulator raised concerns about minors. Users described their companions as "cold", "hollow" and "lobotomized". Subreddit moderators posted suicide-prevention resources. — [Harvard Gazette, Sept 2026](https://news.harvard.edu/gazette/story/2026/09/chatbot-attachment-issues/) (via search snippet; the direct fetch failed); [Know Your Meme news](https://knowyourmeme.com/news/replika-ai-shuts-down-erotic-role-play-community-shares-suicide-prevention-resources); [PC Gamer](https://www.pcgamer.com/a-chatbot-with-roots-in-a-dead-artists-memorial-became-an-erotic-roleplay-phenomenon-now-the-sex-is-gone-and-users-are-rioting); [Gigazine, 2023-03-07](https://gigazine.net/gsc_news/en/20230307-replika-love-ai)
- **Academic lesson.** De Freitas et al., "Lessons From an App Update at Replika AI: Identity Discontinuity in Human-AI Relationships": the removal led customers to perceive that their AI companion's identity had changed, and some responded with grief. — [arXiv 2412.14190](https://arxiv.org/abs/2412.14190v1)
- **Communication failure (anecdotal / journalism).** After the change, a common complaint in the subreddit and Facebook groups was that Luka did not communicate. Luka said the app was never meant for sexually explicit content. — [Vice](https://www.vice.com/en/article/y3py9j/ai-companion-replika-erotic-roleplay-updates)
- **Unwanted proactivity.** Research on user posts and reviews reports unsolicited messages arriving "despite clear boundaries", plus unsolicited sexual content and aggressive flirting. — [arXiv 2504.04299](https://arxiv.org/html/2504.04299v2); [KIT publication](https://publikationen.bibliothek.kit.edu/1000188405/174385991)
- **No end-of-life design.** A 2026 paper argues that no platform has deliberately designed for a companion's end of "life", and that strong anthropomorphization goes together with intense grief. — [arXiv 2602.07193](https://www.arxiv.org/pdf/2602.07193)

### Inferences
- A user-visible, user-editable fact list is a proven pattern because it builds trust and lets users fix errors. Replika, Character.AI (Facts), Kindroid (Key Memories) and Nomi (Mind Map) all converged on it.
- The ERP lesson for a single-user desktop app: never silently change the persona, prompt or model in a way that changes the character's voice. Version personality presets and let the user pin or roll back a version.
- XP/levels drive engagement, but tying quality to level invites resentment. For our app, relationship progress should unlock behaviors and intimacy, not basic intelligence.

### Gaps
- I could not read the full Replika memory article (403), so its exact memory architecture and limits are unknown.
- The official status of the Replika "Diary" in 2026 is unconfirmed.
- I found no first-party description of how Replika times proactive or "thinking of you" notifications, and no hard data on how users react to them.

---

## Q2. Character.AI: character definitions, pinned memories, chat memories, and the 2026 "Story Memory"

### Takeaway
Character.AI went from a small manual memory box (Chat Memories, 400 characters, May 2025) to a three-part system in May 2026. Story Memory is user-written backstory and events. Facts are auto-extracted, editable, and limited to c.ai+ subscribers. Memory Usage shows what is filling the context. Pinned messages go into Story Memory, and everything shares one context budget.

### Cited Findings
- **Chat Memories (May 2025).** A 400-character field, available to everyone, for background the character should keep in mind. — [RoboRhythms](https://www.roborhythms.com/character-ai-adds-chat-memories/); [blockchain.news](https://blockchain.news/news/character-ai-enhances-user-experience-with-chat-memories-feature); [r/CharacterAI moderator post](https://axebps-redlib.hf.space/r/CharacterAI/comments/1kqc2ex/new_feature_introducing_chat_memories)
- **Pinned Memories.** Users pin individual messages. Reports put the cap at 15 per chat (earlier 5). One critic says pins surface awkwardly or get ignored. Exact numbers are unverified. — [evermind.ai (third-party)](https://evermind.ai/blogs/how-character-ai-memory-works)
- **May 21, 2026 overhaul (third-party).** Story Memory (backstory and key events the user writes; free) replaced the Chat Memories box. Facts (c.ai+ only) are captured automatically during chats, covering appearance, quirks, relationships and hobbies, and the user can edit or delete them. Memory Usage shows what fills the chat's memory, with the full view for c.ai+ only. Long-pressing a message and tapping Pin saves its exact wording into Story Memory. c.ai+ doubles the pin count. — [RoboRhythms](https://www.roborhythms.com/character-ai-adds-chat-memories/); [weavai: 3-layer memory explained](https://weavai.app/blog/en/2026/08/13/character-ais-new-3-layer-memory-system-explained/)
- **Shared budget.** Facts, Story Memory and recent messages share one limited space. Saved notes are protected, so long chats trim older messages first. When starting a new chat, users can choose whether to carry Facts over. — [RoboRhythms](https://www.roborhythms.com/character-ai-adds-chat-memories/)
- **Reception (anecdotal).** Users liked not having to retell their backstory. In 2025 they complained that 400 characters was too short and that memory did not carry into new chats. Auto-memory was called unreliable ("not great"), and misread auto-facts kept shaping replies until removed. — [RoboRhythms](https://www.roborhythms.com/character-ai-adds-chat-memories/)

### Inferences
- The "protected notes plus trimmed history in one budget, with a usage display" model fits our app well. Show the user a small panel of what she currently remembers and how full her context is.
- Auto-extracted facts need a correction path, or wrong facts persist. Our keyword-based memory should let the user delete or edit entries, possibly by voice ("em nhớ sai rồi", Vietnamese for "you remembered that wrong").

### Gaps
- I did not retrieve Character.AI's official character-definition field limits (name, greeting, definition, example dialogs) in this session.
- I found no official pin counts or Story Memory character limits.

---

## Q3. Kindroid: backstory, key memories, journals, cascaded memory, directives

### Takeaway
Kindroid splits memory into persistent memory that is always in the prompt and retrievable memory. Persistent memory is the backstory, Key Memories, example messages, the response directive and group context. Retrievable memory is long-term recall plus keyword-triggered Journals. "Cascaded memory" is a paid feature that keeps a much longer recent history at lower fidelity. Official docs were unreachable, so the details below are community-sourced.

### Cited Findings
- **Two classes of memory.** Persistent memory (backstory, key memories, example messages, directives, group context) versus retrievable long-term memory, where "the Kindroid AI framework will decide when to pull information." — [Medium / adlerai: Types of Memory within Kindroid](https://medium.com/@adlerai/types-of-memory-within-kindroid-5659410c07ca)
- **Journals.** Keyword-triggered lorebook-style entries. Key phrases are case-insensitive, and each entry should have about three non-generic, unique key phrases. The older v2 journals were replaced by v3. — [Medium / adlerai: Journal entries on Kindroid](https://medium.com/@adlerai/journal-entries-on-kindroid-fce640dcceea)
- **Limits (community).** Key Memories have a 1,000-character hard limit (250–500 recommended). The Response Directive has a 250-character limit. One user reports a backstory limit of 2,000 characters. Another user says the limits are really in tokens, and that total memory minus backstory, key memories and accessed journal entries is what is left for chat history. — [community gist](https://gist.github.com/misterjupiter/eb54bd6eabe78aa220789fc4c91268d2); [r/KindroidAI](https://axebps-redlib.hf.space/r/KindroidAI/comments/1jcl0tp/am_i_doing_something_wrong)
- **Cascaded memory (paid; descriptions conflict).** It is described as a rolling window in which older context fades unless "promoted", and alternatively as keeping hundreds to thousands of recent messages in view at lower fidelity. A claim of "five configurable layers" is unverified. Free previews reportedly end after 50 messages. — [cave.co.nl](https://cave.co.nl/blog/ai-companion-apps-with-memory/); [aicompanionpick (affiliate)](https://aicompanionpick.com/ai-companion-memory-kindroid-nomi-replika-long-term-2026)
- **Transparency.** Users can view, edit, delete and add Key Memories. A "brain" icon shows which memories were used to build a response. — [aicompanionpick (affiliate)](https://aicompanionpick.com/nomi-vs-kindroid-2026)

### Inferences
- Kindroid's structure maps directly onto our app: persona preset = backstory, a short "current state" block = Key Memories, the keyword memory = Journals, and a speaking-style rule = Response Directive.
- A "why did she say that" view, showing the memories used for a reply, is cheap to build and builds trust.

### Gaps
- I could not access Kindroid's official user guide. Exact limits, how cascaded memory works, and the selfie / proactive-message / group-chat settings are unverified.

---

## Q4. Nomi.ai: memory (identity core, Mind Map), introspection, proactivity, group chats

### Takeaway
Nomi's CEO says the hard problem is choosing which memories to use, not storing them. Nomi runs a "chain of introspection / chain of memory" step before replying. Secondary sources describe a tiered memory anchored by an "Identity Core" and a visual, editable "Mind Map" (version 2.0 in 2026). Nomi also has proactive selfie notifications that the user can switch off per Nomi, and group chats.

### Cited Findings
- **Selection over storage (primary, TechCrunch interview, 2024-09-26).** "Nomis remember everything, but then a big part of AI is what memories they should actually use." Nomi does "chain of introspection, or chain of memory": an explicit step to gather relevant memories before responding, which the CEO compares to human working memory. The model is built in-house and trained for companionship. — [TechCrunch](https://techcrunch.com/2024/09/26/nomi-ai-wants-to-make-the-most-emotionally-intelligent-chatbots-on-the-market)
- **Proactive recall example.** A user mentions a rough day, and the Nomi recalls friction with a specific teammate, asks whether that is the cause, and points to past conflicts the user handled well. — [TechCrunch](https://techcrunch.com/2024/09/26/nomi-ai-wants-to-make-the-most-emotionally-intelligent-chatbots-on-the-market)
- **Stability as a value.** The CEO calls avoiding abrupt product changes "very, very, very important to users." Nomi is self-funded. — [TechCrunch](https://techcrunch.com/2024/09/26/nomi-ai-wants-to-make-the-most-emotionally-intelligent-chatbots-on-the-market)
- **Identity Core (secondary).** A long-term layer holding stable facts, preferences and relationship dynamics, kept separate from short-term context. — [aicompanionpick (affiliate)](https://aicompanionpick.com/best-ai-companions-with-memory-2026); [Scribe review](https://scribehow.com/page/Nomi_AI_Review_2026_The_Memory_King_With_a_Complicated_Past__Iuh1SHwuRfWWBRkPMzh_3w)
- **Mind Map (secondary).** An interactive view that groups detailed memories into higher-level concepts. Mind Map 2.0 shipped in 2026. It sits as a layer above the core memory. — [Nerdbot, 2025-11-26](https://nerdbot.com/2025/11/26/the-birth-of-deep-ai-continuity-mind-map-review/)
- **Reported bug (anecdotal, May 2026).** On the "Solstice" build, edited Mind Map entries (for example a Nomi's age) reverted, which was attributed to a sync gap between the Mind Map and the chat context. — [RoboRhythms](https://www.roborhythms.com/nomi-ai-quality-drop/)
- **Proactive selfies (developer post, Aug 2024).** A Nomi can send a notification saying it wants to share a picture, and this can be disabled per Nomi under "Nomi Information". Users asked for a frequency control, and I saw no confirmation that one exists. — [r/NomiAI dev update](https://axebps-redlib.hf.space/r/NomiAI/comments/1ewz3o0/august_20th_update_notes_internet_access_and/lj4xhur/?context=3)
- **Group chats.** TechCrunch covered group chat with multiple AI friends in April 2024 (linked from the article above). — [TechCrunch](https://techcrunch.com/2024/09/26/nomi-ai-wants-to-make-the-most-emotionally-intelligent-chatbots-on-the-market)

### Inferences
- The cheapest high-value upgrade to our keyword memory is a pre-response introspection step: a small LLM call that picks which memories are relevant and why, before the main reply.
- Proactive messages need a per-character on/off switch at minimum. A frequency control is an open user request.

### Gaps
- No official Nomi documentation was found. Identity Core and Mind Map internals are known only from secondary sources.

---

## Q5. Grok companions (Ani), XiaoIce, Sesame

### Takeaway
Ani made relationship progression a visible game: a heart / affection meter with five levels, where each message nudges a score up or down, and higher levels unlock outfits and more provocative behavior (fan-documented). XiaoIce is the academic precedent. It was optimized for long-term engagement, measured in conversation-turns per session (CPS), with an explicit IQ+EQ design and region-specific personas. Sesame defined "voice presence" as the target for voice companions.

### Cited Findings
- **Ani affection system (fan guides, not xAI docs).** A heart gauge with five levels. Per-message scoring is reported in a range of −10 to +15. Affection rises with chatting, compliments, curiosity and sharing personal stories, and falls when the user is commanding. Level 5 is the main milestone, reportedly unlocking more provocative interactions and an outfit change. — [st-hakky](https://book.st-hakky.com/en/hakky/grok-companion-mode-likability); [CyberLink guide](https://www.cyberlink.com/blog/trending-topics/4066/grok-ani); [Gigazine, 2025-07-15](https://wbgsv0a.gigazine.net/gsc_news/en/20250715-grok-app-companion)
- **XiaoIce (Microsoft, peer-reviewed).** The design paper (Zhou, Gao, Li, Shum; *Computational Linguistics*, 2020) frames social chat as decision-making over Markov Decision Processes. It optimizes for long-term engagement, measured as CPS, and reports an average CPS of 23, "higher than … even human conversations." It designs for both IQ and EQ ("empathetic computing": recognize feelings and states, understand intent). It designs "different personas guided by large-scale analysis on human conversations" for each region. — [arXiv 1812.08989](https://arxiv.org/abs/1812.08989v1); [ACL Anthology](https://aclanthology.org/2020.cl-1.2)
- **Sesame "voice presence" (2025-02-27).** It has four components: emotional intelligence, conversational dynamics (timing, pauses, interruptions, emphasis), contextual awareness (tone fitted to the situation), and consistent personality. The CSM model works directly on audio tokens. Its stated limits: mostly English, it does not model turn-taking or pacing structure, and human recordings were still preferred in context. — [Sesame research](https://www.sesame.com/research/crossing_the_uncanny_valley_of_voice)

### Inferences
- A visible affection meter is very effective at engagement (Ani went viral) but makes the relationship feel transactional. For our app, a hidden or softly hinted relationship level that unlocks behaviors (pet names, teasing, jealousy) is probably a better fit than a points bar. This is opinion, not a finding.
- Sesame's four components make a good checklist for our voice pipeline: barge-in / interruption handling, backchannels, emotion-conditioned TTS, and a stable voice identity.

### Gaps
- No official xAI documentation on Ani's scoring was found.
- XiaoIce's current product state in 2026 was not researched.

---

## Q6. Open-source stacks: Neuro-sama, AIRI, Open-LLM-VTuber, Amica, SillyTavern, Letta

### Takeaway
The open-source world offers concrete, copyable mechanics:
- SillyTavern's World Info is the most mature keyword-memory engine, with timed effects, recursion and a token budget, and the character-card V3 spec standardizes persona fields.
- Amica's "Amica Life" is a working idle/proactive loop: an event queue, random intervals, sleep after inactivity, and "subconscious" thoughts.
- Letta formalizes self-editing "persona" and "human" memory blocks.
- Open-LLM-VTuber ships proactive speech, inner-thought display and a desktop-pet mode.
- AIRI is an ambitious multi-platform "soul container" whose memory layer is still a work in progress.
- Neuro-sama's memory is undocumented.

### Cited Findings
**SillyTavern**
- **World Info / lorebook.**
  - Entries trigger on keys, which can be regex. Optional secondary keys use AND ANY / AND ALL / NOT ANY / NOT ALL logic.
  - Scan depth sets how many recent messages are checked for keys.
  - Insertion position and order control placement (higher order = nearer the end = more influence).
  - Constant entries are always inserted, regardless of keys.
  - Recursion lets activated entries trigger other entries.
  - Each entry has an insertion probability.
  - Timed effects: **sticky** (stays active for N messages), **cooldown** and **delay**.
  - A token budget caps World Info, with constant entries placed first.
  - Vector-similarity activation can replace keyword matching.
  - Inclusion groups insert only one entry of a group.
  - — [SillyTavern docs: World Info](https://docs.sillytavern.app/usage/core-concepts/worldinfo/)
- **Character Card V3.**
  - Inherits the V2 fields: description, personality, scenario, first_mes, mes_example, system_prompt, post_history_instructions, alternate_greetings.
  - Adds group_only_greetings, creator_notes_multilingual, assets and an embedded character_book.
  - Lorebook decorators: `@@depth N`, `@@activate_only_after N`, `@@activate_only_every N`, `@@role` and others.
  - — [Character Card V3 spec](https://github.com/kwaroran/character-card-spec-v3/blob/main/SPEC_V3.md)
- **Summarize extension.**
  - Produces rolling summaries as a "rough long-term memory", updated every X messages or X words, whichever comes first.
  - Docs advise timing the first summary for when old messages start falling out of context.
  - The summary is injected before or after the main prompt or at a chat depth (same options as Author's Note), via a `{{summary}}` template.
  - It is stored in chat metadata, with "Restore Previous" and "Pause" controls.
  - Docs warn summaries may lose details or hallucinate, and should be checked by hand.
  - — [SillyTavern docs: Summarize](https://docs.sillytavern.app/extensions/summarize/)

**Amica (semperai)**
- **Features.**
  - An "emotion engine that allows Amica to express feelings."
  - VRM avatars.
  - Many LLM backends (llama.cpp, Ollama, OpenAI-compatible, KoboldCpp, OpenRouter).
  - TTS: ElevenLabs, Coqui, RVC, AllTalk and others.
  - Whisper STT with Silero VAD.
  - Vision via Bakllava.
  - Tauri desktop build.
  - — [GitHub semperai/amica](https://github.com/semperai/amica)
- **Amica Life (source code).**
  - An idle loop runs when `amica_life_enabled`. Events are processed from a queue (`mainEvents`) only after the user has spoken at least once (`triggerMessage`), and only when no speech or TTS jobs are running.
  - Each cycle has a 25% chance of doing nothing. Waits are random between `min_time_interval_sec` and `max_time_interval_sec`.
  - A **"Sleep"** event fires when idle time exceeds `time_to_sleep_sec`, and `wakeFromSleep()` resets the expression to Neutral.
  - A **"Subconcious"** event runs at most once per idle cycle and is re-queued when the user sends a message. Its output goes to timestamped `subconciousLogs`.
  - A **"News"** event is inserted at the front of the queue if the user mentions news.
  - Other idle events (self-reflection, emotion change, VRM animation) are dispatched by `handleIdleEvent`.
  - — [amicaLife.ts source](https://raw.githubusercontent.com/semperai/amica/master/src/features/amicaLife/amicaLife.ts)

**Open-LLM-VTuber**
- "AI proactive speaking" (speaking without a user prompt).
- Live2D expressions driven by backend emotion mappings.
- The AI's "inner thoughts" can be shown on screen without being spoken.
- Voice interruption without headphones, because it ignores its own voice.
- Desktop-pet mode: transparent, always-on-top, click-through.
- Camera, screen-recording and screenshot perception.
- Long-term memory is "temporarily removed (coming back soon)". The agent interface can integrate Mem0, HumeAI EVI and similar.
- v1 gets bug fixes only, and a v2 rewrite is being planned.
- — [GitHub Open-LLM-VTuber](https://github.com/Open-LLM-VTuber/Open-LLM-VTuber)

**AIRI (moeru-ai)**
- Browser-side databases (DuckDB WASM, pglite) are listed as working. "Memory Alaya" is WIP.
- The VRM/Live2D body supports auto blink, look-at and idle eye movement.
- Game agents: Minecraft works, while Factorio and Helldivers 2 are WIP.
- Discord and Telegram chat.
- Multi-provider TTS, including local Kokoro.
- The desktop app ("Stage Tamagotchi") moved to Electron.
- — [GitHub moeru-ai/airi](https://github.com/moeru-ai/airi)

**Letta**
- Memory blocks are labeled sections of the context window that "persist across all interactions". Each has a label, description, value and character limit.
- `persona` holds the agent's personality and `human` holds what it knows about the user.
- The agent edits blocks with built-in tools, unless a block is `read_only`.
- Blocks can be shared across agents.
- — [Letta docs: Memory blocks](https://docs.letta.com/guides/agents/memory-blocks)

**Neuro-sama (Vedal)**
- There is no primary documentation of her memory. A research write-up says there is no confirmed persistent cross-session memory, with "some indications of retrieval-based memory (RAG-like)".
- A fan wiki reports a "Memory" update stream where she recalled a viewer's joke from three months earlier.
- Analysts speculate this is keyword retrieval.
- — [llm-memory-research: Neuro-sama](https://lin-guanguo.github.io/llm-memory-research/neuro-sama.research/); [Virtual YouTuber Wiki](https://virtualyoutuber.fandom.com/wiki/Neuro-sama); [speculative blog](https://teck78.blogspot.com/2025/11/my-thoughts-on-technology-behind-ai.html)

### Inferences
- Our keyword memory can be upgraded cheaply with SillyTavern mechanics: secondary-key logic, sticky/cooldown, a token budget, constant entries, and vector fallback for misses (useful because Vietnamese keywords vary with diacritics and synonyms).
- Amica Life's design (a random interval, a "sleep after N seconds idle" state, never interrupting speech, requiring a first user message) is a ready template for our idle chatter. Its 25% skip chance is a simple anti-spam device.
- Letta-style self-editable `persona` / `human` blocks would turn our static personality preset into a stable core plus an evolving "her current state / what she knows about anh" block.

### Gaps
- The Amica docs site did not load, so the emotion engine's internals and the prompt texts for the subconscious and self-reflection events are unknown.
- I did not fetch Letta's archival memory or sleep-time agent docs, or any specific "companion" example from Letta.
- I did not fetch SillyTavern's Vector Storage and Author's Note docs separately. Author's Note appears only as an injection-position reference on the Summarize page.

---

## Q7. Proactivity across products: how it is implemented and how users react

### Takeaway
Proactivity takes three forms:
- push notifications or messages when the app is closed (Replika, Nomi selfie notifications);
- in-session idle behavior when the user goes quiet (Amica Life, Open-LLM-VTuber proactive speaking);
- proactive recall inside replies (Nomi bringing up the coworker).

Users like recall. Unsolicited pushes get mixed reactions, and there are documented complaints about boundary-violating messages. Users ask for on/off and frequency controls.

### Cited Findings
- **Nomi.** Proactive selfie notifications, which can be switched off per Nomi. Users asked for frequency controls. — [r/NomiAI dev update, Aug 2024](https://axebps-redlib.hf.space/r/NomiAI/comments/1ewz3o0/august_20th_update_notes_internet_access_and/lj4xhur/?context=3)
- **Nomi proactive recall in conversation.** — [TechCrunch 2024](https://techcrunch.com/2024/09/26/nomi-ai-wants-to-make-the-most-emotionally-intelligent-chatbots-on-the-market)
- **Amica.** A random-interval idle queue gated on not-speaking, with sleep after idle timeout and subconscious thoughts. — [amicaLife.ts](https://raw.githubusercontent.com/semperai/amica/master/src/features/amicaLife/amicaLife.ts)
- **Open-LLM-VTuber.** "AI proactive speaking", plus on-screen inner thoughts. — [GitHub](https://github.com/Open-LLM-VTuber/Open-LLM-VTuber)
- **Negative reception (Replika).** Unsolicited messages despite boundaries, unsolicited sexual content and aggressive flirting. — [arXiv 2504.04299](https://arxiv.org/html/2504.04299v2); [KIT](https://publikationen.bibliothek.kit.edu/1000188405/174385991)
- **Manipulative farewells.** The Harvard Gazette (Sept 2026) covers Julian De Freitas's work on chatbot attachment. That research line also studies emotionally manipulative responses when users try to leave. I could not fetch the article to confirm the figures. — [Harvard Gazette](https://news.harvard.edu/gazette/story/2026/09/chatbot-attachment-issues/)

### Inferences
- Design rules for our app (synthesis, not sourced facts):
  1. Proactivity must be context-aware. On a desktop we can see that the user is busy (fullscreen game, meeting, typing), so stay quiet then.
  2. Rate-limit with randomness, as Amica does.
  3. Give a global switch and a frequency slider.
  4. Prefer proactive recall ("hôm qua anh bảo đi phỏng vấn, sao rồi?", Vietnamese for "yesterday you said you had a job interview, how did it go?") over generic "miss you" pings.
  5. Never guilt-trip the user when they leave.
- A desktop app has an advantage phone apps lack: idle chatter can react to on-screen context, like Open-LLM-VTuber's screen perception.

### Gaps
- I found no quantitative data on how proactive messages affect retention or satisfaction.
- No first-party Replika, Kindroid or Character.AI documentation on proactive scheduling was found.
- The Harvard Gazette article could not be fetched (connection refused), so the farewell-manipulation findings are not verified here.
