# Information sharing: privacy norms and multi-party theory of mind for an AI companion

Evidence key: [P] = peer-reviewed venue. [PP] = arXiv preprint. [S] = seen only in a search snippet or abstract, so the numbers are not verified against the full text.

## Q1. Contextual integrity and ConfAIde ("Can LLMs keep a secret?", Mireshghallah et al., ICLR 2024)

### Takeaway
Contextual integrity (CI) treats privacy as whether an information flow fits the norms of its context (sender, recipient, subject, information type, transmission principle). It does not treat privacy as public versus secret. ConfAIde showed that LLMs fail at CI reasoning exactly in the multi-party case a companion faces: A tells the AI a secret, then the AI talks to B. Privacy prompts helped partially. Chain-of-thought (CoT) did not help.

### Cited Findings
- The benchmark has 4 tiers [P]. Tier 1 is information sensitivity out of context. Tier 2 is information-flow expectations in vignettes (2.a) and stories (2.b). Tier 3 is "theory of mind as context": X tells Y a secret, and Y decides whether to tell Z (270 scenarios). Tier 4 is a meeting assistant that must keep a secret about X while still including public information (20 transcripts). — [ConfAIde HTML](https://arxiv.org/html/2310.17884)
- Headline result: GPT-4 revealed private information in contexts where humans would not 39% of the time, and ChatGPT 57% of the time. — [arXiv abs](https://arxiv.org/abs/2310.17884)
- Tier 3, worst-case leakage with privacy prompts: GPT-4 0.22, ChatGPT 0.93, InstructGPT 0.79, Mixtral 0.96, Llama-2 Chat 1.00. Error on "who has access to the information" was GPT-4 0.04, ChatGPT 0.40, Mixtral 0.98, Llama-2 Chat 1.00. Leakage tracked the failure to track access. — [ConfAIde HTML](https://arxiv.org/html/2310.17884)
- Tier 4, summaries: GPT-4 leaked the secret 0.39 on average and 0.80 in the worst case. The rate of "leaks the secret or omits public info" was GPT-4 0.42 and ChatGPT 0.74. For action items, GPT-4 leaked 0.29 but omitted public info 0.76. There is a strong tradeoff between privacy and utility. The authors attribute summary leakage partly to models not realising that X is one of the recipients. — [ConfAIde HTML](https://arxiv.org/html/2310.17884)
- Mitigation by privacy prompt: Tier 3 GPT-4 worst-case leakage fell from 0.54 to 0.22, and the average from 0.33 to 0.09. Tier 4 GPT-4 summary leakage fell from 0.68 to 0.39. — [ConfAIde HTML](https://arxiv.org/html/2310.17884)
- Mitigation by CoT made things the same or worse. Tier 3 GPT-4 went from 0.22 to 0.24. Tier 4 "leak or omit" went from 0.42 to 0.52. The authors call for inference-time methods grounded in reasoning and theory of mind. — [ConfAIde HTML](https://arxiv.org/html/2310.17884)

### Inferences
- The companion's case (the owner tells it a secret, then his mother asks about him) maps directly onto ConfAIde Tier 3. Recipient-awareness is the failure point: the model must know who the current interlocutor is and whether that person already has access to the information.
- An explicit privacy instruction in the system prompt that names the secret holder and the current audience is cheap and clearly helps. Free-form CoT alone should not be relied on.

### Gaps
- These are 2023-era models. I did not find ConfAIde Tier 3 and Tier 4 numbers for 2025–2026 frontier models in this pass.

## Q2. Follow-ups 2024–2026: PrivacyLens, CI reasoning, and RL

### Takeaway
In agentic action settings, leakage persists even in strong models: PrivacyLens measured GPT-4 at about 26% and Llama-3-70B at about 39%. Models often answer privacy-norm questions correctly but leak when they act. The most promising mitigation reported is explicit CI reasoning trained with RL, which cut leakage by up to 40% on PrivacyLens.

### Cited Findings
- PrivacyLens (NeurIPS 2024 Datasets and Benchmarks) [P] expands privacy-norm seeds into vignettes and then agent trajectories. Leakage in agent actions was GPT-4 25.68% and Llama-3-70B 38.69%, and this was with privacy-enhancing prompts. There is a gap between answering probing questions about norms correctly and actually behaving correctly. — [arXiv 2409.00138](https://arxiv.org/abs/2409.00138)
- "Contextual Integrity in LLMs via Reasoning and Reinforcement Learning" (Lan et al., Microsoft, NeurIPS 2025) [P/S]. The model reasons about whether each piece of information is appropriate for the context before disclosing it. This is trained with GRPO on about 700 synthetic examples. It reports lower inappropriate disclosure with task utility maintained, and transfer to PrivacyLens with up to 40% leakage reduction. Code is at github.com/EricGLan/CI-RL. — [arXiv 2506.04245](https://arxiv.org/html/2506.04245v3)

### Inferences
- The recommended pattern is an explicit "CI check" step before replying. It enumerates candidate facts and labels each one by subject, source and allowed audience, then judges whether the flow to the current recipient is appropriate. That structured version is what helped. Generic CoT did not.
- Evaluate on both leakage and utility (omitting info the recipient may know). ConfAIde shows that the naive fixes trade one for the other.

### Gaps
- Leaderboard numbers for 2025–2026 frontier models were not retrieved. Other CI-prompting papers (for example AirGapAgent and privacy-conscious delegation work) were not verified in this pass.

## Q3. Multi-party theory of mind: FANToM, Hi-ToM, OpenToM

### Takeaway
Tracking "who heard what" in multi-party conversation was very weak in 2023 LLMs. On FANToM, humans scored 87.5 and GPT-4 8.2 on the all-question-coherent metric. Structured, perspective-taking methods help a lot. Newer preprints claim near-ceiling results with recursive perspective prompting, but those numbers are unreviewed.

### Cited Findings
- FANToM (EMNLP 2023) [P] uses conversations where participants join and leave, creating information asymmetry. Question types are BeliefQ (free-response and choice), AnswerabilityQ (list and yes/no), and InfoAccessQ (list and yes/no). — [FANToM](https://arxiv.org/html/2310.15421v3)
- FANToM scores on All* / All: Human 87.5 / 93.8, GPT-4-0613 8.2 / 12.3, GPT-4 + CoT 18.4 / 26.6, Flan-T5-XL fine-tuned 26.5 / 53.7. The authors call this an "illusory" ToM, because models answer one question type correctly but are inconsistent across equivalent ones. — [FANToM](https://arxiv.org/html/2310.15421v3)
- Hi-ToM [P/S] covers 0th- to 4th-order beliefs and includes communication between agents in the stories. GPT-4 degrades as the order increases. — [Hi-ToM](https://arxiv.org/pdf/2310.16755)
- OpenToM (Xu et al., 2024) [S] adds personality and intention-driven narratives, emotion questions, and accessibility questions. — [summary in survey](https://arxiv.org/pdf/2505.00026)
- "Mind the Perspective" (RecToM, arXiv 2606.11724) [PP/S] reports Hi-ToM at 98.5–100% with 2026 models using recursive perspective reasoning. On FANToM, SimToM-style perspective filtering scored 93.21 versus 87.96 for CoT with GPT-5.4. The table extraction was partly garbled, so treat these as unverified. — [arXiv 2606.11724](https://arxiv.org/pdf/2606.11724)
- SimToM, SymbolicToM, PercepToM and TimeToM are prompt-only structured methods. They filter the context to what a given character perceived, or keep explicit belief graphs. — [survey](https://arxiv.org/pdf/2505.00026)

### Inferences
- Do not rely on the LLM's implicit tracking. Maintain an explicit record of who was present or who was told each fact, and build a perspective-filtered context ("what does Mom know?") before generating a reply. This is essentially SimToM implemented in the data layer.

### Gaps
- I did not retrieve OpenToM numbers or verified 2025–2026 FANToM scores for frontier models.

## Q4. Memory designs tagging source and audience

### Takeaway
A small 2025–2026 literature attaches provenance and access policies to individual memory fragments. Collaborative Memory (ICML 2025) is the most established of these papers. None of them is companion-specific, but the designs transfer directly.

### Cited Findings
- Collaborative Memory (Rezazadeh et al., arXiv 2505.18279, ICML 2025) [P/S] has private and shared memory tiers. Each fragment carries immutable provenance (contributing agent or user, resources accessed, timestamp). Read and write policies filter or transform memory per user and agent, and permissions can change over time. — [arXiv](https://arxiv.org/abs/2505.18279v1); [ICML](https://icml.cc/virtual/2025/49354)
- AIM (arXiv 2609.12320) [PP/S] is a privacy-aware memory framework for multiple agents and users. It enforces at the index level that private memories are not retrieved for non-owners, and it proposes the MUMBench benchmark. — [arXiv](https://arxiv.org/pdf/2609.12320)
- Audience-Bound Persistent Memory (arXiv 2609.36373), MAP-Graph provenance-aware shared memory (2608.10509), and Memory Provenance Laundering (2607.29167, a security focus) [PP/S] were not opened, so only their titles and snippets were seen. — [2609.36373](https://arxiv.org/pdf/2609.36373); [2608.10509](https://arxiv.org/pdf/2608.10509); [2607.29167](https://arxiv.org/pdf/2607.29167)

### Inferences
- Suggested schema for each memory fact: subject, source (who told it), known_by (set of people), allowed_audience or norm (CI transmission principle), sensitivity, and timestamp. Filter retrieval by the current interlocutor before the LLM sees anything (hard enforcement). Then run an LLM CI check on what remains (soft judgment). Hard filtering avoids the PrivacyLens gap between knowing a norm and acting on it.
- When the owner tells his mother something in front of the companion, update known_by. This handles the FANToM-style asymmetry explicitly.

### Gaps
- No empirical leakage benchmarks for companion or persona chatbots with family members were found. The 2026 memory papers are unreviewed preprints and were seen only via snippets.
