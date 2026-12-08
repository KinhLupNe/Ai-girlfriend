# Computational Politeness, Social Status and Honorific Control for Dialogue Agents

Evidence-quality legend: [A] peer-reviewed main venue with numbers; [B] peer-reviewed workshop/abstract or arXiv with numbers; [C] arXiv/preprint, claims only or self-evaluated; [M] figure recalled from the primary paper, not re-verified this session (check before quoting).

## Brown & Levinson (distance, power, imposition): operationalisation in dialogue systems and LLM agents

### Takeaway
The B&L formula W(x) = D(S,H) + P(H,S) + R(x) (face-threat weight = social distance + hearer power over speaker + ranking of imposition; higher W -> more indirect/deferential strategy) is still the main computational scaffold. Systems either hand-set D and P from relationship type and estimate R per request, or ask an LLM to estimate all three. Cross-cultural studies show the three terms should be weighted, not simply summed.

### Cited Findings
- B&L formula: Wx = D(S,H) + P(H,S) + Rx; strategies ordered bald-on-record < positive politeness < negative politeness < off-record < don't do FTA (standard theory, Brown & Levinson 1987; summarized in) — [Zhao & Hawkins, EMNLP 2025](https://arxiv.org/html/2506.09391v2) [A]
- POLLy (2008) generated utterances under B&L constraints. In its cross-cultural perception study, people perceived power and social distance differently from what the theory predicts, so the variables need different weights instead of an unweighted sum — [AAAI Spring Symposium SS-08-04](https://cdn.aaai.org/Symposia/Spring/2008/SS-08-04/SS08-04-007.pdf) [B]
- Takahashi & Usami (TbiLLC 2025) set D and P by hand from relationship types (known/unknown, teacher/student) and had GPT-4o-mini estimate face-threat for 120 Japanese dialogues. They report a significant correlation between face-threat estimates and politeness level in 98 of 120 strategies — [abstract](https://events.illc.uva.nl/Tbilisi/Tbilisi2025/uploaded_files/uploadlibraryitem/abstracts/47.pdf), [slides](https://events.illc.uva.nl/Tbilisi/Tbilisi2025/uploaded_files/uploadlibraryitem/slides/47.pdf) [B]
- LLMs aged 70B+ reproduce several classic politeness effects in free production, but they over-use negative politeness (hedging, distancing) even where humans use positive, rapport-building strategies. The authors warn this can be misread in dialogue — [Zhao & Hawkins, EMNLP 2025](https://arxiv.org/html/2506.09391v2), [alphaxiv](https://www.alphaxiv.org/abs/2506.09391) [A]
- An LLM social-deduction agent study uses power, distance and imposition as control variables for politeness strategy and validates the manipulation with human review — [arXiv 2611.09768](https://arxiv.org/pdf/2611.09768) [C]

### Inferences
- For a companion: store per-person P (age/kinship rank relative to the user and the agent's role) and D (intimacy, which grows over time) as explicit profile fields. Estimate R per turn: a request or bad news is high, small talk is low. Map W to discrete register bands, not a continuous score. Hand-set P and D work better than letting the LLM infer them, as in Takahashi & Usami.
- Because LLMs default to negative politeness, the agent will sound too distant with the partner or a younger sibling unless low-W relations explicitly call for positive politeness (teasing, in-group terms, nicknames).
- Use weights (for example, P weighted above D for elders in hierarchical cultures). No source gives validated weight values.

### Gaps
- I found no published, validated numeric weights for D, P and R, and no end-to-end LLM companion that uses the formula with a user-study evaluation.

## Computational politeness: classifiers, politeness-controlled generation, LLM evaluations

### Takeaway
Politeness can be detected from a small set of strategy features (gratitude, hedges, "please", indirect questions, deference). Tag-and-generate transfer shows that politeness can be edited while keeping content. Modern LLMs can produce politeness well when prompted, but they skew toward formal, hedged styles.

### Cited Findings
- Danescu-Niculescu-Mizil et al. 2013 built the Stanford Politeness Corpus of Wikipedia and StackExchange requests and an SVM with B&L-inspired strategy features. [M] Reported in-domain accuracy is roughly 83.8% with linguistic features versus about 79.8% with bag-of-words, against a human ceiling of about 86.7%. Cross-domain accuracy is roughly 75-78%. The paper also found that politeness drops after editors gain power (promotion to admin) — [ACL 2013, arXiv 1306.6078](https://arxiv.org/abs/1306.6078) [A/M: verify numbers]
- Madaan et al. 2020 (Politeness Transfer: Tag and Generate) tag style-bearing phrases or insert slot tags, then generate the target style. They release about 1.39M sentences auto-labelled for politeness (Enron). Automatic and human evaluation show better content preservation than prior state of the art, with transfer accuracy matching or improving on it — [ACL 2020](https://aclanthology.org/2020.acl-main.169), [arXiv](https://arxiv.org/abs/2004.14257) [A]
- A survey places politeness/formality within style transfer theory — [arXiv 2110.15871](https://arxiv.org/pdf/2110.15871) [C]
- Prompt politeness affects LLM task performance across English, Chinese and Japanese, and Japanese keigo is treated as a separate respect and humility system — [Yin et al., arXiv 2402.14531](https://www.arxiv.org/pdf/2402.14531v2) [B]
- In Korean, larger LLMs give more accurate and friendlier answers to more polite request prompts. Smaller models (Mixtral, Solar) show no consistent pattern — [PACLIC 2024](https://aclanthology.org/2024.paclic-1.86) [B]

### Inferences
- A lightweight politeness or formality classifier, whether feature-based or fine-tuned, is a cheap output validator that can run on every reply.
- The tag-and-generate idea carries over as a post-edit step: find the register markers (address term, sentence ending, pronouns), then rewrite only those slots to match the target register.

### Gaps
- I did not get exact current-LLM scores on the Stanford Politeness Corpus this session.

## Honorific/speech-level control in Korean and Japanese LLMs

### Takeaway
Most work is evaluation. The reusable recipe is: (1) fix each speaker's level explicitly, conditioned on relationship; (2) validate with morphological or rule-based checks plus a classifier, because LLM judges confuse neighbouring levels; (3) re-anchor when the register drifts.

### Cited Findings
- KoCoSa (GPT-4 dialogue generation) used a pre-trained formality classifier to fix each speaker's politeness level and fed it into the prompt, because switching between formal and informal speech makes Korean dialogue unnatural — [arXiv 2402.14428](https://arxiv.org/pdf/2402.14428) [B]
- NormGenesis reports speech-level mismatches in generated Korean dialogue. It attributes them to token-level decoding that lacks discourse-level awareness of speaker roles and relationships — [arXiv 2509.18395](https://arxiv.org/pdf/2509.18395) [A, EMNLP 2025]
- LoCar (in-vehicle assistants) found that LLM judges cannot reliably tell close speech levels apart, especially deferential hapsyo. It combines rule-based suffix filtering with LLM judgment, because contextual reasoning alone is insufficient without enforced morphological cues — [arXiv 2605.21086](https://arxiv.org/pdf/2605.21086) [C]
- Banking-dialog resource work collapses Korean hearer honorifics into 4 categories because several levels are rare in contemporary use — [arXiv 2605.10241](https://arxiv.org/pdf/2605.10241) [C]
- StyleKQC is a formal/informal parallel corpus of Korean questions and commands, with transfer based on sentence-ending politeness suffixes — [arXiv 2103.13439](https://arxiv.org/pdf/2103.13439) [B]
- GPT surprisal is only a coarse indicator of Korean subject honorification and misses socio-pragmatic constraints — [CogSci, eScholarship](https://escholarship.org/uc/item/3qr6901w) [B]
- Sekizawa & Yanaka 2023 built a Japanese honorific conversion task conditioned on social relationships. Fine-tuned GPT-3 outperformed prompting on context-aware conversion — [*SEM 2023](https://aclanthology.org/2023.starsem-1.5/) [A]; an extended version notes models still fail on complex sentence structures — [JNLP 31(3)](https://www.jstage.jst.go.jp/article/jnlp/31/3/31_1292/_article/-char/en) [A]
- JaSocial (LREC 2026) evaluates LLM-written Japanese emails for contextually appropriate honorifics with an automatic scorer and releases its code — [LREC 2026](https://aclanthology.org/2026.lrec-1.154/) [A, details not read]

### Inferences
- Language-agnostic recipe: represent register as a small discrete set (for example 3-4 levels plus an address-term/pronoun pair per person). The model is weak at inferring this, so pass it in the prompt rather than asking the model to infer it. Validate output with a deterministic lexicon or regex check on markers (sentence-final particles, pronouns, kinship address terms), with a classifier as backup, and regenerate or post-edit on mismatch. This transfers directly to languages such as Vietnamese, where kinship pronouns (anh/chị/em/cô/chú/bác/ông/bà) encode status.
- Fine-tuning, or few-shot with relationship-labelled examples, beats a bare instruction (Sekizawa & Yanaka).

### Gaps
- I found no paper that measures speech-level drift rate over long multi-turn Korean/Japanese chats with numbers, and no method trained specifically for per-speaker level consistency.

## Register consistency over long conversations (drift)

### Takeaway
Persona and register drift over many turns is well documented in general. A cheap anchoring exchange restores register. No honorific-specific drift study was found.

### Cited Findings
- ContextEcho finds drift across ten organizations' setups. Context compaction does not reliably reset it, but a single-shot anchor exchange restores the deployed register without retraining — [arXiv 2605.24279](https://arxiv.org/pdf/2605.24279) [C]
- Persona fidelity fades over extended interactions, and persona responses converge toward the baseline assistant — [arXiv 2512.12775](https://arxiv.org/html/2512.12775v1) [C]
- Multi-turn RL improves consistency when simulating personas — [arXiv 2511.00222](https://arxiv.org/pdf/2511.00222) [C]

### Inferences
- Re-inject a per-addressee "register card" (address term, self-reference, level, 1-2 example lines) each turn or after context compaction, and check every output with the validator above.

### Gaps
- There are no quantitative drift numbers for honorific systems specifically.

## Social norm grounding for agents

### Takeaway
Norm resources work best when norms are situational and conditioned on frames (setting, roles, attributes) rather than flat rules. Exemplar-guided generation with explicit violation-and-repair examples is the newest dialogue-level approach.

### Cited Findings
- NormBank: 155k situational norms, each inside a sociocultural frame (setting, roles, attributes, constraints), with 63k unique constraints from a taxonomy. Norms are non-monotonic: changing the frame can cancel an inference. Neural models can extend its coverage. Data is released (SALT-NLP/normbank) — [ACL 2023](https://aclanthology.org/2023.acl-long.429), [arXiv](https://arxiv.org/abs/2305.17008v1) [A]
- Social-Chem-101 uses free-text rules-of-thumb, in contrast to NormBank's situational frames — described in [CoNLL 2024](https://aclanthology.org/2024.conll-1.3.pdf) [A]
- NormGenesis: 10,800 dialogues in English, Chinese and Korean with turn-level labels for norm adherence, intent and emotion. It uses exemplar-guided generation and a "Violation-to-Resolution" dialogue type for repair after a norm breach. Gains come from the authors' own human and LLM evaluations, with no independent replication — [EMNLP 2025](https://aclanthology.org/anthology-files/pdf/emnlp/2025.emnlp-main.1715.pdf) [A/C for gains]
- NormSAGE discovers norms on the fly from multilingual conversations by prompting LLMs — [arXiv 2210.08604](https://arxiv.org/pdf/2210.08604) [B]
- Iranian social-norm classification (for example "can I introduce my boyfriend to my grandmother?") shows LLMs vary on culture-specific family norms — [arXiv 2406.09123](https://arxiv.org/pdf/2406.09123) [B]

### Inferences
- Rules vs examples: use hard rules for the discrete, verifiable part (address terms and level per person) and few-shot exemplars, including violation-and-repair examples, for the soft part (topics to avoid with a partner's parent, how much teasing a sibling accepts). Frames such as {addressee role, setting, who else is present} let one norm override another, as when the partner is addressed in front of their parents.
- A repair behavior is worth building in: when the agent uses the wrong register, it should acknowledge the slip and correct it (NormGenesis's Violation-to-Resolution pattern).

### Gaps
- I found no head-to-head numbers comparing rule-based and exemplar-based norm representations for register control, and no culture-aware companion evaluation that covers family hierarchy.
