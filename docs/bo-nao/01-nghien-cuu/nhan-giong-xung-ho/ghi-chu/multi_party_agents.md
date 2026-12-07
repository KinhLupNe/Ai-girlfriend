# Multi-party conversational agents and agents that talk to a third party on the user's behalf

Scenario: a Vietnamese AI girlfriend companion (desktop, voice in and out, cloud LLM Gemini Flash-Lite). The owner is on a speakerphone call with his mother next to the PC and says "nói chuyện với mẹ anh nhé". The companion must change who it is addressing, speak to the mother appropriately, hand the conversation back, and keep facts about the mother separate from facts about the owner.

Evidence-quality tags used below: **[PR]** peer-reviewed (ACL/EMNLP/IWSDS/PETS/Science Robotics/CHI), **[arXiv]** preprint, not yet peer-reviewed, **[Vendor]** product docs or company blog, **[Press]** journalism or secondary write-ups, **[Docs]** open-source project docs/README.

---

## 1. Multi-party conversation (MPC) research for LLM agents: addressee recognition, speaker/role tracking, turn-taking, "who am I talking to now"

### Takeaway
Addressee recognition is still the weakest MPC skill for LLMs. GPT-4o was barely above chance on a triadic spoken corpus. LLMs rely on explicit speaker labels and conversation structure, and they react much more to explicit addressing ("Lym, nói với mẹ…") than to implicit addressing. The working pattern in 2025–2026 systems is: give the LLM a transcript with speaker labels, plus an explicit role or state, and let it decide speak or stay silent. Do not expect it to infer the addressee from raw text alone.

### Cited Findings
**Classic MPC benchmarks (pre-LLM, encoder models)**
- MPC data is modelled as a sequence of (speaker, utterance, addressee) triples. The standard benchmark is Ubuntu IRC, with tasks for addressee recognition, speaker identification and response selection (MPC-BERT, ACL 2021) [PR] — [MPC-BERT](https://arxiv.org/pdf/2106.01541)
- Hu et al. (2019) released an Ubuntu IRC benchmark with speaker *and* addressee labels on every utterance. MADNet was the SOTA on both Ubuntu IRC benchmarks until SS-MPC (2025) beat it [arXiv] — [SS-MPC](https://arxiv.org/pdf/2502.16920)
- GIFT (Gu et al., 2023) adds graph-induced attention scalars to inject reply-to structure into fine-tuning for MPC tasks [PR, ACL 2023] — [GIFT](https://arxiv.org/pdf/2305.09360)

**LLMs on MPC**
- "Is ChatGPT a Good Multi-Party Conversation Solver?" (Findings of EMNLP 2023) tested zero-shot performance on 5 MPC tasks over 3 datasets. ChatGPT was poor on several tasks, and GPT-4 was "promising". The authors improved results by adding speaker and addressee structure to the prompt ("MPC Structure Incorporation"). They name decoding information flow and stylistically consistent responses as open challenges [PR] — [Tan, Gu, Ling 2023](https://arxiv.org/abs/2310.16301)
- "Do LLMs suffer from Multi-Party Hangover?" (EMNLP 2024) built diagnostic sub-datasets from an open online MPC corpus. Response selection depends mostly on text content. Addressee recognition depends on capturing conversation *structure*, and it was more sensitive to prompt wording (verbose prompts generally did better) [PR] — [Penzo et al., EMNLP 2024](https://aclanthology.org/2024.emnlp-main.628/); prompt-verbosity detail from search summary of [alphaXiv page](https://www.alphaxiv.org/abs/2409.18602)
- Inoue, Lala, Elmers, Ochi, Kawahara (IWSDS 2025) built an LLM addressee-recognition benchmark on TEIDAN, a Japanese corpus of 30 triadic discussion sessions from 10 triads. GPT-4o scored 80.9%, only marginally above the chance level of 80.6%. It tended to answer "O" (not addressed to anyone specific), so it often failed to detect utterances directed at one person [PR] — [arXiv 2501.16643](https://arxiv.org/abs/2501.16643v2); [IWSDS poster](https://inokoj.github.io/slide/IWSDS2025_KI_Poster_Multiparty.pdf). Caveat: the v1 table and the poster differ on counts for the addressed cases (9/4 vs 9/14 correct/incorrect), so check v2 before quoting exact counts.
- Mori, Inoue, Lala, Kawahara (July 2026) argue that address is graded, not discrete. Continuous "address levels" built from multiple annotators fit the data better than one-hot labels. Address is linked to turn-taking and to listener behaviour (gaze, backchannels). The paper reports no LLM experiments [arXiv] — [arXiv 2607.15648](https://arxiv.org/abs/2607.15648)

**When to speak / turn-taking with several humans (2025–2026)**
- Duplex-MPE (Sep–Nov 2026) is a benchmark with 2,000 scenarios: 3–4 humans plus one assistant, continuous audio, no transcripts or turn boundaries. Every request appears with both explicit and implicit addressing. It scores four things: starting a response, answer accuracy, staying silent when appropriate, and stopping once a human resolves the request. MiniCPM-o 4.5 led on 3 of 4. Other speech models often spoke but were inaccurate or failed to stay silent. The transcript-based Gemini 3.1 Pro reference responded **64.3 percentage points more often to explicit than implicit requests** [arXiv] — [Duplex-MPE](https://arxiv.org/abs/2609.31948)
- ModeratorLM (Amazon AGI / IIT Kharagpur, June 2026) is a role-conditioned multi-party voice agent on Qwen3-4B. For each 0.5–3 s audio chunk it either emits a control token plus a response (take the floor) or nothing. Addressing is handled implicitly by the LLM from **a speaker-labelled transcript + context + assigned role**. There is no separate addressee module. Precision/recall on real meetings (NOTSOFAR-1) went from 0.58/0.33 (no-role baseline) to 0.77/0.51 (role-conditioned) and 0.81/0.74 (with chain-of-thought "Think" variant). **Removing the transcript collapsed performance (precision 0.42, recall 0.14).** Using real ASR output (6.7% WER) degraded results only slightly. Training data is mostly synthetic [arXiv] — [Adaptive Turn-Taking for Real-time Multi-Party Voice Agents](https://arxiv.org/html/2606.13544v2)
- When2Speak (2026) is a dataset where an LLM agent in a synthetic multi-party chat emits a silent token or an intervention. 86.2% of the agent's speak turns (n=25,621) happen without the agent being explicitly addressed [arXiv] — [When2Speak](https://arxiv.org/html/2605.05626)
- Inner Thoughts (CHI 2025): a proactive agent generates thoughts in parallel and speaks only when the "intrinsic motivation" score of the latest thoughts is high enough [PR] — [Proactive Conversational Agents with Inner Thoughts](https://dl.acm.org/doi/full/10.1145/3706598.3713760)
- A Frontiers in AI paper (2025) has multi-agent LLM discussion (murder-mystery game) use turn-taking systematics. Each agent chooses speak or listen, and the agent with the highest value takes the floor [PR] — [Frontiers 2025](https://www.frontiersin.org/journals/artificial-intelligence/articles/10.3389/frai.2025.1582287/full)

### Inferences
- For this app, **do not ask Gemini Flash-Lite to infer the addressee from raw text.** The evidence (GPT-4o near chance on implicit addressing, Gemini 3.1 Pro heavily biased to explicit requests, ModeratorLM collapsing without transcripts) says the system should keep an explicit `current_addressee` / `mode` state and feed the LLM a speaker-labelled transcript, e.g. `[Anh (owner)]: …`, `[Mẹ anh (qua loa điện thoại)]: …`.
- The owner's command "nói chuyện với mẹ anh nhé" is an explicit hand-over. A deterministic trigger (keyword or intent classifier → set `addressee=mother`, `mode=third_party_call`) is more reliable than letting the LLM decide each turn. Use the LLM mainly for wording, and optionally to propose a state change ("có vẻ anh muốn nói lại với mẹ") that code confirms.
- Speak-or-stay-silent matters. In call mode, the mother and son will also talk to each other, and the companion should not reply to every utterance. A cheap pattern is a "SILENT" output token the LLM may emit (as in When2Speak/ModeratorLM), plus rules (e.g. reply when the mother addresses the companion by name or the owner hands over).
- Address is graded and multimodal (gaze, backchannels). A voice-only desktop app has no gaze, which is one more reason to rely on explicit verbal cues and state.

### Gaps
- No benchmark found that tests an agent being *handed* to a remote third party on a phone line (speakerphone audio relayed through a room microphone). Duplex-MPE and ModeratorLM assume co-present speakers.
- No Vietnamese MPC/addressee dataset found. I found no work on Vietnamese pronoun/kinship address (anh/em/con/bác/mẹ) as an addressee cue, although these pronouns are probably strong cues.
- MPDD (Chinese multi-party dialogue) and Friends-based corpora (EmoryNLP, MELD) were not checked in detail in this pass. I did not confirm which datasets Tan et al. 2023 used.

---

## 2. Social robots and home assistants in multi-user households: identifying family members, per-person profiles, privacy of non-consenting third parties

### Takeaway
Commercial assistants solve "who is speaking" with **opt-in voice enrolment per person**. Unenrolled voices are treated as **guests and get no personal data**. Robot studies show that a device which orients to and alternates between family members encourages more human-to-human interaction. Privacy research finds that bystanders (visitors, domestic workers, relatives) are rarely considered in current protections.

### Cited Findings
- **Google Voice Match**: up to 6 people per home can link their voice. If the voice doesn't match, the device treats the query as a guest query and gives no personal results. Each Google Account has one Voice Match profile [Vendor] — [Google Nest Help: Voice Match and media on shared devices](https://support.google.com/googlehome/answer/7342711); [Set up Voice Match](https://support.google.com/googlehome/answer/7320960)
- **Amazon Alexa Voice ID**: recognises individual household members, addresses them by name and personalises responses. It builds a cloud acoustic model from the user's recordings. Skills receive a `personId` only when a voice is recognised. If the user opted out or the voice is unrecognised, no personId is sent, so skills must handle an anonymous speaker [Vendor] — [Alexa developer blog: Recognize voices and personalize your skill](https://developer.amazon.com/en-US/blogs/alexa/post/1ad16e9b-4f52-4e68-9187-ec2e93faae55/recognize-voices-and-personalize-your-skill); [TechCrunch](https://techcrunch.com/?p=1887229) [Press]
- **Jibo / families (MIT Media Lab)**: in "speed dating" sessions where families used Jibo, Alexa and Google Home in a group, participants showed more reciprocal behaviour with the social robot and talked more with each other around it. The authors link this to contingent motion: the robot turns toward whoever calls it [PR] — [Speed Dating with VUIs (PMC)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8819708/); [HRI 2021 small-group behavioural analysis](https://robots.media.mit.edu/wp-content/uploads/sites/7/2021/04/HRI_2021_Behvioral_Analysis_Accessible.pdf)
- **Jibo as conversation catalyst (Science Robotics 2024)**: in a long-term in-home parent–child co-reading study, conversation quality for non-native-English-speaking parents benefited most when the robot switched between behaviours [PR] — [Science Robotics adk3307](https://www.science.org/doi/10.1126/scirobotics.adk3307); [TechXplore summary](https://techxplore.com/news/2025-04-conversation-catalysts-english-robots-parent.html)
- A long-term HRI review separates **dyadic, triadic and family** interaction (one robot, several household members) as distinct categories [PR] — [Yale ScazLab long-term HRI review](https://scazlab.yale.edu/sites/default/files/files/Long_term_HRI_camera_ready.pdf)
- **ElliQ**: the published work focuses on single older adults and loneliness. No multi-user or family-member recognition findings were found [PR/Vendor] — [ElliQ progress and lessons (ResearchGate)](https://www.researchgate.net/publication/378795539_ElliQ_an_AI-Driven_Social_Robot_to_Alleviate_Loneliness_Progress_and_Lessons_Learned)
- **Bystander / incidental-user privacy**:
  - PETS 2021: owners and "incidental users" (guests, family) have real tensions. The authors propose owner–bystander dialogue to negotiate accommodations (21 focus-group participants, survey n=386) [PR] — [Incidental users, PETS 2021](https://users.ece.cmu.edu/~lbauer/papers/2021/popets2021-incidental-users.pdf)
  - Survey of 163 smart-home owners: 47.8% shared at least one device with someone who did not live with them [PR] — [PETS 2022](https://www.petsymposium.org/popets/2022/popets-2022-0064.pdf)
  - A vignette survey (reported n=761) found smart-speaker data sharing less acceptable than camera or lock data. Owner and bystander judgements did not differ statistically, but the two groups preferred different protections. Sample size comes from a search snippet, so verify [PR] — [NSF PAR record](https://par.nsf.gov/servlets/purl/10608304)
  - A review notes that current smart-home privacy protections rarely consider bystanders [PR] — [LMU, Windl et al. 2022](https://www.medien.ifi.lmu.de/pubdb/publications/pub/windl2022theskewed/windl2022theskewed.pdf)

### Inferences
- Apply the "guest by default" pattern: in call mode, treat any voice that isn't the enrolled owner as a *guest/third party*. The companion should never volunteer the owner's private memories (relationship details, intimate conversations, health) to the mother. A per-person **disclosure policy** ("what may be said to whom") is as important as per-person memory.
- Voice verification of the owner is feasible on-device (enrol once, cosine-match an embedding per utterance). The mother's voice comes through a phone loudspeaker (narrowband, codec-compressed), so it will rarely match the owner's embedding. That helps separate the two, but the same channel effect makes long-term "recognise mom next time" voiceprints unreliable. Inference only, not measured here.
- Turning toward the addressee in the Jibo studies maps onto the avatar: show a visible cue of who the companion is addressing (e.g. a "📞 đang nói với mẹ anh" badge, or the avatar looking toward the phone) so both humans can see the mode switch.
- The mother is a non-consenting third party. At minimum the app should tell her it is an AI and should not persist her personal data without the owner choosing to (see section 3).

### Gaps
- No evidence found that Jibo or ElliQ did per-family-member recognition or per-person memory in published studies.
- Did not verify current (late-2026) Alexa+ or Gemini-for-Home multi-user behaviour. Docs cited are the long-standing Voice ID / Voice Match pages.

---

## 3. Agents that speak on a user's behalf to another person (Google Duplex, call assistants): disclosure, consent, handoff

### Takeaway
The industry norm, after early backlash, is to **disclose at the start of every call** that the speaker is an automated system and on whose behalf it is calling, to **disclose recording**, and to let the other party **decline or opt out**. Regulation is now formalising AI disclosure for chatbots (EU AI Act Art. 50 from Aug 2026; California SB 243 for companion chatbots from Jan 2026). Explicit hand-back mechanics are under-documented publicly.

### Cited Findings
- **Duplex history**: the 2018 demo did not clearly say it was an AI, which drew criticism and concerns about two-party-consent recording laws. Google then said Duplex would explicitly identify itself [Press] — [TechCrunch: A closer look at Google Duplex](https://techcrunch.com/?p=1663784); [GSMArena](https://m.gsmarena.com/google_says_duplex_ai_calling_system_will_explicitly_tell_callee_theyre_talking_to_bot-news-31001.php)
- Early deployment wording was along the lines of "I'm Google's automated booking service, so I'll record the call". Per CDT, the callee could decline a recorded call and businesses could opt out entirely [Press/NGO] — [CBC](https://www.cbc.ca/news/science/google-prepping-its-duplex-bot-for-a-summer-rollout-1.4726013); [CDT](https://cdt.org/?p=13328)
- **Duplex in Gemini (Google Research blog, 20 Nov 2026)**: "Tasks in Gemini" calls businesses for users. Every call opens by identifying the caller as "an automated system calling from Google". Merchants can opt out in Google Business Profile or by asking the caller to stop mid-call. Lessons: early generative models were less predictable, so they used **hybrid stacks — generative phrasing + deterministic state tracking + strict policy guardrails**. They also needed custom acoustic and turn-taking models for noisy, compressed phone lines. Results are coordinated back to users over email/RCS. The blog does not describe live hand-back to the user [Vendor] — [Google Research blog](https://research.google/blog/how-google-duplex-evolved-to-also-call-businesses-for-you-in-gemini/)
- **Hold for Me (Pixel)**: when a representative joins, they hear a short notice that the call is being recorded and connected to the user. Google said: "we let the customer support representative know that they are talking to an automated service that is recording the call and waiting on hold on a user's behalf." The assistant then alerts the user to take over, which is a hand-back pattern [Vendor/Press] — [Google support](https://support.google.com/phoneapp/answer/10104618); [VentureBeat](https://venturebeat.com/business/google-says-pixels-hold-for-me-feature-records-and-stores-audio-on-device); [Google blog: Hold for Me](https://blog.google/products-and-platforms/devices/pixel/hold-for-me/)
- **Regulation**:
  - EU AI Act Article 50(1): providers must make sure people are informed they are interacting with an AI system. It applies from 2 August 2026 (secondary sources) [Press/legal blog] — [CX Network](https://www.cxnetwork.com/artificial-intelligence/articles/chatbot-regulations-ab-1609-eu-ai-act); [nhimg disclosure-laws map](https://nhimg.org/ai-chatbot-disclosure-laws-map)
  - California SB 243 (effective 1 Jan 2026) requires operators of "companion chatbots" to give disclosures and notices, with 3-hourly "not human" reminders for known minors. It includes a private right of action [Legal analysis] — [Cooley, Oct 2025](https://cooley.com/news/insight/2025/2025-10-21-ai-chatbots-at-the-crossroads-navigating-new-laws-and-compliance-risks)

### Inferences
- Opening line when handed to the mother, culturally adapted: something like "Dạ con chào bác/cô ạ, con là Lym, trợ lý AI của anh [tên] ạ…". This follows the Duplex norm of naming what it is (an AI) and on whose behalf it speaks. It also avoids deceiving the mother into thinking she is speaking with a real girlfriend. Whether to say "bạn gái AI" vs "trợ lý AI" is a product/owner choice, but the "AI" part should not be hidden. The exact Vietnamese kinship pronoun (bác/cô/dì; self as con/cháu/em) is a cultural design decision and is not covered by any source found here.
- Recording/memory disclosure: if the app stores what the mother says, Duplex/Hold-for-Me practice suggests saying so, or not storing. Vietnam's Personal Data Protection Decree 13/2023 may apply, but it was **not checked** (see Gaps).
- Hand-back should be explicit and two-sided: (a) the companion announces it ("Dạ vậy con xin phép để anh [tên] nói chuyện tiếp với bác nhé ạ"), (b) state flips back to `addressee=owner` on that line, on an owner command ("thôi để anh nói"), on owner speech directed at mom, or on a timeout. The "hybrid stack" lesson from Duplex applies directly: deterministic state machine for who is being addressed, LLM only for phrasing.
- Scope guardrails while speaking to the mother: no commitments on the owner's behalf (money, visits, promises) without his confirmation. This mirrors Duplex's narrow task scope.

### Gaps
- No public engineering detail found on live **hand-back** from an AI to the human mid-call (Duplex blog covers only asynchronous reporting). AI receptionist "warm transfer" products were not researched in this pass.
- FCC 2024 ruling that AI-generated voices count as "artificial" under the TCPA was not confirmed in this session's searches. It is also mostly irrelevant here, since the companion is not placing the call.
- Vietnamese law on AI disclosure or recording a third party (Decree 13/2023/ND-CP, Vietnam's 2025 Law on Personal Data Protection, any AI law drafts) not researched.

---

## 4. Per-person / entity-centric memory in agent memory systems

### Takeaway
Mature memory systems separate **scope IDs** (whose memory store: user, agent, run) from **entities mentioned inside memories** (people like "Mother"). They attribute each fact to the **speaker who said it**. Graph systems (Zep/Graphiti, Mem0 graph) store people as nodes with time-stamped relationship edges, so "mẹ anh thích X" becomes an edge on a `Mẹ` node, not a fact about the owner.

### Cited Findings
- **Mem0 scoping**: graph entities (people, places, concepts extracted from memory text) are explicitly distinct from the scope IDs `user_id`, `agent_id`, `app_id`, `run_id` [Vendor] — [Mem0 graph memory docs](https://docs.mem0.ai/platform/features/graph-memory)
- **Mem0 speaker attribution**: on the default path, each extracted fact is attributed to the speaker. Facts from user messages get `user_id` set and `agent_id` null, and facts from assistant messages get the reverse. Passing both IDs does not produce records with both set, so filters need OR rather than AND. `run_id`/`app_id` are stored on every memory [Vendor] — [Mem0 entity-scoped memory](https://docs.mem0.ai/platform/features/entity-scoped-memory)
- Mem0 also records `actor_id` in memory metadata/history (secondary description, not confirmed in official docs) [Docs/3rd party] — [DeepWiki Mem0 graph overview](https://deepwiki.com/mem0ai/mem0/4.1-graph-memory-overview); [lin-guanguo Mem0 research notes](https://lin-guanguo.github.io/llm-memory-research/mem0.research/)
- Mem0's own guide for companions recommends graph memory to track a user's social circle (people as entities with relationships, such as sister or coworker). Use a consistent `user_id` for durable facts and `run_id` for short-lived context. It is vendor marketing (dated Dec 2026) with no comparison or limitations [Vendor] — [Mem0: memory engine for a companion user's social circle](https://mem0.ai/guide/memory-engine-ai-companion-social-circle)
- **Zep / Graphiti** (arXiv Jan 2025): a three-tier graph of **episodes** (raw messages), **semantic entities** (extracted and resolved against existing nodes), and **communities**. Episodic edges link each episode to the entities it mentions. A bi-temporal model separates event time from ingestion time [arXiv/Vendor] — [Zep paper arXiv 2501.13956](https://arxiv.org/html/2501.13956v1)
- Graphiti edges carry `valid_at`, `invalid_at`, `created_at`. Contradictions *invalidate* old edges rather than overwrite them, which preserves history (e.g. "mẹ đang ốm" → later "mẹ đã khỏe") [Docs/3rd party] — [Graphiti summary](https://zby.github.io/commonplace/sources/graphiti-temporal-knowledge-graph); [getzep/graphiti](https://github.com/getzep/graphiti)
- **Letta (MemGPT)**: each agent has core-memory blocks, by default `human` (facts about the user) and `persona` (the agent). Blocks can be shared by ID across agents, and read-only applies to the whole block [Vendor docs] — [Letta memory blocks](https://docs.letta.com/guides/agents/memory-blocks); [Letta shared memory](https://docs.letta.com/guides/agents/multi-agent-shared-memory)

### Inferences
- A minimal design that fits a single-device app with Gemini Flash-Lite:
  - `people` table: `owner`, `mother` (alias "mẹ anh", "bác", name if known), later others. Each has its own small **profile block** (Letta-style `human` block per person) plus relationship to owner.
  - Every stored fact carries `about_person_id`, `said_by` (owner/mother/companion), `heard_in` (normal chat vs call mode), timestamp, and `valid_until` (Graphiti-style invalidation).
  - In call mode, extraction tags new facts from the mother's turns as `said_by=mother`. Facts about her go to `about=mother`. Facts she states about the owner ("nó dạo này thức khuya lắm") go to `about=owner, source=mother` so they don't overwrite what the owner said himself.
  - Retrieval is filtered by current addressee. Talking to mother → inject mother's profile plus a short allow-listed summary of the owner. Never inject owner-private memories.
- Full graph DBs (Neo4j/FalkorDB) are probably overkill for one owner plus a handful of relatives. A SQLite table with person IDs and validity timestamps gets most of the benefit. Graphiti/Mem0 become worthwhile only if the social circle grows.

### Gaps
- Generative Agents (Park et al. 2023, [arXiv 2304.03442](https://arxiv.org/abs/2304.03442)) keeps relationships as observations and reflections in a single memory stream about other agents. This is from prior knowledge and was not re-verified in this session. No independent benchmark found comparing Mem0/Zep/Letta specifically on *third-person* fact separation.
- Mem0 `actor_id` semantics for multiple human speakers in one run are not documented in official docs found.

---

## 5. Open-source AI companion / VTuber projects and consumer apps that handle multiple people

### Takeaway
Hobbyist and consumer companion stacks handle "multiple participants" mostly as **multiple AI characters + one human** (SillyTavern, Character.AI group chat, Open-LLM-VTuber group mode), using **name-mention activation and per-speaker prompt swapping**. None of the projects examined document speaker identification of *several humans* by voice or per-human memory. That part of this app must be built from the components above.

### Cited Findings
- **SillyTavern group chats** (official docs) [Docs]:
  - Reply-order strategies: *Manual*. *Natural Order*: activate characters whose names are mentioned as whole words in the last message, then roll each character's **Talkativeness** (0% = only when mentioned, 100% = always), then pick one at random. *List Order*. *Pooled Order*: someone who hasn't spoken since the last user message.
  - Prompt building: "Swap character cards" (only the active speaker's card plus shared history) or "Join character cards" (all cards merged). The docs warn that joining can make characters confuse themselves or merge personalities.
  - Mute / Force Talk overrides.
  - Source — [SillyTavern docs: Group chats](https://docs.sillytavern.app/usage/core-concepts/groupchats)
- **Character.AI group chat** (Oct 2023): humans plus up to ~5 AI characters (some sources say 5 humans + 5 AIs). Humans can be identified in settings, and characters start chatting automatically. No public details on how the next speaker is chosen [Press] — [TechCrunch](https://techcrunch.com/2023/10/11/character-ai-introduces-group-chats-where-people-and-multiple-ais-can-talk-to-each-other); [Digital Trends](https://digitaltrends.com/computing/how-to-make-a-group-chat-in-characterai)
- **Open-LLM-VTuber**: hands-free voice with interruption, and frontend acoustic echo cancellation so the ASR ignores the AI's own TTS (no headphones needed). Group chat means **multiple AI characters** conversing at the same time. No speaker identification of multiple humans is documented [Docs/blog] — [Open-LLM-VTuber docs](https://docs.llmvtuber.com/en/docs/intro/); [DEV review](https://dev.to/andrew-ooo/open-llm-vtuber-review-offline-ai-companion-with-live2d-327m)
- **AIRI (moeru-ai)**: README lists audio input from Discord, chat in Discord, client-side talking detection (*when* someone speaks, not *who*), and memory "Alaya" (WIP). Nothing on multi-user identification or per-user memory [Docs] — [moeru-ai/airi](https://github.com/moeru-ai/airi)
- **Nomi group chat**: no primary documentation found on how it tracks which human is speaking.
- **Speaker diarization with LLMs (research)**: active area. Examples include SpeakerLM (end-to-end diarization + recognition with multimodal LLMs) and training-free "identity-aware" LLM refinement of diarization ("who said what → who they are") [arXiv] — [SpeakerLM](https://arxiv.org/html/2508.06372v1); [Identity-aware diarization refinement](https://arxiv.org/html/2509.15082v1)

### Inferences
- Useful borrowings:
  - From SillyTavern: whole-word **name-mention activation** (the companion replies when "Lym" is said, or when addressed with kinship terms after hand-over), a **talkativeness** knob for call mode (low → mostly stays silent unless addressed), and **prompt swapping per addressee** (swap in a "talking to owner's mother" system block rather than merging everything).
  - From Open-LLM-VTuber: **AEC is mandatory** here. The phone is on speaker next to the PC, so the mic hears (a) the owner, (b) the mother through the phone speaker, (c) the companion's own TTS, which the mother also hears through the phone mic. Without AEC the companion will transcribe and answer itself.
- Neuro-sama-style Discord multi-user setups use per-user Discord audio streams, so they get speaker identity for free. A speakerphone in a room provides one mixed channel, so identity must come from voice verification/diarization plus the explicit mode state. This was not verified against a primary Neuro-sama source; Neuro-sama is closed-source.

### Gaps
- No primary sources found for Neuro-sama internals (closed-source; only fan wikis exist, not used here).
- No open-source companion found that implements "hand me to a third party on a phone call" end-to-end. This scenario appears to be novel among hobby projects as of late 2026.
- Nomi group-chat mechanics and Character.AI speaker-selection algorithm are undocumented publicly.
