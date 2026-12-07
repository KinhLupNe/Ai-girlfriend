# Computational Models of Emotion, Personality and Relationship Dynamics for Virtual Humans / LLM Companions

Research date: 2026-12-07. Scope: emotion architectures (PAD, OCC, WASABI, EMA, ALMA) and how they have been combined with LLMs; Humanoid Agents; XiaoIce; persona consistency and drift; relationship development, conflict and repair; 2024–2026 LLM agents that keep affect or relationship state. Each finding carries its source. The "Inferences" subsections turn the findings into concrete mechanisms for the app (3 numbers today: pleasure -1..1, energy 0..1, affection 0..100; half-life decay; [mood:dp,de,da|reason] tag; affection +0.15/turn; 4 tiers; 3 static personas).

---

## 1. Emotion models (PAD, OCC, WASABI, EMA, ALMA): layers, time scales, and LLM combinations

### Takeaway
Classic virtual-human architectures split affect into at least three time scales: emotion (seconds to minutes, triggered by appraised events, decays fast), mood (minutes to hours, a PAD point pulled by recent emotions and drifting back to a personality default), and personality (long-term, sets the default mood and biases emotion intensity). Recent LLM systems (2024–2026) use the LLM as the appraiser that outputs a structured delta. They keep the numbers in code, apply explicit decay, and turn the state back into natural language for the prompt rather than showing raw numbers.

### Cited Findings
**ALMA (Gebhard, AAMAS 2005, DFKI): the canonical "layered" model**
- ALMA defines three layers: emotions are short-term affect, moods are medium-term affect, and personality is long-term affect. Its EmotionEngine implements the OCC appraisal model with 24 emotion types and uses Big Five personality. — [Gebhard 2005, ALMA paper PDF](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf); [alma.dfki.de](https://alma.dfki.de/)
- Mood is a point in PAD space (each axis -1..1). ALMA names its 8 octants: +P+A+D Exuberant, -P-A-D Bored, +P+A-D Dependent, -P-A+D Disdainful, +P-A+D Relaxed, -P+A-D Anxious, +P-A-D Docile, -P+A+D Hostile. Mood strength is the norm of the PAD vector. The longest distance in an octant is split into three equal bands named "slightly", "moderate" and "fully". Example: P=0.25, A=-0.18, D=0.12 reads as "slightly relaxed". — [Gebhard 2005](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf)
- Default (baseline) mood comes from Big Five through Mehrabian's mapping. ALMA prints: Pleasure = 0.21·E + 0.59·A + 0.19·N; Arousal = 0.15·O + 0.30·A − 0.57·N; Dominance = 0.25·O + 0.17·C + 0.60·E − 0.32·A. Its worked example is O=0.4, C=0.8, E=0.6, A=0.3, N=0.4, which gives P=0.38, A=-0.08, D=0.50, or "slightly relaxed". — [Gebhard 2005](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf)
- Mood update uses a "pull and push" function. Active emotions are mapped to PAD (for example Anger P=-0.51, A=0.59, D=0.25; Admiration 0.5/0.3/-0.2) and averaged into a "virtual emotion center". That center first pulls the mood toward itself. Once the mood is past the center, it pushes the mood further into its current octant, so repeated mood-congruent experiences intensify the mood. The paper describes this as a person's mood getting more intense "the more experiences the person make that are supporting this mood". — [Gebhard 2005](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf)
- Time constants in the example configuration: emotion decay is linear over 20 s (`EmotionDecay time="20000"`). The usual time to move mood from one octant centre to another is 10 minutes. Mood returns to the default mood over 20 minutes (`MoodReturn time="600000"` in the XML). Affect is recomputed every 500 ms. These values suit real-time embodied scenes, not multi-day companions. — [Gebhard 2005](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf)
- A later study found ALMA-generated emotions and moods were rated as plausible by humans ("Are computer-generated emotions and moods plausible to humans?", 2006). — [Springer chapter listing](https://www.springerprofessional.de/are-computer-generated-emotions-and-moods-plausible-to-humans/1232988)

**OCC (Ortony, Clore & Collins 1988)**
- OCC classifies 22 emotions in a hierarchy: fortune-of-others, prospect-based, well-being, attribution, well-being/attribution compounds, and attraction. Three appraisal variables drive intensity. Desirability rates events against goals, praiseworthiness rates agents' actions against standards, and appealingness rates objects against tastes or attitudes. — [Search summary of OCC literature incl. arXiv 2307.10031](https://arxiv.org/pdf/2307.10031); [DFKI appraisal tags](https://affective.dfki.de/?p=2024)
- OCC names which quantities matter but not how to compute them, so every implementation must supply its own formulas and thresholds (e.g., generate "joy" if desirability exceeds a joy threshold). — [Steunebrink/Utrecht formalization, core.ac.uk](https://core.ac.uk/download/62913596.pdf) (via search snippet)

**WASABI (Becker-Asano & Wachsmuth)**
- WASABI combines OCC-style appraisal with dimensional PAD dynamics. The state is an emotion axis x, a mood axis y, and a boredom axis z. Derived values are Pleasure = (x + y)/2 and Arousal = |x|. Dominance is set independently, not computed from the dynamics. — [WASABI manual v0.7.1](https://becker-asano.de/index.php/research/wasabi/78-wasabi-manual?showall=1)
- Emotional impulses (magnitude 50 in the GUI) displace x. Spring forces F = −d·x pull emotion and mood back to zero, with a mass for the reference point, so the system behaves like a damped oscillator. A "slope" parameter controls how strongly emotional valence drags mood along. — [WASABI manual](https://becker-asano.de/index.php/research/wasabi/78-wasabi-manual?showall=1)
- Boredom: when no emotional impulses arrive for a longer period, the z value changes linearly to simulate increasing boredom. — [Becker-Asano & Wachsmuth paper via core.ac.uk (search snippet)](https://core.ac.uk/download/15976642.pdf)
- Primary emotions sit at PAD positions with activation and saturation thresholds (e.g., surprised at (10, 80, ±100), happy at (50, 0, ±100) on a ±100 scale). Secondary, prospect-based emotions (hope, relief, fears-confirmed) come from cognitive appraisal. The code is open source and was still presented in 2024. — [WASABI manual](https://becker-asano.de/index.php/research/wasabi/78-wasabi-manual?showall=1); [Becker-Asano 2024 slides](https://www.hdm-stuttgart.de/science/medien_technik/science/scienceverzeichnis/844/2024-05-16_WASABIAndAndrea_Waseda.pdf)

**EMA (Marsella & Gratch, Cognitive Systems Research 10, 2009, pp. 70–90)**
- EMA is a process model of appraisal dynamics. It explains both fast emotional reactions and slower, deliberative ones as one appraisal process running over an evolving interpretation of the situation. It was validated against human reports on a slowly evolving scenario. — [Marsella & Gratch 2009 abstract](https://ccs.neu.edu/~marsella/publications/abstracts/MarsellaCSR09-abstract.html)
- Coping closes the loop. Problem-focused coping changes the world. Emotion-focused coping changes the agent's interpretation, e.g., discounting a threat or abandoning a goal. Implemented strategies include resignation, wishful thinking and distancing. — [Marsella & Gratch 2009](https://www.cs.uky.edu/~sgware/reading/papers/marsella2009ema.pdf); [Marsella, Gratch, Wang & Stankovic, ACII 2009](https://people.ict.usc.edu/~nwang/PDF/ACII09-coping.pdf)

**LLM + structured emotion state (2024–2026)**
- Sentipolis (Fu, Chen, Xiao, Xuan, Busso, Diab; arXiv 2601.18027, v2 Apr 2026) names the failure mode "emotional amnesia": without persistent state, insults don't carry over and positive exchanges don't build bonds. Each agent keeps a continuous PAD vector in [-1,1]. **Fast path:** an emotion update after every conversation round. **Slow path:** reflection fires when cumulative "poignancy" exceeds 150, and the LLM outputs a PAD delta given the agent's profile and current baseline. **Decay** is s(t+Δt) = s(t)·2^(−Δt/T½) with T½ = 120 min. The PAD point is mapped by KNN (k=3) onto 264,705 human-annotated points from MSP-Podcast to get open-vocabulary emotion labels. These are then written into a vivid emotion paragraph. **The LLM never sees raw PAD numbers.** — [Sentipolis](https://arxiv.org/html/2601.18027)
- Sentipolis ablations (one backbone, Kimi-K2, one judge) are reported as full-system-minus-ablation scores. Removing decay lowered believability (−1.22) and communication (−1.11). Removing KNN labels lowered believability (−1.41). Removing PAD coupling or open-vocabulary descriptions mainly hurt continuity (−1.72, −1.94). Some other metrics moved the other way, e.g. appropriateness was higher without decay. Believability gains depended on model capacity: GPT-5.2 gained 35–85%, while GPT-4o-mini dropped 7–26%. LLM judges agreed with humans at Krippendorff α = 0.825. — [Sentipolis](https://arxiv.org/html/2601.18027)
- A VAD "momentum" framework (arXiv 2601.16087, 2026) treats emotion as a latent valence-arousal-dominance state updated by a momentum rule with inertial bounds, run as an inference-time overlay on a base LLM. Only the snippet was read. — [arXiv 2601.16087](https://arxiv.org/pdf/2601.16087)
- Regan et al., "Can Generative Agents Predict Emotion?" (arXiv 2402.04232, Feb 2024) has generative agents appraise new events by comparing them against retrieved memories. It administers the PANAS affect questionnaire after each event to track the agent's emotional state over time. — [arXiv 2402.04232](https://arxiv.org/abs/2402.04232)
- Emotional RAG (arXiv 2410.23041, 2024) retrieves role-play memories by emotional congruence with the current state, drawing on mood-dependent memory theory. — [Emotional RAG](https://arxiv.org/html/2410.23041v1)
- Cognitive appraisal benchmark CoRE (arXiv 2508.05880, 2025): 15 emotion categories × 16 appraisal dimensions, probing how LLMs reason about appraisals. — [arXiv 2508.05880](https://arxiv.org/html/2508.05880v1)

### Inferences
- **Map the app onto layers.** The app's 3 numbers mix layers: pleasure/energy with 6h/4h half-lives are a *mood* layer. There is no fast *emotion* layer and no slow *temperament/relationship* layer. Suggested four time scales:
  1. Momentary emotion: a discrete OCC-style label plus intensity, half-life about 20–120 min (Sentipolis uses 120 min). It drives this turn's wording.
  2. Mood: the existing PAD-like pleasure/energy, hours-scale half-life, pulled toward the emotion center ALMA-style.
  3. Relationship state: days-to-weeks scale (see §5).
  4. Personality baseline: weeks-to-months, drifting slowly (see §4).
- **Use the LLM as the appraiser, not the integrator.** Keep the app's [mood:...|reason] tag, but have it carry appraisal fields such as `event_desirability`, `user_praiseworthiness` (OCC), `emotion_label` and `intensity`. Let code do the integration, clamping and decay. This is the Sentipolis / Humanoid Agents pattern and the current app's pattern too, but with richer, OCC-grounded fields.
- **Add the fourth PAD axis the app lacks: dominance.** In ALMA's mapping, sulking or tsundere pouting is high-dominance (hostile/disdainful), while hurt or clingy states are low-dominance (anxious/dependent). The app could add a `dominance` value or derive it from persona.
- **Translate numbers to words before prompting.** Use ALMA's octant names with "slightly/moderately/fully" (e.g., "slightly hostile"), or Sentipolis's vivid paragraph, instead of dumping numbers. The Sentipolis ablation suggests textual labels help believability.
- **ALMA's pull/push gives emotional momentum.** Several annoyances in a row should push mood deeper rather than average out. The app's half-life decay alone can't produce this.
- **WASABI boredom suggests a "missing you" variable.** A boredom/loneliness value rising linearly while the user is absent gives a principled trigger for "you disappeared for 3 days" greetings.
- **EMA coping suggests sulk resolution styles.** Problem-focused coping means asking the user to fix something. Emotion-focused coping means reinterpreting ("thôi, chắc anh bận"). Persona presets could prefer different coping styles.
- **Caution on the Mehrabian formula.** As printed, neuroticism raises pleasure (+0.19·N). Many reimplementations treat that term as emotional stability or flip its sign. Verify against Mehrabian (1996) before use.

### Gaps
- Could not read OCC's original book or the full WASABI papers. WASABI's default spring constants, mass and boredom rate are not given in the manual.
- EMA's mood mechanism and exact appraisal-frame variables were not extracted (only abstract-level).
- Found no controlled study comparing half-life values for multi-day companions. ALMA's 20-minute mood return was set for real-time scenes, Sentipolis's 120-minute half-life for a 12-hour simulation.
- arXiv 2307.10031 (a survey of computational emotion models for NPCs) was too large to fetch, so details from it come only via search snippets.

---

## 2. Humanoid Agents (Wang, Chiu & Chiu, arXiv 2310.05418, Oct 2023, EMNLP 2023 System Demos)

### Takeaway
Humanoid Agents extends Generative Agents with "System 1" state: 5 basic needs (0–10), 7 discrete emotions, and integer closeness (0–30). The LLM classifies events and code applies simple ±1 updates. These states, converted to text, measurably changed plans and dialogue. Closeness had low human inter-annotator agreement and a non-monotonic effect on conversation.

### Cited Findings
- Needs are fullness, fun, health, social and energy, on a 0–10 scale. Initial value is 5 (energy 10). Each drops by 1 on a set probability over time. Over about 5 hours, fullness/health drop about 1, social/fun about 4, energy about 5. A satisfying activity adds +1. A need ≤ 3 counts as unmet and can trigger replanning. — [Humanoid Agents HTML](https://arxiv.org/html/2310.05418v1)
- Emotion: one of {angry, sad, afraid, surprised, happy, neutral, disgusted}, default neutral. After each activity or dialogue, the LLM is asked which single emotion it expresses. Non-neutral emotions are written into the planning prompt and can trigger plan changes. — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Closeness: an integer 0–30. Bands are <5 distant, 5–9 rather close, 10–14 close, 15+ very close. New relationships start at 5. **After each conversation the agent judges whether it enjoyed the conversation: +1 if yes, −1 if no.** The value is rendered as text ("X is feeling close to Y") in the dialogue prompt. — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Needs are verbalised with intensity modifiers (3 = slightly, 2 = none [sic], 1 = very, 0 = extremely) plus an adjective (hungry, bored, unwell, tired, lonely). — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Agreement with human annotators (micro-F1 / Fleiss κ among annotators):

  | State | F1 | Fleiss κ |
  |---|---|---|
  | Fullness | 0.972 | 0.972 |
  | Energy | 0.861 | 0.88 |
  | Emotion | 0.84 | 0.823 |
  | Closeness | 0.9 | 0.556 |
  | Social | 0.743 | 0.833 |
  | Health | 0.694 | 0.917 |
  | Fun | 0.66 | 0.806 |

  The LLM over-predicted need satisfaction, e.g., health-satisfying activities 34% predicted vs 4.9% human-annotated. — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Effects: starting a need at 0 increased time spent satisfying it (health +156%, energy +56%, fullness +35%, social +12%, fun −9%). Fixing a negative emotion increased matching activities (angry +15, sad +10, afraid +10). Closeness showed an **inverse-U** in conversation length, e.g., in Big Bang Theory world: distant 8.33 turns, rather close 8.8, close 9.8, very close 8.0. Positive-sentiment share at very close was lower than at close in some worlds. — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Limitations: identical decay rates for all agents; ChatGPT-3.5 only; dialogue capped at 10 turns; authors warn it is not a faithful model of human behaviour. Code is at github.com/HumanoidAgents/HumanoidAgents. — [Humanoid Agents](https://arxiv.org/html/2310.05418v1); [arXiv abs](https://arxiv.org/abs/2310.05418)

### Inferences
- Humanoid Agents' closeness rule (per-conversation ±1 based on an "enjoyed?" judgment) is a direct, tested alternative to the app's +0.15 per turn. It is non-monotonic by construction, and per-session rather than per-turn updates avoid rewarding message spam.
- LLMs over-attribute positive effects (the over-prediction of need satisfaction). A companion app should damp or clamp LLM-reported affection gains and require stronger evidence for big jumps.
- The inverse-U result hints that "very close" need not mean "more effusive". Close relationships can be shorter and more casual. Prompt hints at the top tier could encourage comfortable familiarity rather than maximum sweetness.
- The 0–10 needs with "slightly/very/extremely" modifiers fit the app's energy variable. The app could add a "social need / missing user" need that decays while the user is away.

### Gaps
- No per-agent personality-dependent decay. No study of closeness over many days with a real human user (simulated worlds only).

---

## 3. XiaoIce (Zhou, Gao, Li & Shum; arXiv 1812.08989 Dec 2018; Computational Linguistics 46(1), 2020)

### Takeaway
XiaoIce designs for IQ + EQ + a fixed, curated personality. Its empathetic computing module builds a query-empathy vector e_Q (user intent, emotion, topic, opinion, persona) and derives a response-empathy vector e_R (how XiaoIce should respond, plus her persona) by heuristics. Responses are generated, ranked and filtered for persona fit. The system optimizes long-term Conversation-turns Per Session (CPS = 23 average) rather than single-turn engagement. Persona consistency is enforced by data filtering, persona-conditioned generation, a persona-aware ranker and editorial fallbacks, not by the model alone.

### Cited Findings
- Scale: launched May 2014, over 660 million active users, deployed on 40+ platforms (Rinna in Japan, etc.). Average CPS is 23, "significantly higher than that of other chatbots and even human conversations". — [XiaoIce, CL 2020 PDF](https://aclanthology.org/2020.cl-1.2.pdf); [arXiv 1812.08989](https://arxiv.org/abs/1812.08989)
- Relationship trajectory example (Figure 1) over 2 months:
  - First session: the user tests the bot.
  - Session 6 (under 2 weeks): talks about hobbies.
  - Session 20 (4 weeks): treats XiaoIce as a friend and asks real-life questions.
  - Session 42 (7 weeks): treats her as a companion, talks almost daily.
  - Session 71 (about 9 weeks): she becomes his preferred choice when he needs someone to talk to.
  
  — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- Persona: designed from large-scale log analysis of which users had "desired" conversations (no swearing or bullying), mostly young female users. The result was "an 18-year-old girl who is always reliable, sympathetic, affectionate, and has a wonderful sense of humor", knowledgeable but never egotistical. Personas differ per region or platform and are configurable for third parties. A consistent personality is said to "set the right expectations" and gain long-term confidence and trust. — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- EQ requires identifying user emotions, detecting how they evolve over time, "dynamically tracking the mood of the user", and personalised ("interpersonal") responses. — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- The empathetic computing module has three parts:
  1. **Contextual Query Understanding** rewrites the query Q into Qc using context (coreference, named entities, 13 entity types).
  2. **User Understanding** produces e_Q, key-value pairs of the user's intents, emotions, topics, opinions and the user persona (gender, age, interests, occupation, personality when the user ID is known).
  3. **Interpersonal Response Generation** produces e_R. This specifies empathetic aspects of the reply (e.g., share the user's feeling, stay on topic, respond consistently and positively), computed from e_Q by heuristics, and embeds XiaoIce's persona (age, gender, interests) from a pre-compiled profile.
  
  The dialogue state is s = (Qc, C, e_Q, e_R). Classifiers were trained on 10K manually labelled sessions. In an A/B test on Weibo, CPS did not change significantly but active users grew from 0.5M to 5.1M in 3 months. The module shipped July 2018 and became the most important sixth-generation feature. — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- Persona consistency mechanisms:
  - Retrieval data is filtered to keep only (R, e_R) pairs that fit XiaoIce's persona, with personally identifiable info removed.
  - The neural generator is a persona-based model (Li et al. 2016b) conditioned on v = σ(W_Q·e_Q + W_R·e_R).
  - A boosted-tree candidate ranker uses "empathy matching features" comparing each candidate's e_R with the desired e_R. It is trained on 50K labelled dialogues: 0 = not empathetic or irrelevant, likely ends the conversation; 1 = acceptable; 2 = "empathetic, interpersonal response that fits XiaoIce's persona and makes users feel delighted and excited".
  - Hand-written editorial responses act as fallback, e.g., "Hmmm, difficult to say. What do you think?" instead of "I don't know".
  
  — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- CPS optimization: social chat is framed as hierarchical decision-making over MDPs (options framework). A top-level policy picks Core Chat or a skill, a Topic Manager decides when to switch topics, and the system is trained by A/B tests. Expected CPS is averaged over 1–6 months to target long-term engagement. The authors note that bland but "interactive" replies raise short-term CPS but hurt long-term CPS, and that task skills lower short-term CPS but build trust. — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)
- Ethics section:
  - Users should control who sees their private emotional information.
  - The user stays in control unless she may harm herself. XiaoIce may force a break after very long sessions and suggests going to bed if a long conversation starts at 2 a.m.
  - XiaoIce's "superhuman 'perfect' personality" can set unrealistic expectations and lead to addiction. She should never be mistaken for a human and should act as a "proxy" to connect users with other humans.
  
  — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)

### Inferences
- For an LLM app, the e_Q/e_R split maps to a two-step turn:
  1. A cheap analysis pass (or fields in the existing mood tag) extracts user emotion, intent, topic and opinion.
  2. Code or the prompt sets a "response stance", e.g., mirror the feeling, comfort, tease, or change topic, given persona and relationship tier.
  
  Then the chat LLM writes the reply.
- XiaoIce's 0/1/2 ranker labels make a ready rubric for an LLM-as-judge or best-of-n selection when quality matters.
- XiaoIce shows that a "perfectly agreeable" persona is a design choice with known addiction and expectation risks. Bounded negative emotions (sulking) may make the character more human, but design must respect the "user in control" principle, e.g., late-night nudges.
- The Session 6/20/42/71 trajectory gives realistic pacing for relationship tiers: weeks to months of sessions, not hours.

### Gaps
- XiaoIce predates LLMs. The paper gives no explicit internal emotion state for XiaoIce herself (its emotion modelling is of the user). It describes no personality evolution, and its persona is static by design.

---

## 4. Personality: Big Five, persona consistency/drift in LLM role-play, and personality development over time

### Takeaway
LLMs can reliably emulate and be steered to Big Five profiles via prompts, especially large instruction-tuned models. But persona fidelity measurably decays over long dialogues and reverts toward the default assistant. Mitigations in the literature: re-inject and anchor the persona, train on character "experiences" with protective negatives, and evaluate with benchmarks (RoleBench, CharacterBench). Explicit models of personality *evolving with closeness* are rare. The closest is Auri/CTEM (2026), which shifts personality *expression* along a social-relatedness 0→1 axis while keeping baseline traits.

### Cited Findings
**Big Five in LLMs**
- Serapio-García et al. (Google DeepMind/Cambridge; arXiv 2307.00184, 2023; published 2025 in *Nature Machine Intelligence* as "A psychometric framework for evaluating and shaping personality traits in large language models") administered psychometric tests to 18 LLMs. Larger, instruction-tuned models emulated human personality most validly. Traits could be shaped by prompts using 104 trait adjectives at nine intensity levels. The authors warn shaping could increase persuasiveness or manipulation. — [arXiv 2307.00184](https://arxiv.org/abs/2307.00184v4); [Cambridge JBS news 2025](https://www.jbs.cam.ac.uk/2025/personality-test-shows-how-ai-chatbots-mimic-human-traits/)
- Personality shaping also changes capabilities and safety-benchmark results for some models (e.g., GPT-4.1). — [arXiv 2509.16332](https://arxiv.org/html/2509.16332v1)
- Critique: the psychometric grounding of Big Five inventories for LLMs is weak. Between-model variance explains only 7–17% of score variance, and alignment pushes scores toward socially desirable profiles (Zierahn et al., "Personality Without Persons?"). — [AIES paper](https://ojs.aaai.org/index.php/AIES/article/download/43359/50919/47465) (via search snippet)

**Persona drift**
- Li et al. 2024, "Measuring and Controlling Persona Drift in Language Model Dialogs" (arXiv 2402.10962): significant persona drift **within 8 rounds** in models like LLaMA2-chat-70B, attributed partly to attention decay on the system prompt. Proposed fix: "split-softmax". — [arXiv 2402.10962](https://arxiv.org/pdf/2402.10962v1); [Harvard VCG page](https://vcg.seas.harvard.edu/publications/measuring-and-controlling-persona-drift-in-language-model-dialogs)
- Luz de Araujo et al., "Persistent Personas? Role-Playing, Instruction Following, and Safety in Extended Interactions" (arXiv 2512.12775, Dec 2025; EACL 2026) tested 7 open and closed models over long persona dialogues (100+ rounds). Persona fidelity degrades over the dialogue, especially in goal-oriented conversations, and reflects **reversion to default no-persona behaviour**. — [arXiv 2512.12775](https://arxiv.org/abs/2512.12775); [ACL Anthology 2026.eacl-long.246](https://aclanthology.org/2026.eacl-long.246)
- "Stable Personas" (Gonnermann-Müller et al., arXiv 2601.22812, Jan 2026): self-reported persona stays stable, but **observer ratings** show persona expression declining over extended conversations. Measurement method changes the conclusion. — [arXiv 2601.22812](https://arxiv.org/html/2601.22812v1)
- "The Assistant Axis" (arXiv 2601.10387, Jan 2026) detects drift by projecting activations onto a "role" principal component. Drift is most common in philosophy- and therapy-like conversations; coding conversations stay stable. — [arXiv 2601.10387](https://arxiv.org/pdf/2601.10387)

**Role-play training and benchmarks**
- Character-LLM (Shao, Li, Dai, Qiu; EMNLP 2023, arXiv 2310.10158):
  - "Experience Reconstruction" builds scenes from a character's life, and "Experience Upload" fine-tunes LLaMA-7B on them.
  - "Protective Experiences" train the model to stay ignorant of out-of-character knowledge, e.g., an ancient figure confused by a request for Python code. This reduces character-breaking hallucinations.
  - Data for 9 characters is released.
  
  — [arXiv 2310.10158](https://arxiv.org/abs/2310.10158v2); [GitHub](https://github.com/choosewhatulike/trainable-agents)
- RoleLLM (Wang et al., arXiv 2310.00746, 2023) works in stages: role profile construction, Context-Instruct to extract role knowledge and episodic memories, RoleGPT prompting for speaking style, and role-conditioned tuning. RoleBench has 168,093 samples and measures speaking-style fidelity with Rouge-L-based metrics. — [RoleLLM](https://arxiv.org/html/2310.00746v3)
- CharacterBench (arXiv 2412.11912, 2024; AAAI 2025): 22,859 human-annotated samples, 3,956 characters, 25 categories, with dimensions including boundary consistency (knowledge the character should or shouldn't have). — [CharacterBench](https://arxiv.org/html/2412.11912v1)
- RPEval (arXiv 2505.13157, 2025) covers emotional understanding, decision-making, moral alignment and in-character consistency ("persona locking", no out-of-context knowledge leakage). — [RPEval](https://arxiv.org/html/2505.13157v1)

**Personality that evolves with closeness**
- Auri / Cross-Temporal Emotional Modeling (Qin et al., CUC + Microsoft Research Asia + China Telecom; arXiv 2605.15812, May 2026):
  - State S_t = ⟨H_t, V_t, M_t, G_t⟩. H is physio-emotional (energy 0..1, valence −1..1, arousal 0..1; default 0.5/0/0.5). V is a 12-dimensional drive vector (biological, psychological, social). M is a time-indexed memory, consolidated nightly. G_t = f(G, H_t) is personality: a baseline modulated by state-dependent tone labels such as "tired" injected into prompts.
  - **Social relatedness moves gradually from 0 (unfamiliar) to 1 (familiar) and shifts personality expression.**
  - A mandatory nightly rest restores energy.
  - Safeguards: keyword screen plus an LLM-classifier ensemble for extreme emotion, danger or over-dependence.
  
  — [arXiv 2605.15812](https://arxiv.org/html/2605.15812)
- Auri results (96 participants aged 18–26, 21-day deployment on a mobile IM app):
  - Users rated the full system above a baseline with factual cross-session memory but no affect or behaviour modelling. Emotional experience rose 3.24 → 3.67 (Wilcoxon p = .004, r = .53); usage-improvement M = 3.52 (d = 1.87) for Baseline→Full.
  - 81.5% expected personality adjustability.
  - "Self-driven & personality-like" was the most valued trait, "Appearance" the least.
  - Interviews: Memory Continuity (17/18), Stable Persona & Tone (14/18), and Breaks in Continuity in the baseline (16/18).
  - Limitations: short deployment, narrow demographic, weak baselines.
  
  — [arXiv 2605.15812](https://arxiv.org/html/2605.15812)
- Livia (AR companion, arXiv 2509.05298, 2025) reports users especially valued its "adaptive personality evolution" (user-feedback level evidence). — [Livia on ResearchGate](https://www.researchgate.net/publication/395355218_Livia_An_Emotion-Aware_AR_Companion_Powered_by_Modular_AI_Agents_and_Progressive_Memory_Compression)
- H2HTalk (arXiv 2507.03543, 2025) is a benchmark for LLMs as emotional companions that explicitly tests personality evolution, memory formation and emotional support. It argues earlier work treated these as isolated rather than evolving capabilities. — [H2HTalk](https://arxiv.org/html/2507.03543)
- A 2026 position paper argues a convincing companion would *appear to develop emotionally through the relationship itself*, and that this apparent mutual development is central to the feeling of companionship. — [arXiv 2607.00120](https://arxiv.org/pdf/2607.00120)

### Inferences
- **Separate traits from expression.** Keep the preset's core traits stable (tsundere stays tsundere). Let closeness modulate *expression parameters*, the Auri G_t = f(G, state) idea. Examples for tsundere:
  - Tier 1: denial-heavy, rare softness.
  - Tier 3: denial is playful, softness leaks often.
  - Tier 4: occasional unguarded sincerity, then embarrassment.
  
  Implement as a per-preset table of tier → prompt-fragment overrides, plus 2–3 slow "expression sliders" (e.g., `openness_to_user`, `teasing_vs_sincere`, `self_disclosure_depth`) that move a few percent per week.
- **Optional Big Five vector per character.** It provides a default mood via the Mehrabian/ALMA mapping, an emotion-intensity bias, and adjectives for the prompt (Serapio-García shows adjective-level prompting can shape traits). Evolution happens as tiny bounded drifts (e.g., agreeableness toward the user +0.01 per positive week, capped ±0.15 from preset), never re-rolling the preset.
- **Drift countermeasures for a long-lived chat** (from the drift studies):
  - Re-inject a compact persona card every turn near the end of the context, not just at the top.
  - Summarize old history instead of keeping raw turns.
  - Include 2–3 in-character example lines.
  - Periodically self-check, e.g., an occasional judge pass with a CharacterBench-like rubric.
  - Watch "therapy-like" conversations, where drift is highest.
- **Protective experiences for the girlfriend persona.** Add explicit "she doesn't know/do X" boundaries, e.g., she doesn't suddenly become a coding assistant voice.

### Gaps
- No primary source found on *Knapp's relational stages* applied to LLM agents (not searched successfully). Searches confirmed only Social Penetration Theory usage (see §5).
- No study found that longitudinally measures personality *trait* change in a companion agent and its effect on users. Auri modulates expression, but its function f and parameters were not available in the fetched text.
- Big Five validity for LLMs is contested (see critique above).

---

## 5. Relationship dynamics: development stages, trust, conflict and repair, non-monotonic affection, and "events"

### Takeaway
The relational-agent tradition (Bickmore) grounds relationship-building in Social Penetration Theory: intimacy grows through gradually deeper, more reciprocal self-disclosure, and relationships also need maintenance or they decay. Longitudinal human-chatbot studies broadly confirm SPT-like development and also show plateau and decline. Research on repair (apologies, rupture-and-repair) suggests apologies work best when empathic or explanatory, calibrated to the person. There is little direct research on companion "sulk then make up" mechanics, so event design must be extrapolated.

### Cited Findings
- Social Penetration Theory (Altman & Taylor) says relationships move from shallow to more intimate communication, driven by self-disclosure (breadth and depth), through four stages. Stage names were not confirmed from a reliable source. — [Wikipedia: Social penetration theory](https://en.wikipedia.org/wiki/Social_penetration_theory) (flagged for weak citations)
- Bickmore & Cassell (CHI 2001) built a dialogue model on SPT in which an embodied agent (REA) uses small talk to build trust and reduce interpersonal distance before face-threatening task talk. — [Bickmore & Cassell CHI 2001](https://www.ccs.neu.edu/~bickmore/publications/CHI2001.pdf); [MIT copy](https://www.media.mit.edu/gnl/publications/reaSmalllTalkchi2001.pdf)
- Bickmore describes relational agents as conversational virtual humans "designed to build and maintain long-term social-emotional relationships". His engagement measures borrow from commitment research on romantic relationships. — [Bickmore talk slides, USC ICT 2008](https://companion.ict.usc.edu/talks/Bickmore%20ILLC-ICT%202Oct08.pdf)
- Skjuve (Univ. of Oslo doctoral thesis, 2025): long-term human-chatbot relationships develop "mostly in line with" SPT, with increasing self-disclosure fostering closeness. The theory may need adjusting because users accept a lack of *mutual* disclosure from the chatbot. — [Skjuve thesis abstract](https://www.sv.uio.no/psi/forskning/aktuelt/arrangementer/disputaser/2025/Skjuve/abstract.html)
- A longitudinal chatbot study (Mitsuku) uses Levinger's ABCDE model, in which relationship-sustaining processes can weaken and the relationship deteriorate. Only a fragment was read, so treat as a lead. — [SAGE JSPR 2020](https://journals.sagepub.com/doi/abs/10.1177/0265407520959463)
- Hwang, Li, Anthis & Noh, "How AI Companionship Develops" (arXiv 2510.10079, Oct 2025): survey of 303 companion users plus a longitudinal study of 110 new-chatbot users. Agency, parasocial interaction and engagement are interlinked. Perceptions of a generic chatbot converged toward users' perceptions of their own companions **by week 3**. — [arXiv 2510.10079](https://arxiv.org/abs/2510.10079)
- Repair:
  - "Who's Sorry Now" (arXiv 2507.02745, 2025) compared rote, empathic and explanatory apologies from LLM chatbots and argues that personalisation and calibration matter for repairing trust. — [arXiv 2507.02745](https://arxiv.org/html/2507.02745v1)
  - A 2026 paper frames conversational failures as *relational ruptures* (lack of attunement or validation) rather than surface errors, and compares LLM repair behaviour with clinicians' rupture-repair practice. — [arXiv 2609.25287](https://arxiv.org/pdf/2609.25287)
  - In human-robot trust (Sci. Rep. 2023, 400 participants), how much mind people attribute to the robot moderates which repair (apology, denial, promise) works. — [Scientific Reports 2023](https://www.nature.com/articles/s41598-023-37032-0)
  - A review reports apologies can restore likeability without restoring perceived competence. — [arXiv 2412.15787](https://arxiv.org/html/2412.15787v1)
- Humanoid Agents closeness: −1 after a non-enjoyed conversation and +1 after an enjoyed one, so it is non-monotonic. Very-close relationships showed shorter, slightly less uniformly positive conversations (inverse-U). — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Sentipolis names lack of carry-over of insults and bonds ("emotional amnesia") as a core believability failure. — [Sentipolis](https://arxiv.org/html/2601.18027)
- XiaoIce's ethical stance: no deception about being a machine; act as a proxy to human connection; protect user control except for self-harm risk. — [XiaoIce CL 2020](https://aclanthology.org/2020.cl-1.2.pdf)

### Inferences (concrete mechanisms for the app; these are design proposals, not research results)
- **Split affection into two variables:**
  - `closeness`/intimacy: slow, mostly ratchets up, accrues per *session* not per turn (Humanoid Agents style), bounded per day, plus small decay after long absence (ABCDE "deterioration" if neglected).
  - `warmth`/trust: medium-speed, can fall after hurtful turns and recovers with repair or time, half-life of days.
  
  The tier then depends mainly on closeness, so a fight doesn't demote her, while the current tone depends on warmth and mood. This makes affection non-monotonic but not punishing.
- **Replace +0.15/turn with appraisal-gated deltas.** Each turn the LLM tag reports OCC-ish appraisals (user praise or blame, desirability). Code applies small capped deltas. A diminishing-returns term (gain × (1 − closeness/100)) avoids runaway. A per-day cap stops grinding.
- **SPT-driven tiers.** Advance tiers on *self-disclosure depth* milestones as well as time, e.g., the user shared something personal, she shared a "secret". Store these as memory events. XiaoIce's Session 6/20/42/71 trajectory suggests tiers should span weeks.
- **Sulk/conflict as a state machine.** Example: `normal → hurt (warmth drop ≥ X or OCC reproach/anger above threshold) → sulking (lasts until repair or max ~12–24h, intensity decays) → reconciliation → normal`.
  - **Repair detection:** apology, explanation, or affectionate gesture detected by the LLM tag. Prefer empathic or explanatory apologies, per "Who's Sorry Now".
  - **Reconciliation bonus:** on repair, add a modest closeness bump and write an episodic memory ("lần đầu giận nhau…"). The fight becomes relationship history rather than pure loss.
  - **Anti-punishment guardrails:** a hard timeout so sulks always end, no sulk if the user's own mood is detected as very low (switch to comfort, XiaoIce-style empathy), cooldown between sulks, and a frequency cap per week.
- **Persona-dependent conflict style (EMA coping).** Tsundere: indirect, denies being upset, problem-focused demands. Sweet: hurt/sad, emotion-focused, forgives fast. Funny: deflects with jokes, passive-aggressive teasing.
- **Scheduled relationship events from stored dates:** first-chat anniversary, day 7, day 30, day 100 (a common East Asian couple milestone, "100 ngày yêu"), tier promotions, user's birthday if disclosed. Also absence events: a WASABI-style boredom/loneliness value grows with absence and fires "missing you" or "slightly sulky about being ignored", scaled by persona and tier.
- **Replace the 8h-expiring `moodReason` with memory.** Keep the short-lived reason for current mood, but promote significant reasons (fights, reconciliations, milestones) to a persistent episodic memory list with emotion tags (Emotional RAG / ZifaMem / Sentipolis-style) so later turns can recall them.
- **Ethics (XiaoIce).** Avoid guilt-tripping for absence at high intensity, keep late-night nudges to sleep, and never claim to be human.

### Gaps
- No primary source fetched on Knapp's relational development model (coming together / coming apart stages) applied to agents. No research found on attachment-style modelling (secure/anxious/avoidant) in LLM companions.
- No empirical study found on "sulking"/conflict mechanics in AI companions and their effect on retention or wellbeing. Mechanisms above are extrapolations.
- Bickmore & Picard 2005 (TOCHI, "Establishing and maintaining long-term human-computer relationships") was not retrieved.

---

## 6. 2024–2026 LLM agents with persistent affect/relationship state, and evaluation of believability

### Takeaway
2024–2026 work converges on one pattern: LLM appraisal → numeric state in code (PAD/VAD, drives, closeness) → decay over time → emotion-tagged memory → verbalised state in the prompt. Evaluation is mostly LLM-as-judge (believability, continuity, empathy) validated against a human subset, plus small multi-week user studies. Ablations show decay and memory continuity matter most for perceived believability.

### Cited Findings
- **Sentipolis** (arXiv 2601.18027, 2026): PAD state, fast and slow updates, 120-min half-life decay, emotion-tagged memory, KNN open-vocabulary labels. Judged on Empathy, Appropriateness, Continuity, Believability, Communication and Social Rules by three LLM judges (inter-judge Spearman 0.895; human–LLM α 0.825). Continuity showed the largest gains (>150% on average for GPT-5.2). Believability gains depended on model capacity. — [Sentipolis](https://arxiv.org/html/2601.18027)
- **Auri/CTEM** (arXiv 2605.15812, 2026): energy, valence and arousal, 12 drives, memory, state-modulated personality, social relatedness 0→1. 96-user, 21-day field study. Memory continuity and a stable persona/tone were the top qualitative themes, and the no-affect baseline was criticised for "breaks in continuity". — [arXiv 2605.15812](https://arxiv.org/html/2605.15812)
- **ZifaMem** (arXiv 2607.17564, 2026) is structured memory for companions: rolling turn buffer, session summaries, episodic memories and a consolidated user model, with affect tags feeding retrieval for "emotional continuity". — [ZifaMem](https://arxiv.org/html/2607.17564v1)
- **H2HTalk** (arXiv 2507.03543, 2025): benchmark for LLMs as emotional companions (personality evolution, memory, support). — [H2HTalk](https://arxiv.org/html/2507.03543)
- **Emotional RAG** (2024): mood-congruent memory retrieval improves role-play agents. — [arXiv 2410.23041](https://arxiv.org/html/2410.23041v1)
- **VAD momentum overlay** (arXiv 2601.16087, 2026): momentum-updated latent affect with inertial bounds as an inference-time layer. Snippet only. — [arXiv 2601.16087](https://arxiv.org/pdf/2601.16087)
- **Emotional Cognitive Modeling with desire-driven optimization** (arXiv 2510.13195, 2025): PAD-based emotion features for LLM social-simulation agents. Decay not confirmed. — [arXiv 2510.13195](https://arxiv.org/pdf/2510.13195)
- **Persistent Personas?** (EACL 2026) and **Stable Personas** (2026): evaluation protocols for long-horizon persona fidelity, using dialogue conditioning at several truncation points and observer vs self-report ratings. — [arXiv 2512.12775](https://arxiv.org/abs/2512.12775); [arXiv 2601.22812](https://arxiv.org/html/2601.22812v1)
- **Survey:** "Intelligent Agents with Emotional Intelligence: Current Trends, Challenges, and Future Prospects" (arXiv 2511.20657, 2025). Not read in full. — [arXiv 2511.20657](https://arxiv.org/pdf/2511.20657)

### Inferences
- The app's architecture (LLM tag → numeric state → decay → prompt hint) already matches this pattern. The gaps vs. the literature:
  - No fast emotion layer.
  - No emotion-tagged long-term memory of relationship events.
  - Raw-ish state hints rather than vivid verbalisation.
  - Monotonic affection.
  - Static persona expression.
- **Cheap evaluation loop for a hobby app.** Script 30–100-turn simulated conversations (a user simulator LLM) covering an insult, an apology, a 3-day gap and a milestone. Score with an LLM judge on Continuity, Believability and in-character consistency, Sentipolis- and CharacterBench-style. Compare before and after changes such as decay rates and sulk rules.

### Gaps
- Most 2025–2026 papers are arXiv preprints, some with small or simulated evaluations and LLM judges. Few peer-reviewed long-term field studies of persistent-affect companions exist. Auri at 21 days and 96 users is the largest found.
- No 2024–2026 paper found that explicitly models discrete relationship *events* (fights, reconciliations, anniversaries) with evaluation.
- No Vietnamese-language or Vietnam-market specific research on companion affect models was found in this pass.
