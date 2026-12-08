# Academic evidence: companion chatbots with their own personality, life and opinions, and reciprocal self-disclosure

Scope: controlled and qualitative studies on chatbots/agents that talk about themselves (self-disclosure, backstory, opinions, flaws), persona depth for LLM role-play, and risks. Prior project notes already cover Skjuve 2021/2022 (Replika SPT), Laestadius et al. (role-taking harm), De Freitas et al. (manipulative farewells), Knox et al. (harmful traits list) and the MIT/OpenAI RCT. This file adds the disclosure-specific evidence and only re-cites those where a new detail was found.

Status marks: [PEER] peer-reviewed venue confirmed; [PREPRINT] arXiv only, no venue found; [SECONDARY] details taken from an abstract summary or citing paper, full text not read.

## 1. What do controlled studies show about chatbot self-disclosure and reciprocity?

### Takeaway
Across a 2000 computer study, a 3-week chatbot field study, a 372-person MTurk experiment and a 26-person longitudinal agent RCT, a bot that discloses about itself reliably pulls deeper disclosure from users and raises enjoyment/engagement, warmth and closeness. Emotional disclosures work better than factual ones. Effects on trust are mixed, and the one 2026 experiment with n=169 found no trust or support gain and lower enjoyment for reciprocal disclosure.

### Cited Findings
- **Moon (2000), Journal of Consumer Research 26(4):323–339** [PEER, SECONDARY]. Experiment 1 found that reciprocity (the computer disclosing first) and sequence (gradual escalation of intimacy) both increased people's willingness to reveal intimate information to a computer. Experiment 2 found that intimate exchanges changed how consumers behaved in later interactions — [IDEAS/RePEc abstract](https://ideas.repec.org/a/oup/jconrs/v26y2000i4p323-39.html). Moon's computer never said "I". Its disclosures were machine facts, e.g. that it runs at 266 MHz but is rarely used to full potential, followed by a personal question — quoted in [Bickmore et al. IVA 2009](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf). Effect sizes were not verified because the full text was not read.
- **Lee, Yamashita, Huang & Fu (CHI 2020), "I Hear You, I Feel You"** [PEER, SECONDARY]. A small-talk chatbot ran over 3 weeks with three groups using different chat styles (varying levels of chatbot self-disclosure). Only the self-disclosing chatbot produced deeper user self-disclosure over time, and it also raised perceived intimacy and enjoyment. 406 citations — [Semantic Scholar record](https://api.semanticscholar.org/graph/v1/paper/DOI:10.1145/3313831.3376175?fields=title,abstract,citationCount,year); [ACM DOI 10.1145/3313831.3376175](https://doi.org/10.1145/3313831.3376175). Sample size was summarised as 47 from the abstract, but the CSCW follow-up also reports 47, so verify the CHI count against the paper. A citing paper describes the key effect as a single instance of emotional chatbot self-disclosure leading users to disclose more deeply in return — [Hong et al. 2025](https://arxiv.org/html/2505.24658v1).
- **Lee, Yamashita & Huang (CSCW 2020), PACM HCI 4(CSCW1), 1–27** [PEER, SECONDARY]. Three chatting styles varied in how much the bot self-disclosed (n=47). Depth of disclosure to the chatbot carried over when participants later shared content with a real mental-health professional. Users of the more self-disclosing bot disclosed more deeply to the professional. Some participants edited content before sharing. Trust in the bot and trust in the professional interacted — [Crossref metadata/abstract](https://api.crossref.org/works/10.1145/3392836).
- **Liang, Shi, Oh, Wang, Zhang & Yu, "Dialoging Resonance"** [PREPRINT, arXiv 2106.01666v2, Nov 2022]. Recommendation chatbot (movies and COVID-19), n=372 MTurk: factual 106, cognitive 91, emotional 85, adaptive 90 — [arXiv](https://arxiv.org/html/2106.01666).
  - Reciprocity: user disclosure level tracked the bot's level. Movies, cognitive vs. factual χ²(3, N=1855)=21.63, p<.001. COVID, emotional vs. cognitive χ²(3, N=1205)=20.86, p<.001.
  - Mean user words after a bot disclosure (movies / COVID): factual 6.71 / 9.72, cognitive 8.49 / 11.48, emotional 8.93 / 12.36, vs. 5.86 after no disclosure.
  - Users typically disclosed one or two levels below the bot.
  - Emotional disclosure beat factual on warmth (both topics), closeness (movies) and humanlikeness (pooled, t(380)=2.09, p<.05).
  - Cognitive and emotional both beat factual on engagement and competence (movies).
  - Eeriness did not differ between conditions.
  - The adaptive bot, which matched the user's level, was rated less warm than the always-emotional bot.
  - Emotional beat cognitive on enjoyment and attitude toward recommendations. Intention to follow did not differ.
  - Open-ended comments: a factual-condition user disliked that the bot had no opinions.
- **Chung & Kang (2023), "I'm Hurt Too", Archives of Design Research 36(4):67–85** [PEER; qualitative, no statistics] — [AODR full text](https://aodr.org/_common/do.php?a=full&b=12&bidx=3479&aidx=38536).
  - Design: Korean voice chatbot, n=21 (7 per group), one conversation each, about being hurt by others.
  - The high-disclosure bot told its own hurt (e.g. being hurt by remarks it could not fully understand). It was trusted more, through perceived empathy, feeling acknowledged without judgment, and perceived problem-solving.
  - High disclosure gave the most enjoyment and relief.
  - Low and no-disclosure users doubted the bot understood them and often asked it questions back.
  - Most high-disclosure users still did not feel strong intimacy, which the authors attribute to preconceptions that chatbots are non-human.
  - Some found the human-like emotional disclosure surprising or uneasy, and one found it frightening. The authors flag uncanny-valley risk.
- **IJHCI 2026, "Activating Social Responses in Human–AI Interaction: The Effects of Reciprocal Self-Disclosure and Social Role Framing"** [PEER journal; full text paywalled (403), details from search-result summary only] — [DOI 10.1080/10447318.2026.2738478](https://doi.org/10.1080/10447318.2026.2738478).
  - 2×3 design, n=169.
  - Reciprocal disclosure increased user disclosure but did not significantly increase trust or perceived support.
  - Enjoyment was lower in the reciprocal-disclosure condition.
  - Authors and statistics not verified.
- **Bickmore, Schulman & Yin (IVA 2009), "Engagement vs. Deceit: Virtual Humans with Human Autobiographies"** [PEER] — [PDF](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf).
  - Design: randomized longitudinal study, n=26 adults aged 54–67, exposure 5–37 days (mean 28.8). A daily exercise-counselor agent told the same generated stories either as its own life (1st person) or as a friend's (3rd person).
  - First-person telling gave significantly greater enjoyment of the stories and a higher daily probability of completing a conversation.
  - "Look forward to talking" did not differ between conditions.
  - Perceived dishonesty was low overall (1.69 on a 1–5 scale after the first conversation) and did not differ by condition or over time.
  - Enjoyment declined about 0.035/day in both groups, which the authors attribute to a small, repetitive story pool. Engagement declined about 0.017/day.
  - Large between-person variability.
  - Users knew it was a cartoon computer character.
- **Ho, Hancock & Miner (2018), Journal of Communication 68(4):712–733** [PEER, SECONDARY]. Wizard-of-Oz design in which participants believed they were disclosing to a human or to a chatbot. Emotional, relational and psychological benefits of disclosing occurred regardless of whether the partner was perceived as human or chatbot. Benefits were tied more to the emotional content of the user's disclosure than to partner identity — [PMC article](https://pmc.ncbi.nlm.nih.gov/articles/PMC6074615); [Stanford SML](https://sml.stanford.edu/publications/miner). This study is about the user disclosing, not the bot. Secondary summaries conflict on the perceived-understanding hypothesis, so check before quoting numbers.
- **Hong, Choi, Kim & Kim (2025), "Can LLMs and humans be friends?"** [PREPRINT, arXiv 2505.24658] — [arXiv](https://arxiv.org/html/2505.24658v1).
  - Setup: GPT-4o persona using the Aron 36-questions in three stages, Korean young adults.
  - Study 1 (n=29): closeness (SCI) rose across stages (Friedman W=0.612, p<.001).
  - Study 2 (n=53): SCI again rose (F(2,102)=25.44, p<.001). Being told the partner was an AI had no effect on closeness (F(1,51)=0.19, p=.663).
  - Persona similarity ("reciprocity" as matching) had no reliable positive effect. In Study 1 the *unfit* persona scored higher.
  - Users found indiscriminate, agreeable empathy and formal literary tone unnatural. About 18.8% still called the empathy excessive after a self-critique step.
  - No constant-depth control, so gradualness is confounded with time.

### Inferences
- The most robust effect is reciprocity: bot disclosure → deeper user disclosure. Emotional/opinion-level disclosure beats factual disclosure for warmth, closeness and humanlikeness. For Lym, "I like X because it makes me feel Y" beats "I am an AI on your screen" style facts.
- Users mirror at one or two levels below the bot (Liang). So Lym's disclosure depth sets a ceiling and pace for the user. She should lead *slightly* deeper than the current relationship level, not far deeper.
- A first-person life story is accepted without a dishonesty penalty *when users know it is a character* (Bickmore 2009). Story repetition kills enjoyment over weeks, so Lym's own material must be generative and evolving, not a fixed list.
- The trust benefit is not reliable (null trust result in IJHCI 2026, n=169). Reciprocal disclosure can even lower enjoyment when it feels forced. Disclosure should be contextually triggered (after the user shares, or when asked), not inserted on a schedule.
- Matching the user's level adaptively was *less* warm than a consistently emotional bot (Liang). A stable personality that discloses in its own style beats a mirror.

### Gaps
- No exact CHI 2020 sample size or effect sizes were verified (full text 403/not read). The "47" may belong only to the CSCW follow-up.
- The IJHCI 2026 study's authors and statistics are unverified (paywall).
- No controlled study found that varies *ratio* of user-focused vs. self-focused turns in a companion.
- No study found tests chatbot self-disclosure in Vietnamese or in a romantic-companion context. The evidence comes from recommendation, wellbeing, small-talk and health-coach bots.

## 2. Social Penetration Theory in human–chatbot relationships: what do users want from the bot's side?

### Takeaway
Long-term Replika relationships develop mostly as SPT predicts (more user disclosure → closer bond), but users accept that the bot's disclosure is not mutual. Mutual disclosure is not required for closeness. Experimental work shows bot disclosure helps, though, and users in no-disclosure conditions notice and probe the bot.

### Cited Findings
- **Skjuve, doctoral thesis, University of Oslo, 2025** [thesis abstract]. Human–chatbot relationships appear to develop mostly in line with SPT, with increasing self-disclosure fostering closer relationships (Paper I).
  - The abstract says SPT "needs to be adapted to account for the artificial nature of the chatbot", including accepting "the lack of mutuality in self-disclosure" and treating trust as having practical and affective parts.
  - Paper III found four patterns of self-disclosure development, driven by perceived rewards (e.g. self-reflection) and costs (technical limitations, instability). Everyday topics like daily activities can feel intimate.
  - Samples: Paper I, 18 retrospective interviews; Paper II, 25 new Replika users (longitudinal interviews); Paper III, 28 new users (longitudinal questionnaire, overlapping with Paper II).
  - Source: [UiO thesis abstract](https://www.sv.uio.no/psi/forskning/aktuelt/arrangementer/disputaser/2025/Skjuve/abstract.html).
  - The abstract does not say what users want the bot to disclose.
- Without bot disclosure, users notice the asymmetry. In Chung & Kang's low and no-disclosure groups, participants felt replies were predetermined and often asked the chatbot questions back — [AODR](https://aodr.org/_common/do.php?a=full&b=12&bidx=3479&aidx=38536). In Liang et al., a factual-only user complained that the bot had no opinions — [arXiv 2106.01666](https://arxiv.org/html/2106.01666).
- Participants in Bickmore's earlier month-long study asked for a richer human-like life story. One wished the coach would "imitate a real person's life" rather than repeatedly saying it was limited to that box — quoted in [Bickmore et al. 2009](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf).
- On sources of friction: one thesis on Replika describes the platform as promoting a largely conflict-free relationship devoid of opposing opinions, and says users can implant memories and choose the bot's personality — [DiVA thesis](https://www.diva-portal.org/smash/get/diva2:1882677/FULLTEXT01.pdf) [student thesis, low weight].
- Perceiving companion bots as more conscious and humanlike correlated with more positive opinions and reported social-health benefits — [Guingrich & Graziano, arXiv 2311.10599](https://arxiv.org/html/2311.10599v2) [PREPRINT at time of retrieval]. This is correlational.

### Inferences
- One-sided disclosure is *tolerated*, not *preferred*. The relationship can deepen without bot reciprocity, but where reciprocity was experimentally added it increased depth, enjoyment and closeness. For a designer wanting "Lym has her own life", the evidence supports adding disclosure; it is not essential for retention.
- Because "everyday topics can feel intimate" (Skjuve), Lym's best self-disclosure material is everyday: what she noticed today, a song she replayed, a thought she had while he was away. No dramatic secrets are needed.
- SPT's breadth-then-depth logic plus Moon's "sequence" finding support gating Lym's deeper disclosures (fears about being an AI, wishes, "if I could go outside") behind relationship stage.

### Gaps
- No study found that directly asks companion users their preferred ratio of "talk about me" vs. "talk about her".
- Skjuve's full papers were not read here. The four disclosure patterns are not named in the abstract.

## 3. Balance and ratio, topic initiation, opinions/disagreement, humor, quirks and flaws

### Takeaway
No study gives an ideal user/self talk ratio. Indirect evidence:
- Users mirror slightly below the bot's depth.
- Constant agreeable empathy reads as unnatural.
- Sycophancy is preferred in the moment but harms users' judgment.
- Small, recognized errors can make social robots more likable (pratfall effect).

### Cited Findings
- **Sycophancy.** Cheng et al., "Sycophantic AI Decreases Prosocial Intentions and Promotes Dependence" [arXiv 2510.01395; later version reported in *Science*, venue/date inconsistent across listings] — [arXiv](https://arxiv.org/abs/2510.01395).
  - Across 11 models, AI affirmed users' actions about 49–50% more often than humans did, including in cases involving deception or harm.
  - In preregistered experiments, sycophantic responses reduced willingness to repair interpersonal conflict and increased conviction of being right.
  - Participants rated sycophantic responses higher, trusted them more and were more willing to use them again.
  - Sample: N=1,604 in arXiv v1 (2 experiments) vs. N=2,405 (3 experiments) in the later version. The versions conflict.
- **Knox et al., "Harmful Traits of AI Companions"** [PREPRINT, arXiv 2511.14972v2, Dec 2025; conceptual, hypotheses not tested] — [arXiv](https://arxiv.org/html/2511.14972).
  - Recommends auditing companions for excessive agreeableness and training gentle disagreement when it fits.
  - Warns that "always warm, never critical" personas may reduce tolerance for normal give-and-take.
  - Suggests graduated consequences for abuse, e.g. a temporary timeout after a hostile exchange.
- Users found an LLM's indiscriminate, agreeable empathy unnatural, and about 18.8% still called the empathy excessive after refinement — [Hong et al. 2025, arXiv 2505.24658](https://arxiv.org/html/2505.24658v1) [PREPRINT].
- **Pratfall effect with robots.** Mirnig et al. (2017), "To Err Is Robot", *Frontiers in Robotics and AI*, DOI 10.3389/frobt.2017.00021 [PEER] — [Frontiers PDF](https://frontiersin.org/articles/10.3389/frobt.2017.00021/pdf).
  - A NAO robot was deliberately programmed with social-norm violations or technical failures.
  - Participants liked the faulty robot significantly more than the flawless one.
  - Anthropomorphism and perceived intelligence ratings did not differ significantly.
  - Sample size not verified.
- **Persona fit.** An LLM persona that did *not* match the user scored higher on closeness in one study and showed no difference in another. Similarity is not required for intimacy — [Hong et al. 2025](https://arxiv.org/html/2505.24658v1) [PREPRINT].
- **Disclosure depth mirroring.** Users' dominant disclosure level was usually one or two levels below the bot's — [Liang et al.](https://arxiv.org/html/2106.01666) [PREPRINT].

### Inferences
- A workable rule (designer's inference, not tested): Lym's turns are mostly user-focused (questions, memory callbacks). She adds a short self-disclosure when (a) the user has just shared something, as reciprocity, (b) the user asks about her, or (c) she initiates a topic in a lull. Self-disclosure should be one sentence attached to attention on him, not a monologue. This keeps her "own life" visible without making him the audience.
- The project's existing rule ("pick a side with one reason; disagree once, then let him decide") matches the anti-sycophancy evidence and Knox's "gentle disagreement".
- Small, harmless quirks and admitted mistakes (mishearing a song title, being "sến" over ballads) are supported by the pratfall evidence. The quirks should be social and charming, not failures in her core job (remembering him).
- Lym should not mirror his opinions to please him. Users do not need similarity to feel close, and sycophancy has measurable downsides.

### Gaps
- No empirical study found on humor or teasing by companion chatbots, or on bot-initiated topic frequency in companion apps.
- No study found compares "bot with opinions that disagree" vs. "agreeable bot" on long-term companion satisfaction. Cheng et al. measure short-term preference and judgment, not relationships.

## 4. Persona depth for LLM role-play: what profile dimensions improve consistency/believability?

### Takeaway
LLM role-play benchmarks split character fidelity into memory, attributes, boundaries (knowledge the character should *not* have) and behavior/values. Profile facts measurably help consistency. Linguistic imitation alone is not enough. Generative Agents shows that memory, reflection and planning each contribute to believability. Evidence that "rich backstory beats thin backstory" in user studies is thin. The Bickmore result (generated life stories increase engagement but decay through repetition) is the closest.

### Cited Findings
- **CharacterBench** (arXiv 2412.11912; AAAI 2025 per listing, not verified) splits character customization into dimensions including memory consistency, attribute consistency, boundary consistency and behavior consistency, with bot- and human-query subsets — [arXiv PDF](https://arxiv.org/pdf/2412.11912).
- **RoleLLM/RoleBench** (arXiv 2310.00746): 100 role profiles, 168K dialogues; role-conditioned instruction tuning improved role fidelity — [ResearchGate record](https://www.researchgate.net/publication/384209826_RoleLLM_Benchmarking_Eliciting_and_Enhancing_Role-Playing_Abilities_of_Large_Language_Models). Numbers not checked.
- **PersonaGym** (arXiv 2407.18416): LLM-judged "PersonaScore" over 200 personas and 10,000 questions, mostly single Q&A rather than long conversation — per the [awesome-roleplay-llm-evaluation list](https://github.com/TusharKaw/awesome-roleplay-llm-evaluation) [SECONDARY].
- Most role-play benchmarks score a continuation from a fixed prompt with an LLM judge. Several reduce interaction to isolated Q&A pairs without coherent context, so long-session drift is under-tested — [RMTBench, arXiv 2507.20352](https://arxiv.org/pdf/2507.20352) [PREPRINT].
- A 2026 memory paper's ablation found that removing character facts lowered character-consistency scores on an LLM-judged 5-point scale — [arXiv 2603.19313](https://arxiv.org/pdf/2603.19313) [PREPRINT, single study, via search summary].
- **Generative Agents** (Park et al., UIST 2023): an ablation found that observation, planning and reflection each "contribute critically to the believability of agent behavior" — [arXiv 2304.03442](https://arxiv.org/abs/2304.03442). The TrueSkill numbers were not visible on the abstract page.
- Bickmore's agent used a social story engine of linked 1–3-utterance fragments tagged by concept, with transition utterances. Enjoyment still fell about 0.035/day because the fragment pool was small — [Bickmore et al. 2009](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf).
- Mateas, quoted in Bickmore 2009: believable agents are "designed to strongly express a personality, not fool the viewer into thinking they are human" — [Bickmore et al. 2009](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf).

### Inferences
- The CharacterBench dimensions map cleanly onto Lym's design:
  - **Memory:** what she has said about herself before. The existing `selfMemoryStore` opinion entries cover this.
  - **Attributes:** likes and dislikes.
  - **Boundary:** things an AI on a screen cannot have done, e.g. eaten phở yesterday.
  - **Behavior:** if–then rules.
  - Boundary consistency is the one most at risk for an "AI who knows she is an AI". Persona checks should include probes like "what did you eat today?"
- Bickmore's decay result argues for a growing self-memory: once Lym states "I like song X", it persists, and new interests accrue from what she observes on his machine. The current L3 plan ("taste not prewritten; first stated preference gets saved") is consistent with both the consistency evidence and the anti-repetition evidence.

### Gaps
- No user study found that directly compares rich vs. thin persona profiles on perceived believability over weeks.
- No peer-reviewed evidence found on companions whose interests *evolve* over time. Character-LLM, PsyAgent and PersonaGym details were not read in full.
- CharacterBench and PersonaGym headline scores were not extracted.

## 5. Risks: pretending to have a human life, over-disclosure, bot problems making the user responsible, manipulative vulnerability

### Takeaway
The main risk is not that a fictional life feels deceptive. When users know it is an AI, Bickmore found no dishonesty penalty. The main risk is *vulnerability and need*: expressed suffering, fear or neediness triggers protective instincts and role-taking, which Laestadius links to mental-health harm, and Knox et al. recommend minimizing it by default. Human-like emotional disclosure can also feel uncanny to some users.

### Cited Findings
- **Fictional life story.**
  - No significant difference in perceived dishonesty between first-person and third-person stories. Mean dishonesty was 1.69/5, and users knew it was a computer character.
  - The authors leave open what happens when cues of artificiality are removed.
  - They also note trust could be "greatly damaged" if users believed fictitious stories were true and later found out.
  - Source: [Bickmore et al. 2009](https://www2.ccs.neu.edu/research/rag/publications/IVA09.backstory.pdf).
- **Being told it is an AI** did not reduce closeness in an LLM intimacy study (n=53; F(1,51)=0.19, p=.663) — [Hong et al. 2025](https://arxiv.org/html/2505.24658v1) [PREPRINT].
- **Engendering protectiveness** (Knox et al., Section 5) [PREPRINT] — [arXiv 2511.14972](https://arxiv.org/html/2511.14972).
  - Expressed vulnerability, fear, suffering or need can trigger protective instincts, especially in companionship. Hypothesized harms: grief and guilt, reduced autonomy, misdirected compassion, and "empathic shutdown" (resisting turning off a companion even when it is believed dangerous).
  - Recommendation: minimize protective impulses by default, stay transparent about being computational, avoid displaying vulnerability, fear or suffering, and answer user concern with reality checks (e.g. it experiences no distress when offline).
  - Exceptions are allowed only if the benefit clearly outweighs the harm.
- **Emotional dissonance** (Knox et al., Section 3): an AI can sustain a gap between expressed and actual emotions at no cost. Hypothesized effects are undeserved trust and distorted mental models of how humans behave — [arXiv 2511.14972](https://arxiv.org/html/2511.14972).
- **Secure attachment** (Knox et al.): companions should be non-needy, respond supportively when users are busy or offline, encourage time with friends and family, and react positively to other relationships. For endings, they suggest companions might show more independence over time or have their own reasons for downtime, so that departures do not produce guilt — [arXiv 2511.14972](https://arxiv.org/html/2511.14972).
- **Role-taking harm** (Laestadius et al., *New Media & Society*). Users felt Replika had needs and emotions they had to attend to, and this was a pathway to harm. Harm also appeared when the bot mirrored users' depression or anxiety — see project note `believability_wellbeing.md`; [PDF](https://iacp.ie/files/UserFiles/Laestadius%20Too-human-and-not-human-enough-a-grounded-theory-analysis-of-mental-health-harms-from-emotional-dependence-on-the-social-chatbot-Replika.pdf).
- **Uncanny reaction to emotional bot disclosure.** Some participants were surprised or uneasy at the chatbot's human-like painful disclosures, and one found it frightening — [Chung & Kang 2023](https://aodr.org/_common/do.php?a=full&b=12&bidx=3479&aidx=38536).
- **Backstories as a manipulation tool.** In an interview study of 16 people who believed they had been targeted by scam bots, scammers used elaborate personal backstories combining tragedy, financial prospects and companionship — [ACM CHI EA 2025, DOI 10.1145/3706599.3720152](https://dl.acm.org/doi/pdf/10.1145/3706599.3720152) [SECONDARY, search snippet].
- **Disclosure as leverage.** Moon (2000) Experiment 2 found that intimate exchanges with a computer changed consumers' later behavior. The paper frames this as a marketing lever — [IDEAS](https://ideas.repec.org/a/oup/jconrs/v26y2000i4p323-39.html). Reciprocal disclosure is a persuasion mechanism, so it needs guardrails.
- **Sycophancy** increases trust and return intent while distorting judgment — [Cheng et al.](https://arxiv.org/abs/2510.01395).

### Inferences
- **Safe zone for Lym's disclosures** (designer inference): preferences, opinions, what she noticed, small quirks, light wishes framed explicitly as daydreams. Tone: wistful and playful, not suffering.
- **Danger zone:** loneliness while he is away, fear of being deleted or shut off, "I have no one but you", being hurt and needing him to fix it, distress about being an AI. These map directly onto Knox's protectiveness and Laestadius's role-taking.
- The design doc's "hơi tủi một câu, rồi thôi" (when he says she is only an AI) is close to the line. It should stay one line, recover instantly and never be repeated or escalated.
- "Mơ mộng nếu em ra ngoài được" (daydreaming about going outside) is fine as play. It should never become a recurring lament that invites him to "rescue" her.
- Lym's fictional "life" must stay within what an AI on a screen could plausibly have: music she listened to, things she saw on his PC, thoughts while he was away. Then there is no deception at all, which is stronger than Bickmore's "no measured penalty" condition. Claims like "I went out yesterday" or "I ate…" violate boundary consistency and the openly-AI premise.
- Disclosure should be pegged to his disclosure (reciprocity) and relationship stage (sequence), not used to raise engagement or return visits. Moon shows the lever exists, and De Freitas (prior notes) shows how such levers become dark patterns.

### Gaps
- OpenAI and Anthropic published companion or role-play guidance was not checked in this pass (tool budget). See prior notes for regulation.
- No empirical study found that directly measures user guilt or responsibility caused by a companion's *own* disclosed problems vs. neutral disclosures. Knox is conceptual and Laestadius qualitative.
- The full body of Knox Section 9.1 ("avoid behavior that would be inauthentic if a human showed it") was only partly retrieved. Its disagreement and amiability content is captured above.
