# Long-term memory architectures for LLM virtual companions / believable agents

Research date: 2026-12-07. Sources are primarily arXiv papers (HTML versions) and vendor docs/blogs. Vendor benchmark numbers (Mem0, Zep, Letta) are self-reported unless noted otherwise.

---

## Q1. Generative Agents (Park et al. 2023): memory stream, retrieval score, reflection, planning, ablations

### Takeaway
A single append-only "memory stream" of natural-language records is scored at read time by recency + importance + relevance (each normalized to [0,1], all weights equal to 1). Periodic "reflection" writes higher-level inferences back into the same stream. In the ablation, removing reflection and planning made agents clearly less believable. The memory-free agent scored below human crowdworkers role-playing the same agents.

### Cited Findings
- arXiv 2304.03442 (April 2023; v2 read). The memory stream is a list of memory objects. Each has a natural-language description, a creation timestamp, and a most-recent-access timestamp. Observations include the agent's own actions as well as other agents' actions. — [Park et al., arXiv 2304.03442](https://arxiv.org/html/2304.03442v2)
- **Recency:** exponential decay over sandbox game hours since the memory was *last retrieved* (not since creation), decay factor 0.995. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Importance:** the LLM rates each memory once, at creation, as an integer 1-10 (1 = mundane, 10 = poignant). Paper examples: "cleaning up the room" = 2, "asking your crush out on a date" = 8. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Relevance:** cosine similarity between the memory embedding and the query embedding. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Final score:** each component is min-max normalized to [0,1], then score = α_rec·recency + α_imp·importance + α_rel·relevance, with all α = 1. The top-ranked memories that fit the context window go into the prompt. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Reflection trigger:** reflection runs when the summed importance of recently perceived events exceeds 150. In practice that was about 2-3 times per game day. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Reflection procedure:**
  1. Feed the 100 most recent records to the LLM and ask for 3 salient high-level questions.
  2. Use each question as a retrieval query.
  3. Ask for 5 high-level insights, each citing the record indices that support it (e.g. "because of 1, 5, 3").
  4. Store the insights back into the stream with pointers to the cited memories.

  Reflections can cite other reflections, which forms trees whose leaves are observations. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Planning:** top-down decomposition. A day agenda of about 5-8 chunks is broken into hour-long chunks, then into 5-15 minute actions. Each plan has a location, start time, and duration, and plans are stored in the memory stream. At each step the agent decides whether to react to an observation and re-plans from that point if it does. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Ablation** (TrueSkill, 100 human evaluators judging interview answers):

  | Condition | μ | σ |
  |---|---|---|
  | Full | 29.89 | 0.72 |
  | No reflection | 26.88 | 0.69 |
  | No reflection, no planning | 25.64 | 0.68 |
  | Human crowdworkers | 22.95 | 0.69 |
  | No memory, planning or reflection | 21.21 | 0.70 |

  Full vs. no-memory effect size d = 8.16. Kruskal-Wallis H(4) = 150.29, p < 0.001. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **Failure modes reported:**
  - Retrieval failures: an agent said it hadn't followed the election despite having heard about it, and another recalled the party plan but not that the party existed.
  - Embellishment: hallucinated additions, and world knowledge leaking in (wrong author attributed to a book).
  - Overly formal speech, attributed to instruction tuning.
  - 1.3% (6/453) of answers about other agents were hallucinated. — [Park et al.](https://arxiv.org/html/2304.03442v2)

### Inferences
- The companion app's current score (keyword overlap + importance + recency) is the same shape as Park's formula, but keyword overlap stands in for relevance. Replacing or augmenting it with embedding cosine is the highest-leverage change for "no semantic recall."
- Two cheap ideas to copy directly:
  - **Recency since last access.** Recalled memories stay fresh, a crude spacing effect.
  - **Importance-sum reflection trigger.** Reflect when accumulated importance passes a threshold, instead of every N messages. Emotional conversations then get reflected on sooner.
- Reflection is the natural mechanism for "relationship memory": insights like "anh ấy hay trêu em là 'heo con' khi em giận" (he teases me with "piglet" when I'm upset) emerge from many episodes rather than one.
- Requiring reflections to cite source record IDs gives a cheap guard against the embellishment failure mode.

### Gaps
- Exact prompt wording for the importance and reflection prompts was not captured verbatim here (it is in the paper's appendix/body).
- The paper does not ablate the individual retrieval weights (the α values were simply set to 1).

---

## Q2. MemGPT / Letta: core memory blocks, archival/recall memory, self-editing, sleep-time agents, persona self-memory

### Takeaway
MemGPT treats the context window like OS RAM. A small, always-in-context "working context" (later called core memory blocks: `persona` and `human`) is edited by the agent itself through function calls. Full message history sits in recall storage, and arbitrary facts sit in archival storage, both searched on demand. Letta's newer "sleep-time agents" move all memory editing into a background agent that can run a stronger model. The `persona` block is where the character's own self-knowledge lives and evolves.

### Cited Findings
- arXiv 2310.08560 (v1 Oct 2023; v2 12 Feb 2024 read).
  - **Main context** = system instructions (read-only) + working context (fixed-size read/write text) + FIFO message queue.
  - **External context** = recall storage (message DB) + archival storage (arbitrary-length text objects). — [Packer et al., MemGPT](https://arxiv.org/html/2310.08560)
- Working context holds "key facts, preferences, and other important information about the user and the persona the agent is adopting". In other words, persona is self-editable memory, not just a static system prompt. — [MemGPT](https://arxiv.org/html/2310.08560)
- **Memory pressure:**
  - A warning is inserted when prompt tokens exceed about 70% of the context window.
  - At 100% a flush happens: a chunk of messages (e.g. 50% of the window) is evicted and a new *recursive summary* is generated from the old summary plus the evicted messages.
  - Evicted messages stay searchable in recall storage. — [MemGPT](https://arxiv.org/html/2310.08560)
- **Function chaining:** a tool call with `request_heartbeat=true` makes the LLM run again immediately, which allows multi-step memory ops. Search results are paginated so they cannot overflow the context. The appendix mentions `conversation_search`. — [MemGPT](https://arxiv.org/html/2310.08560)
- **Deep Memory Retrieval (DMR) accuracy, without → with MemGPT:**
  - GPT-3.5 Turbo: 38.7% → 66.9%
  - GPT-4: 32.1% → 92.5%
  - GPT-4 Turbo: 35.3% → 93.4%

  ROUGE-L recall for GPT-4 went 0.296 → 0.814. — [MemGPT](https://arxiv.org/html/2310.08560)
- **Letta memory blocks** (current docs):
  - Fields: `label`, `description`, `value`, `limit` (characters).
  - Blocks are always in context, so no retrieval is needed.
  - The `description` is "the main information used by the agent to determine how to read and write to that block".
  - Default recommended blocks are `human` (facts about the user) and `persona` (the agent's persona).
  - Blocks can be `read_only`, or shared across agents.
  - Setting `value` replaces the whole block; with concurrent writers, the last write wins. — [Letta docs: memory blocks](https://docs.letta.com/guides/agents/memory-blocks)
- **Sleep-time agents** (Letta blog, 21 Apr 2025):
  - With sleep-time enabled, the *primary agent has no tools to edit core memory*. A separate sleep-time agent shares the blocks and reorganizes and rewrites them in the background at a configurable frequency.
  - The goal is that memory stays "clean and concise" instead of accumulating incrementally.
  - The post suggests a fast model (e.g. gpt-4o-mini) for the primary agent and a larger model (gpt-4.1 / Claude Sonnet 3.7) for the sleep-time agent.
  - The post gives no quantitative numbers. — [Letta blog: Sleep-time compute](https://www.letta.com/blog/sleep-time-compute)

### Inferences
- **Fix for "character has no memory of its own":** add a self-editable `persona`/self block next to the `human` block. Examples of what goes there: her opinions, promises made, nicknames she uses, running jokes, how she has changed. Keep a separate *read-only* character sheet (base personality) so drift cannot overwrite core identity. This mirrors Letta's read-only vs. editable block split.
- **Fix for "pinned facts evicted by cap":** Letta's design uses character-limited blocks that are always in context and *rewritten* (compressed) rather than evicted. The app could split memory into (a) a pinned core block with a char limit that the background pass must rewrite to fit, and (b) an unbounded archival store searched by retrieval. Eviction then only ever affects archival ranking, never pinned items.
- **Fix for "4 facts after 131 turns":** the cheap chat model emitting inline `[memory:...]` tags while also role-playing is a weak extractor. The sleep-time pattern (a background pass, possibly with a stronger or slower model) is the vendor-recommended alternative.
- MemGPT's recursive summary on eviction matches the app's "rolling summary"; that part is already aligned.

### Gaps
- Exact current Letta built-in memory tool names (e.g. `memory_replace`, `memory_insert`, `memory_rethink`, older `core_memory_append/replace`, `archival_memory_insert/search`) were not confirmed from the pages fetched. They are referenced via the builtin-tools page, which I did not read.
- The sleep-time compute paper's quantitative claims were not verified (the blog gives none).

---

## Q3. MemoryBank/SiliconFriend, Mem0, Zep/Graphiti, A-MEM, LD-Agent, LongMemEval/LoCoMo

### Takeaway
Modern systems converge on the same pipeline: extract atomic facts → retrieve similar existing memories → LLM decides ADD/UPDATE/DELETE/NOOP (or invalidates with timestamps) → hybrid retrieval at read time. Benchmarks show the hard failure modes are temporal reasoning, knowledge updates, multi-session aggregation, and recalling *what the assistant itself said*. LoCoMo results are heavily disputed between vendors.

### Cited Findings

**MemoryBank / SiliconFriend** (arXiv 2305.10250, May 2023)
- Stores timestamped conversation records, daily event summaries rolled up into a global summary, and daily personality insights aggregated into a global "user portrait". — [Zhong et al., MemoryBank](https://arxiv.org/html/2305.10250)
- Dense retrieval (DPR-like dual tower) indexed with FAISS. Encoders: MiniLM (English), Text2vec (Chinese). — [MemoryBank](https://arxiv.org/html/2305.10250)
- **Forgetting curve:** R = e^(−t/S).
  - S (strength) starts at 1 on first mention.
  - Each recall does S += 1 and resets t = 0.
  - The paper calls this "an exploratory and highly simplified memory updating model".
  - It does not specify the actual forgetting decision rule or ablate it. — [MemoryBank](https://arxiv.org/html/2305.10250)
- **Evaluation:** 15 ChatGPT-simulated users × 10 days, 194 probing questions. Retrieval accuracy:
  - English: 0.763-0.814
  - Chinese: 0.711-0.856

  The scale is small, the data synthetic, and there is no forgetting ablation. — [MemoryBank](https://arxiv.org/html/2305.10250)

**Mem0** (arXiv 2504.19413, 28 Apr 2025; vendor paper)
- **Extraction input:** conversation summary S + last m = 10 messages + the new message pair. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Update step:** retrieve the top s = 10 semantically similar memories by vector search. The LLM then chooses ADD / UPDATE / DELETE / NOOP via a function call. All LLM ops use GPT-4o-mini. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Graph variant Mem0g:**
  - Entity extractor → relationship triplets (subject, relation, object) stored in Neo4j.
  - A conflict detector plus an LLM update resolver *marks outdated relations invalid rather than deleting them*. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Self-reported LoCoMo overall LLM-as-judge (J) scores:**

  | System | Overall J |
  |---|---|
  | Full-context | 72.90 |
  | Mem0g | 68.44 |
  | Mem0 | 66.88 |
  | Zep | 65.99 |
  | Best RAG (k=2, 256-token chunks) | 60.97 |
  | LangMem | 58.10 |
  | OpenAI memory | 52.90 |
  | A-Mem | 48.38 |

  Temporal category: Mem0 55.51, Mem0g 58.13, OpenAI 21.71. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Self-reported latency (p95 total):** Mem0 1.44 s, Mem0g 2.59 s, Zep 2.93 s, full-context 17.1 s. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Self-reported memory tokens per query:** Mem0 1,764, Mem0g 3,616, full-context 26,031. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Self-reported store size per conversation:** Mem0 ~7k tokens vs. raw ~26k. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **Note:** Mem0's own table shows full-context (72.90) beating every memory system on accuracy. Mem0's advantage is latency and tokens, not accuracy. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)

**Zep / Graphiti** (arXiv 2501.13956, 20 Jan 2025; vendor paper)
- **Three subgraphs:**
  - Episodes: raw messages, kept as a non-lossy store.
  - Semantic entities and fact edges.
  - Communities: label-propagation clusters with summaries. — [Rasmussen et al., Zep](https://arxiv.org/html/2501.13956v1)
- **Bi-temporal edges:** t_valid / t_invalid on the event timeline, plus t′_created / t′_expired on the ingestion timeline. — [Zep](https://arxiv.org/html/2501.13956v1)
- **Contradictions:** an LLM compares a new edge with semantically related edges. For an overlapping contradiction, the old edge's t_invalid is set to the new edge's t_valid. Newer information wins, and history is preserved. — [Zep](https://arxiv.org/html/2501.13956v1)
- **Extraction and resolution:**
  - Extraction uses n = 4 previous messages (two full turns) as context. The speaker is always extracted as an entity, followed by a reflexion-style self-check.
  - Entity resolution uses 1024-dim embedding search plus full-text search, then an LLM duplicate check that rewrites name and summary.
  - Fact dedup only searches edges between the same entity pair.
  - Graph writes use predefined Cypher, not LLM-generated queries. — [Zep](https://arxiv.org/html/2501.13956v1)
- **Retrieval:**
  - Search: cosine + BM25 + breadth-first graph search.
  - Rerankers: RRF, MMR, episode-mentions, node distance, cross-encoder.
  - BGE-m3 for embeddings and reranking; gpt-4o-mini for graph construction. — [Zep](https://arxiv.org/html/2501.13956v1)
- **Self-reported DMR:** Zep 94.8% vs. MemGPT 93.4% (gpt-4-turbo). — [Zep](https://arxiv.org/html/2501.13956v1)
- **Self-reported LongMemEval_S:**

  | Model | Full-context | Zep | Latency (full → Zep) | Context tokens (full → Zep) |
  |---|---|---|---|---|
  | gpt-4o-mini | 55.4% | 63.8% | 31.3 s → 3.2 s | 115k → 1.6k |
  | gpt-4o | 60.2% | 71.2% | — | — |

  — [Zep](https://arxiv.org/html/2501.13956v1)
- **Per-type change, gpt-4o, full-context → Zep:**
  - single-session-preference: 20.0 → 56.7
  - temporal-reasoning: 45.1 → 62.4
  - knowledge-update: 78.2 → 83.3
  - **single-session-assistant: 94.6 → 80.4** (a drop). The paper flags this as needing work.

  In other words, fact extraction lost information about what the *assistant* said. — [Zep](https://arxiv.org/html/2501.13956v1)

**Benchmark dispute (LoCoMo)**
- Zep published a rebuttal claiming a corrected LoCoMo J of 75.14% ± 0.17, about 10% above Mem0's best. — [Zep blog: "Lies, damn lies & statistics"](https://blog.getzep.com/lies-damn-lies-statistics-is-mem0-really-sota-in-agent-memory/)
- Mem0 countered that the figure depends on adversarial-category (cat. 5) handling. Re-running Zep on categories 1-4 gave 58.44%. — [Mem0 blog: AI memory benchmarks](https://mem0.ai/blog/ai-memory-benchmarks); secondary summary in [Atlan: Zep vs Mem0](https://atlan.com/know/zep-vs-mem0/)
- Treat all LoCoMo vendor numbers as non-comparable across setups. I did not independently verify either side's arithmetic.

**A-MEM** (arXiv 2502.12110; version read v11, 8 Oct 2025)
- **Note fields:** content, timestamp, LLM keywords, tags, contextual description, embedding (over the concatenated text), and links. — [Xu et al., A-MEM](https://arxiv.org/html/2502.12110)
- **Linking:** on insert, take the top-k (default k = 10) nearest notes by cosine; the LLM decides which links to create. — [A-MEM](https://arxiv.org/html/2502.12110)
- **"Memory evolution":** the LLM may update each neighbor's context, keywords, and tags. — [A-MEM](https://arxiv.org/html/2502.12110)
- **Cost:** about 1,200 tokens per memory op (the table shows 1,216-2,520, so the paper is internally inconsistent), under $0.0003 per op, about 5.4 s per op with GPT-4o-mini. — [A-MEM](https://arxiv.org/html/2502.12110)
- **Results:** large gain on LoCoMo temporal F1 (18.41 → 45.85 vs. the LoCoMo baseline), but lower on adversarial (69.23 → 50.03). In Mem0's independent rerun, A-Mem scored only 48.38 J overall. — [A-MEM](https://arxiv.org/html/2502.12110); [Mem0 paper](https://arxiv.org/html/2504.19413v1)

**LD-Agent** (arXiv 2406.05925, June 2024; v2 13 Feb 2025)
- **Sessions:** when a new utterance arrives more than β = 600 s after the previous one, the cached session is summarized into long-term memory. — [Li et al., LD-Agent](https://arxiv.org/html/2406.05925)
- **Retrieval score** = e^(−t/τ) × (semantic sim + topic-noun overlap), with τ = 1e7 s.
  - Topic overlap is the mean of |∩|/|query nouns| and |∩|/|key nouns|.
  - Memories with semantic score < γ = 0.5 are not returned ("No relevant memory"). — [LD-Agent](https://arxiv.org/html/2406.05925)
- **Personas:** separate *persona banks for both user and agent*, extracted per utterance ("No Trait" if none) and updated dynamically. — [LD-Agent](https://arxiv.org/html/2406.05925)
- **Ablation** (MSC, session-2 BLEU-2):

  | Configuration | BL-2 |
  |---|---|
  | Baseline | 5.48 |
  | + memory | 7.57 |
  | + user persona | 7.54 |
  | + agent persona | 7.00 |
  | Full | 10.70 |

  The components are complementary. — [LD-Agent](https://arxiv.org/html/2406.05925)

**LongMemEval** (arXiv 2410.10813, Oct 2024; v2 Mar 2025; ICLR 2025)
- **Five abilities tested:** information extraction, multi-session reasoning, temporal reasoning, knowledge updates, abstention. 500 questions; the S variant is ~115k tokens, the M variant ~1.5M tokens. — [Wu et al., LongMemEval](https://arxiv.org/html/2410.10813)
- **Commercial assistants** dropped about 30% in accuracy. In the pilot, ChatGPT (GPT-4o) dropped 37% and Coze 64% vs. offline reading. — [LongMemEval](https://arxiv.org/html/2410.10813)
- **Design findings:**
  - Storing per *round* (one user+assistant turn) beats per *session*.
  - Storing *only* extracted user facts hurts overall but helps multi-session reasoning.
  - **Fact-augmented key expansion** (index each round under its text plus extracted facts/keyphrases): +9.4% recall@k, +5.4% accuracy.
  - **Time-aware query expansion:** +6.8-11.3% temporal recall (needs a strong LLM).
  - **Chain-of-Note with JSON-structured memories:** up to +10 points QA accuracy. — [LongMemEval](https://arxiv.org/html/2410.10813)

### Inferences
- The consistent lesson across LongMemEval and the Zep per-type results: **don't keep only extracted facts.** Keep raw turns (rounds) as the retrievable value. Use extracted facts and keywords as *extra index keys* pointing at them.
- This also fixes "she doesn't remember what she said": assistant turns stay retrievable verbatim.
- The cheapest high-value structure for this app: a **bi-temporal-lite fact table** with valid_from / invalidated_at / superseded_by. Mark old facts invalid instead of deleting them. Mem0g and Zep both do this, and it lets the character say things like "hồi trước anh bảo thích mèo mà" (you used to say you liked cats).
- LD-Agent's 600 s session-gap trigger plus its user/agent persona banks map neatly onto the app's episodes and core facts. An agent persona bank is directly the missing "self memory".
- LD-Agent's relevance threshold (γ = 0.5 → "no relevant memory") is a cheap way to avoid stuffing irrelevant memories into the prompt. It also helps abstention, one of LongMemEval's five abilities.

### Gaps
- I did not fetch the LoCoMo paper (Maharana et al., 2024, arXiv 2402.17753) directly, so its dataset statistics (conversation length, sessions) and failure analysis are not cited here.
- I found no peer-reviewed, independent head-to-head of Mem0 vs. Zep vs. Letta. All numbers above are vendor-run.
- 2026 claims (e.g. Mem0 ~92.5%, Zep ~94.7% on LoCoMo) appeared only in secondary search snippets with differing setups, so I did not verify them.
- MemoryBank's forgetting curve has never been shown (in the source) to improve outcomes.

---

## Q4. Practical guidance: retrieval type, Vietnamese embeddings, dedupe/merge, contradictions, self-memory, relationship memory

### Takeaway
Production systems use hybrid retrieval: embeddings plus BM25/keyword, fused with RRF or reranked. Strong multilingual embedders handle Vietnamese well: multilingual-e5-large-instruct, gte-multilingual-base, and bge-m3 lead the 2025-26 Vietnamese benchmark (VN-MTEB). The best small option is multilingual-e5-small (118M), which is feasible locally via ONNX/transformers.js. Handle dedupe and contradictions with the "retrieve top-k similar → LLM picks ADD/UPDATE/DELETE/NOOP → invalidate, don't delete" pattern.

### Cited Findings
- **Zep's hybrid retrieval:** cosine + BM25 + graph BFS, fused with RRF / MMR / cross-encoder rerankers, with BGE-m3 as embedder and reranker. — [Zep paper](https://arxiv.org/html/2501.13956v1)
- **Mem0 vs. plain RAG:** in Mem0's own benchmark, plain chunked RAG at best reached 60.97 J vs. 66.88 for extracted-fact memory. Extraction plus dedupe beats naive chunk retrieval at equal token budgets. This is a vendor result. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **VN-MTEB** (Vietnamese MTEB, 41 datasets, 6 tasks, 18 models; arXiv 2507.21500, Findings of EACL 2026):

  | Model | Params | Retr. | STS | Avg. |
  |---|---|---|---|---|
  | multilingual-e5-large-instruct | 560M | 40.88 | 82.94 | 67.99 (best avg.) |
  | e5-Mistral-7B-instruct | 7B | — | — | 67.67 |
  | gte-Qwen2-7B-instruct | 7B | 46.05 (best retr.) | — | 65.84 |
  | gte-multilingual-base | 305M | — | — | 65.22 |
  | bge-m3 | 568M | 39.84 | — | 64.90 |
  | multilingual-e5-large | 560M | — | — | 63.87 |
  | multilingual-e5-base | 278M | — | — | 62.42 |
  | halong-embedding (VN) | 278M | — | — | 61.60 |
  | multilingual-e5-small | 118M | 34.12 | — | 60.66 |
  | vietnamese-bi-encoder (PhoBERT) | 135M | 25.37 | — | 54.89 |

  — [VN-MTEB](https://arxiv.org/html/2507.21500v1); [ACL Anthology 2026.findings-eacl.86](https://aclanthology.org/2026.findings-eacl.86)
- **Caveat:** VN-MTEB was built by translating English MTEB samples, so it may not reflect casual or teen-code Vietnamese chat. — [VN-MTEB](https://arxiv.org/abs/2507.21500)
- **Dedupe / merge:**
  - Mem0 retrieves the 10 most similar memories and lets the LLM choose ADD/UPDATE/DELETE/NOOP.
  - Zep embeds entity names, adds full-text search, and runs an LLM duplicate check that rewrites a merged name and summary. Fact dedup is restricted to the same entity pair.
  - A-MEM updates neighbors' tags and context ("evolution") rather than duplicating. — [Mem0](https://arxiv.org/html/2504.19413v1); [Zep](https://arxiv.org/html/2501.13956v1); [A-MEM](https://arxiv.org/html/2502.12110)
- **Contradictions:**
  - Zep sets the old edge's t_invalid to the new edge's t_valid.
  - Mem0g marks the old relation invalid instead of removing it.
  - Mem0 base uses UPDATE/DELETE.
  - LongMemEval treats "knowledge update" as its own tested ability. — [Zep](https://arxiv.org/html/2501.13956v1); [Mem0](https://arxiv.org/html/2504.19413v1); [LongMemEval](https://arxiv.org/html/2410.10813)
- **Agent self-memory:**
  - MemGPT/Letta keep an editable persona section in working context. — [MemGPT](https://arxiv.org/html/2310.08560); [Letta docs](https://docs.letta.com/guides/agents/memory-blocks)
  - LD-Agent keeps a separate agent persona bank. Adding it alone raised BLEU-2 from 5.48 to 7.00. — [LD-Agent](https://arxiv.org/html/2406.05925)
  - Generative Agents' stream includes the agent's own actions as observations. — [Park et al.](https://arxiv.org/html/2304.03442v2)
  - Zep's fact-only memory degraded on "single-session-assistant" questions (94.6 → 80.4), evidence that user-centric extraction drops assistant statements. — [Zep](https://arxiv.org/html/2501.13956v1)

### Inferences
- **Retrieval for this app:** keep the existing accent-stripped keyword score as a BM25-like channel. Add an embedding channel, fuse with RRF or a weighted sum, then apply importance and recency (Park-style).
- **Embeddings for a hobby Electron app:**
  - Local option: multilingual-e5-small (118M, 384-dim) runs in-process via transformers.js/ONNX.
  - Better local option: multilingual-e5-base or gte-multilingual-base.
  - Hosted option: the provider's embedding endpoint, if OpenAI-compatible.

  A few hundred to a few thousand memories fit in a brute-force cosine scan in JS (A-MEM reports µs-scale retrieval even at 1M entries with indexing), so no vector DB is needed.
- **Fact extraction is likely starved** (4 facts / 131 turns). Copy Mem0's recipe in a background pass: input = rolling summary + last ~10 messages + new pair; retrieve the top-10 similar existing facts; one tool call returning a list of ADD/UPDATE/DELETE/NOOP ops. Also extract facts about the *assistant* (promises, opinions, nicknames she uses) into a separate self/relationship store.
- **Relationship memory** (shared jokes, nicknames, anniversaries, promises) deserves its own typed records rather than generic facts. Suggested fields:
  - `type` ∈ {nickname, inside_joke, promise, anniversary, ritual, opinion}
  - `who` ∈ {user, character, both}
  - `first_seen`, `last_used`, `status` (for promises: open / kept / broken)
  - `source_turn_ids`

  Anniversaries and dates should be resolved to absolute dates at write time. LongMemEval and Mem0 both show temporal questions as the weakest category.
- **Pinned facts:** make them cap-exempt. Enforce the cap only on non-pinned items, or use a Letta-style char-limited block that the background pass must rewrite and compress.

### Gaps
- No source found benchmarking embeddings on *informal/colloquial* Vietnamese chat (teen-code, missing diacritics). Test this empirically, e.g. embed both the accented and accent-stripped forms.
- Gemini/OpenAI-compatible hosted embedding prices and Vietnamese quality were not researched in this pass.
- No primary source found specifically studying "inside jokes / anniversaries" memory for companions. The typed-record recommendation is my inference.

---

## Q5. Cost / latency patterns: background vs inline memory work, separate small model

### Takeaway
Every system reviewed puts memory *writes* (extraction, dedupe, reflection, graph building) in an extra LLM pass, usually with a cheap model (gpt-4o-mini in Mem0, Zep, and A-MEM). Letta explicitly recommends moving it off the response path into a background "sleep-time" agent, possibly with a *stronger* model. Reads are cheap: vector or BM25 search in milliseconds, plus about 1.6k-3.6k injected tokens.

### Cited Findings
- **Letta sleep-time agents:** memory editing is moved entirely off the primary agent and runs in the background at a configurable frequency. A fast primary model with a larger sleep-time model is suggested. Claimed benefit: faster, more reliable primary responses and cleaner memory. No numbers are given. — [Letta blog](https://www.letta.com/blog/sleep-time-compute)
- **Mem0 (self-reported):** p95 search 0.20 s; p95 total response 1.44 s vs. 17.1 s for full-context; >90% token-cost savings; GPT-4o-mini for all memory ops. — [Mem0 paper](https://arxiv.org/html/2504.19413v1); [Mem0 abstract](https://arxiv.org/abs/2504.19413)
- **Zep (self-reported):** ~90% latency reduction vs. full-context (e.g. 28.9 s → 2.58 s, gpt-4o) using ~1.6k context tokens vs. 115k. — [Zep paper](https://arxiv.org/html/2501.13956v1)
- **Zep storage overhead:** Mem0 reports Zep's store exceeds 600k tokens per conversation vs. ~7k for Mem0. This is a competitor-reported figure. — [Mem0 paper](https://arxiv.org/html/2504.19413v1)
- **A-MEM cost:** about 1.2k-2.5k tokens and ~5.4 s per memory op with GPT-4o-mini; 1.1 s with local Llama 3.2 1B. — [A-MEM](https://arxiv.org/html/2502.12110)
- **MemGPT:** inline self-editing via function calls in the main loop. Memory ops add LLM steps through `request_heartbeat` chaining. — [MemGPT](https://arxiv.org/html/2310.08560)
- **Generative Agents:** reflection is batched, triggered by an importance-sum > 150 (about 2-3 times per day), not every turn. — [Park et al.](https://arxiv.org/html/2304.03442v2)
- **LD-Agent:** episodic summarization happens only at session boundaries (> 600 s gap). — [LD-Agent](https://arxiv.org/html/2406.05925)

### Inferences
- **Recommended for the app:**
  - (1) The reply path does only retrieval: local embedding + keyword + score, no extra LLM call.
  - (2) Drop or deprioritize the inline `[memory:...]` tag from the cheap chat model. Keep it only as a hint queue fed into the background pass.
  - (3) A background "sleep-time" pass runs every N turns, on an idle timeout (LD-Agent-style ~10 min gap), or when an importance sum crosses a threshold (Park-style). It does fact ADD/UPDATE/DELETE, self/relationship-memory extraction, episode writing, and occasional reflection.
  - (4) The background pass can use a somewhat stronger model than the chat model since it is not latency-bound, per Letta's suggestion.
- **Rough cost scale:** Mem0/A-MEM-style ops at ~1-2.5k tokens each with a flash-lite-class model cost fractions of a cent per pass. Running every ~16 messages is negligible next to the chat tokens themselves. This is an inference from the token counts above; no app-specific pricing was checked.

### Gaps
- No published numbers on how often the sleep-time pass *should* run for companion chat specifically.
- Gemini flash-lite's reliability at structured ADD/UPDATE/DELETE tool calls in Vietnamese was not found in any source and should be tested empirically.
