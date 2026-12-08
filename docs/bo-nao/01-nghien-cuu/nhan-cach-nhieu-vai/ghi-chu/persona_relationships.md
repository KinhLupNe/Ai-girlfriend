# Stable persona core + per-relationship behavior in LLM agents

Evidence-quality legend: [V] = verified by fetching the primary source this session; [U] = taken from the model's background knowledge or a search snippet, NOT re-verified this session. Treat [U] as a lead to check.

## Q1. SOTOPIA / SOTOPIA-pi: relationship encoding, 7 dimensions, LLM failures

### Takeaway
SOTOPIA encodes relationships as one of 5 discrete types, and the type controls which parts of the other person's profile an agent can see. Relationship is also one of 7 evaluation dimensions, scored -5..5. On hard scenarios GPT-4 matched humans on relationship, social rules and believability. It lagged humans on goal completion, was verbose, compromised too readily, and leaked secrets.

### Cited Findings
- [V] Relationship types: family, friend, romantic, acquaintance, stranger. Scenarios require certain types (a family dinner needs family) — [SOTOPIA, Zhou et al., ICLR 2024](https://arxiv.org/html/2310.11667v2)
- [V] Visibility depends on the relationship. Family, friend and romantic partners see the whole profile except secrets. Acquaintances see name, occupation, pronouns and public info. Strangers see nothing. Agents never see each other's goals — [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- [V] Character profile fields: name, gender, age, occupation, pronouns, Big Five traits, moral values, Schwartz values, decision-making style, secret info, public info — [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- [V] SOTOPIA-EVAL dimensions and ranges:
  - Goal: 0..10
  - Believability: 0..10
  - Knowledge: 0..10
  - Secret: -10..0
  - Relationship: -5..5
  - Social rules: -10..0
  - Financial/material: -5..5

  Source: [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- [V] SOTOPIA-hard scores, GPT-4 vs. human (with GPT-4 partner) vs. human-human. None of these differences is significant:

  | Dimension | GPT-4 | Human (GPT-4 partner) | Human-human |
  |---|---|---|---|
  | Relationship | 0.70 | 0.80 | 0.60 |
  | Social rules | 0 | -0.10 | -0.60 |
  | Believability | 9.25 | 9.10 | 9.15 |

  Only goal completion differed significantly: humans 6.15 and 5.95 vs. GPT-4 4.85. Source: [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- [V] Failures:
  - GPT-4 turns averaged about 45.5 words vs. 16.8 for humans, and GPT-4 often parroted the partner's words.
  - It compromised early and held its goals less firmly than humans.
  - All models had negative Secret and Social-rules scores. In one example GPT-4 revealed a secret in its opening turn.
  - Llama-2-70b and MPT-30b broke character.

  Source: [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- [U] SOTOPIA-pi (Wang et al., ACL 2024) trains on GPT-4-filtered interactions (behavior cloning plus self-reinforcement). A 7B model reportedly approached GPT-4 on goal completion and improved safety. The paper also reported that GPT-4-as-judge overestimates the scores of models trained on its own outputs — [arXiv 2403.08715](https://arxiv.org/abs/2403.08715)

### Inferences
- For the companion, reuse SOTOPIA's idea that the relationship type gates disclosure. The owner's private facts become "secrets" that family members cannot see unless granted. Secret leakage is a documented LLM weakness, so enforce this in code by not putting those facts into the prompt, rather than relying on instructions alone.
- Believability and relationship scores sit near the ceiling for frontier models. The weak points are verbosity, over-accommodation and leaks, so evaluate those.

### Gaps
- SOTOPIA has no "elder" relationship type. Elder-specific norms (e.g., Vietnamese honorifics) need custom social rules.

## Q2. Generative Agents and Humanoid Agents: per-person relationship state

### Takeaway
Generative Agents store relationships implicitly, as retrievable memories and reflections about each person. Humanoid Agents add an explicit per-pair closeness integer that is converted into a natural-language line in the prompt. Both have ablations or human checks, though the effects measured are modest in scope.

### Cited Findings
- [V] Generative Agents ablation (TrueSkill μ): no reflection 26.88; no reflection or planning 25.64; human crowdworkers 22.95; no memory, planning or reflection 21.21. Full architecture vs. the no-memory condition: effect size d = 8.16. Retrieval failures remained — [Park et al. 2023](https://arxiv.org/pdf/2304.03442)
- [U] In Generative Agents, retrieval scores each memory by recency, importance and relevance. Before a conversation, the agent summarizes "relationship with X" from retrieved memories. Relationship memory is listed among the emergent behaviors — [Park et al.](https://arxiv.org/pdf/2304.03442)
- [V] Humanoid Agents closeness: an integer 0..30 per pair, default 5. Bands: below 5 distant, 5-9 rather close, 10-14 close, 15 or above very close. After each dialogue the agent judges whether it enjoyed it and moves closeness ±1. The value is rendered into the prompt as text such as "John Lin is feeling close to Eddy Lin" — [Wang et al. 2023](https://arxiv.org/html/2310.05418v1)
- [V] Humanoid Agents validation: the system's "did this conversation bring them closer" judgment scored F1 0.9 against human majority vote (Fleiss κ 0.556, 30 pairs). Conversation length follows an inverse U across closeness bands — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)

### Inferences
- A per-person record works well with these parts:
  - a discrete relationship type, fixed and set by the owner;
  - a slowly moving closeness or trust scalar with hysteresis;
  - an LLM-written relationship summary that is periodically regenerated from memories;
  - a list of facts about that person.
- Render all of these as text, not raw numbers.

### Gaps
- No ablation isolates the effect of the relationship state on believability in either paper.

## Q3. Letta/MemGPT blocks and persona-consistency/drift work

### Takeaway
Letta's split between a "persona" block (the agent's self) and a "human" block (the user) is the standard production pattern for core vs. interlocutor. Drift research shows that system-prompt adherence decays within a few turns, so the core needs re-injection or anchoring.

### Cited Findings
- [V] Letta memory blocks have four fields: label, description, value and a character limit. `persona` holds the agent's identity and `human` holds details about the user. Blocks can be marked read_only and shared across agents via block_ids. Writes replace the whole value, and the last write wins. The page gives no multi-user guidance — [Letta docs](https://docs.letta.com/guides/agents/memory-blocks)
- [V] Instruction/persona drift is significant within 8 rounds of self-chat (LLaMA2-70B, GPT-3.5). It is attributed to attention decay on early tokens. The proposed fix is split-softmax (COLM 2024) — [Li et al. 2024](https://arxiv.org/abs/2402.10962)
- [V/snippet] Persona-aware contrastive learning (arXiv 2503.17662) and ERABAL boundary-aware training (2409.14710) target in-character consistency. A survey notes that one character's relationship with Ron vs. Voldemort should produce different behavior — [search results: 2503.17662](https://arxiv.org/pdf/2503.17662), [2409.14710](https://arxiv.org/html/2409.14710v1), [survey 2407.11484](https://arxiv.org/pdf/2407.11484)
- [snippet] A study of 162 personas found that persona prompting effects are largely random — cited in [the same search set](https://arxiv.org/pdf/2311.10054v3.pdf)
- [U] Shanahan, McDonell & Reynolds (Nature 2023) frame an LLM as playing a role from a superposition of possible characters ("simulacra"). On this view, consistency is a property of the conditioning context, not of the model — [Nature](https://www.nature.com/articles/s41586-023-06647-8)
- [U] RoleLLM/RoleBench (Wang et al. 2023): role-profile construction plus "Context-Instruct" for role-specific knowledge — [arXiv 2310.00746](https://arxiv.org/abs/2310.00746)
- [U] CharacterBench (2024/25) evaluates 11 dimensions, including memory, fact accuracy, attribute/behavior consistency, emotion and morality — [arXiv 2412.11912](https://arxiv.org/abs/2412.11912)
- [snippet] An ACL Findings 2026 paper studies agents that must follow the active user while keeping each user's constraints and private facts separate — [ACL Anthology](https://aclanthology.org/2026.findings-acl.1046.pdf)

### Inferences
- Make the persona block read_only for the agent, and edit it only by developer or owner. Keep one human/relationship block per person, loaded according to who is speaking. Never share writable blocks across people.
- Counter drift by re-placing a short core summary near the end of the context, and by checking consistency against a fixed persona rubric.

### Gaps
- Numbers for drift magnitude and the split-softmax gains were not retrieved. CharacterBench and RoleLLM figures were not verified.

## Q4. Social role / identity theory applied to agents

### Takeaway
There is little direct work. The closest is PsyAgent (EMNLP 2026), which pairs a fixed trait profile with switchable "role-relationship-norm" frames. That maps directly onto a fixed core plus a relationship-specific frame.

### Cited Findings
- [V] PsyAgent has two parts:
  - an Individual Structure: a Big Five-grounded, machine-usable profile;
  - Multi-Scenario Contexting: a library of role-relationship-norm frames across 8 arenas (work, family, friendship, romance, …).

  At inference, fixed structured prompts combine the active frame with the profile. PEFT SFT (with optional DPO) was used on small backbones. The paper claims improved trait faithfulness and multi-turn consistency, competitive with larger models. Numbers are not on the abstract page — [Meng & Chen](https://arxiv.org/abs/2601.06158)
- [V] "LLM-enabled Social Agents" (2026) is conceptual only. It grounds agents in role definitions via persona descriptions, with no experiments — [Gürcan & Challenger](https://arxiv.org/abs/2605.02335). Note: a search snippet claimed this paper has a "Persona Core vs Persona State" split, but the abstract does not show that. Treat the claim as unconfirmed.

### Gaps
- I found no empirical paper modelling role conflict, for example an owner's private request vs. the family's expectations, in LLM agents.

## Q5. Concrete data structures / prompt layout that worked (synthesis)

### Cited Findings
- Fixed core profile fields, after SOTOPIA: traits, values, decision style, public/secret facts — [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- Relationship-gated visibility — [SOTOPIA](https://arxiv.org/html/2310.11667v2)
- Closeness scalar rendered as text, ±1 per conversation — [Humanoid Agents](https://arxiv.org/html/2310.05418v1)
- Read-only persona block plus per-human block — [Letta](https://docs.letta.com/guides/agents/memory-blocks)
- Trait profile plus active role-relationship-norm frame — [PsyAgent](https://arxiv.org/abs/2601.06158)

### Inferences
Suggested prompt order. These are design inferences, not tested:
1. CORE: immutable identity, values, voice and hard boundaries (read-only).
2. RELATIONSHIP FRAME for the current speaker: type (owner/partner, family, elder, stranger) plus norms such as address forms, formality, and what may be disclosed.
3. PERSON STATE: closeness/trust band as text, a relationship summary, and facts known about this person.
4. Retrieved memories, filtered by disclosure rules in code.
5. Conversation.
6. Short core reminder at the end, to counter drift.

Speaker identification must happen before the prompt is assembled. Evaluate the result with SOTOPIA-style scoring of relationship, social rules, secret and believability, applied per relationship type.

### Gaps
- None of the sources tests a single companion talking to an owner plus family members. The architecture above is extrapolated.
