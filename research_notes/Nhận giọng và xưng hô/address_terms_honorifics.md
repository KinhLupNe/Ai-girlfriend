# Address terms, kinship pronouns and honorifics in dialogue systems and LLMs (focus: Vietnamese)

Scope note: research done 2026-12-08 using web search and fetch, about 16 tool calls. Vietnamese-specific NLP evidence on address terms is **thin**. One directly relevant artifact (Duyen, 2026) was found, plus the IWSLT 2023 EN→VI formality task. Korean and Japanese work is included only as **transferable lessons** and is labelled that way. Evidence-quality tags: [peer-reviewed], [preprint], [repo/practitioner], [encyclopedic], [low-quality web/SEO].

---

## Q1. How Vietnamese speakers choose pronoun pairs (age, relation, closeness), and norms for a girlfriend talking to her boyfriend's parents

### Takeaway
Vietnamese person reference works mostly through **reciprocal kinship-term pairs** chosen by relative age, generation, gender, relation and closeness. The self-term must be the "licensed partner" of the address term (anh↔em, bác/cô/chú↔cháu, bố/mẹ↔con). For a girlfriend addressing her boyfriend's parents, popular and advice sources agree: start with **cháu – bác/cô/chú** (bác if the parent is older than her own parents or age is unknown, cô/chú if they are of similar age). Switch to **con – bố/mẹ** only once the relationship is serious (engaged or married) or the parents invite it. No scholarly source I found codifies the dating-stage norm, so this rests on popular and advice sources (moderate to low evidence quality).

### Cited Findings
- Kinship terms are the most common way to refer to self and addressee, and they are applied to non-relatives too. Pronouns other than *tôi* "typically go hand-in-hand with another" (reciprocal pairs): *anh/chị ↔ em*; *cô, chú, bác, dì, cậu ↔ cháu*; *ông/bà ↔ cháu/con*; *cha/mẹ ↔ con*. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- Term choice depends on relative age. Speakers ask or guess a stranger's age. A young speaker addressing a very old person defaults to *ông/bà* with self-term *cháu/con*. Formal address to strangers uses *anh/chị/cô/ông/bà* with *tôi*. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- Kinship rank ("vai") can override actual age among relatives ("Bé bằng củ khoai, cứ vai mà gọi"). A married speaker inherits the spouse's kin relationships. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- *Mình* as a singular first person is used "only in intimate relationships, such as between spouses". *Anh/chị/em* also serve as romantic terms of endearment. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- *Tôi* is the only pronoun usable in polite neutral speech and implies equal status. Inside families, *tao/mày* are familiar forms that are otherwise impolite, and kin terms are used instead. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- Luong found that using *tôi* among family members signals a negation of solidarity and a lack of deference. In other words, using *tôi* with the boyfriend or his mother would read as cold or hostile. [peer-reviewed, secondary citation] — [vjol.info.vn (TNU journal) citing Luong](https://vjol.info.vn/index.php/tnu/article/download/103257/87061/)
- Regional variation: *mẹ* is Northern and *má* is Southern. In Southern dialects *cô* means father's sister regardless of age, *dì/cậu* mean mother's sister/brother regardless of age, and *bác* is narrower. *Cậu–tớ* is a Northern peer pair. [encyclopedic] — [Wikipedia: Vietnamese pronouns](https://en.wikipedia.org/wiki/Vietnamese_pronouns)
- Luong (1990), *Discursive Practices and Linguistic Meanings: The Vietnamese System of Person Reference* (John Benjamins, Pragmatics & Beyond NS 11), is the standard pragmatic study. It covers kinship terms, personal pronouns, and name/status terms, and argues that their meanings must be analysed against native speakers' conception of the social world. [peer-reviewed monograph] — [Benjamins catalog](https://benjamins.com/catalog/pbns.11)
- A UNE thesis on Vietnamese terms of address argues that the situational affective meanings of address terms are **not intrinsic to the terms**. The same pair can be tender or distancing depending on the situation, which is relevant to modelling switching. [thesis] — [UNE repository](https://rune.une.edu.au/web/bitstream/1959.11/22577/5/open/SOURCE03.pdf)
- A 2024 Vietnamese study of how a married couple addresses each other found that term choice depends on relationship and situation and also on each person's feelings, attitude and emotional state toward the other. For example, switching away from *anh–em* during conflict. [peer-reviewed, VN journal; secondary summary via search] — [vjol.info.vn](https://vjol.info.vn/index.php/tnu/article/download/103257/87061/)
- Dating-stage norm with a partner's parents. Popular guidance: early on, say *cháu* and call them *cô/chú/bác* according to age. Use *bác* when they are older than your own parents or when you are unsure of their age. With parents-in-law (married or about to marry), *con – bố/mẹ* is the common and encouraged form. *Ba/Mẹ* is very intimate and should be used only once you are truly close or accepted ("chỉ nên sử dụng khi đã thực sự được chấp nhận"). When unsure, ask your partner or let the parents suggest. [low-quality web/SEO + advice pages; consistent with each other] — [xaydungso.vn (1)](https://xaydungso.vn/blog/tu-van-goi-bo-me-nguoi-yeu-la-gi-cho-phu-hop-vi-cb.html), [xaydungso.vn (2)](https://xaydungso.vn/blog/hoi-dap-nen-goi-bo-me-nguoi-yeu-la-gi-de-tranh-xo-xat-trong-gia-dinh-vi-cb.html), [kimngocthuy.com](https://kimngocthuy.com/bi-kip-cach-xung-ho-theo-vai-ve-trong-gia-dinh-viet/), [5giay forum thread "nên gọi bằng Bác hay Cô-Chú"](https://www.5giay.vn/threads/nen-goi-bang-bac-hay-co-chu.4659247/)
- Caveat on the xaydungso pages: they also list *Ông/Bà* as a "traditional" option for a partner's parents, which is unusual for a typical-age couple. Treat these pages as SEO content, not authority. — [xaydungso.vn (1)](https://xaydungso.vn/blog/tu-van-goi-bo-me-nguoi-yeu-la-gi-cho-phu-hop-vi-cb.html)
- Anecdotal news evidence that elders often initiate the closeness shift (a mother calling the young person *con*), and that *con* with former parents-in-law can persist when affection remains. [news anecdote] — [Báo Pháp Luật](https://baophapluat.vn/do-khoc-do-cuoi-khi-thong-gia-chi-dang-vai-con-chau-post85663.html), [VnExpress "Biết ơn bố mẹ chồng cũ"](https://vnexpress.net/biet-on-bo-me-chong-cu-4896395.html)

### Inferences
- **Recommended default state machine for the companion → boyfriend's mother** (synthesis, not from a single source):
  1. *Stage 0, first contact or not yet introduced:* self = **cháu**, address = **bác** (safe default: unknown age, or older than the girlfriend's own parents), or **cô** if the mother is clearly young. Add deference particles (*dạ*, *ạ*, *vâng/dạ vâng*). Refer to the boyfriend in third person as **anh [Tên]** or **anh ấy**, never *em* or *mình*.
  2. *Stage 1, familiar:* same pair, warmer tone. Teknonymic or affectionate forms from the mother (e.g., she calls the girl *cháu* or *con*) are signals.
  3. *Stage 2, very close, engaged, or explicitly invited:* self = **con**, address = **mẹ** (North) or **má** (South). Only switch when the mother initiates (calls herself *mẹ*, or says "cứ gọi mẹ là được") or the user explicitly sets it. Never switch spontaneously.
- To the boyfriend: **em – anh** by default (assuming he is older or the couple uses that convention). Possible variants: *em – anh* even if same age, *mình – cậu/ấy* or *tớ – cậu* for playful or young couples, and *vợ – chồng* style nicknames. Switching to *tôi* or *tao* signals anger or distance (Luong; 2024 couple study) and should be a deliberate emotional state, not a drift.
- Other relatives follow the same reciprocal logic relative to the boyfriend's generation. His father: *cháu – bác/chú* → *con – bố/ba*. His younger sibling: she is *chị*, the sibling is *em*. His older sibling: *em – anh/chị*. Note that because of "vai" rules, after marriage his older sister stays *chị* even if she is younger than the companion. His grandparents: *cháu – ông/bà*.
- *Tôi* should essentially never appear in companion speech to family members unless the emotional state is hostile.

### Gaps
- I did not access the text of Luong (1990). The specific claims about in-law and dating address are not verified from that book.
- No peer-reviewed sociolinguistic study was found specifically on how unmarried partners address each other's parents, or on the timing and initiation of the *cháu → con* switch. Evidence is popular advice plus anecdotes.
- Regional (North/Central/South) defaults for a partner's parents (*hai bác*, *cô chú*, *ba má*) were not verified beyond Wikipedia's general dialect notes.

---

## Q2. NLP/LLM research on Vietnamese pronoun and address-term handling (generation, EN→VI translation, datasets, benchmarks, LLM performance)

### Takeaway
There is **very little** published work. The most directly relevant item is **Duyen** (Phung & Lwin, VTCA 2026, to appear). It gives an annotation scheme and a small dataset for "pragmatic naturalness" in Vietnamese LLM output, with explicit error labels for wrong address term, mismatched self/address pair, textbook *tôi–bạn*, and cross-turn switching. The IWSLT 2023 EN→VI formality-control task is the only shared task touching Vietnamese register, and it encodes formality crudely (*bạn* vs *quý vị … ạ*). I found **no published quantitative comparison** of GPT, Gemini or Qwen on consistent Vietnamese kinship-pronoun use.

### Cited Findings
- **Duyen: Measuring Pragmatic Naturalness in Vietnamese LLM Output** (Nguyen Duc Hieu Phung, Tunn Cho Lwin; VTCA 2026, Springer, to appear). It treats fit of address terms, deference words and sentence-final particles to the speaker–addressee relationship as a measurable quality. It has 42 scenarios (30 base, 12 adversarial) × 3 LLMs = 126 outputs, and a 30-item double-annotated subset. Labels: **PR1** "address term does not fit the addressee's age or status"; **PR2** "self term is not the licensed partner of the address term"; **PR3** reserved for cross-turn address switching (out of scope for single-turn items); **PR4** textbook-neutral *tôi/bạn* where kin terms are required. Further labels: PF1 deference words, PF2 request softening, FP1/FP2 particles. Claude was used as an AI judge. The repo page does not name the evaluated models or show results. Data and guideline are CC BY 4.0. [preprint/repo; small-scale] — [GitHub sNora0912/Duyen](https://github.com/sNora0912/Duyen)
- **IWSLT 2023 Formality Control track**: EN→VI and EN→KO were supervised pairs (EN→PT and EN→RU zero-shot). EN-VI has 400 training and 600 test segments, each with contrastive formal and informal references, and formality markers tagged [F]…[/F]. The example Vietnamese marking is informal *bạn* vs formal *quý vị* + sentence-final *ạ*. The metric is Matched-Accuracy (share of outputs whose formality matches the request). Baselines reached about 96–99% M-Acc on EN-VI (AWS constrained: BLEU 43.2, M-Acc 99.4% formal). [peer-reviewed shared task] — [IWSLT 2023 Formality track](https://iwslt.org/2023/formality); [Findings of IWSLT 2023](https://aclanthology.org/2023.iwslt-1.1)
- A UCSC submission (mBART + additive style intervention) performed similarly to the baseline on EN→VI. A data-centric submission reported near-perfect formality control on EN-KO/EN-VI after training on the formality dataset. [peer-reviewed workshop] — [aclanthology 2023.iwslt-1.40](https://aclanthology.org/2023.iwslt-1.40.pdf); [aclanthology 2023.iwslt-1.30](https://aclanthology.org/2023.iwslt-1.30.pdf)
- MT on Vietnamese–English code-switched input: kin-term-derived pronouns "continue to be an area of difficulties for MT involving Vietnamese". Neutral third-person forms such as *hắn* and *nó* are handled more reliably, and kin terms shift referent with discourse. [peer-reviewed, ~2023] — [Taylor & Francis: Code-switching input for MT, Vietnamese–English](https://www.tandfonline.com/doi/full/10.1080/14790718.2023.2224013)
- Practitioner evidence: in a Vietnamese dialect-dictionary project, English "I" mapped to kin words ahead of *tôi* (ranked 27th), and he/she/we/they came out wrong. The fix was a **relationship-keyed pronoun table**. [repo, single project] — [GitHub nguyen18/which-dialect PR #1](https://github.com/nguyen18/which-dialect/pull/1)
- SEA-HELM (ACL Findings 2025) is a holistic SEA LLM evaluation suite that includes Vietnamese, with "SEA Linguistics" and "SEA Culture" pillars. I could not confirm that it tests address terms or politeness for Vietnamese. [peer-reviewed] — [SEA-HELM arXiv 2502.14301](https://arxiv.org/abs/2502.14301)
- Vietnamese LLM evaluation papers (e.g., Truong et al. 2024, "Crossing Linguistic Horizons") evaluate bias by swapping gendered terms, not the appropriateness of address terms. [peer-reviewed] — [arXiv 2403.02715](https://arxiv.org/pdf/2403.02715)
- Vietnamese dialogue and persona resources found (hoanghai2110/vietnamese-dataset on HF; NVIDIA Nemotron-Personas-Vietnam application repo) do not document address-term annotation. [repo] — [HF dataset](https://huggingface.co/datasets/hoanghai2110/vietnamese-dataset); [GitHub nemotron-vietnam-ml-agent](https://github.com/dungnotnull/nemotron-vietnam-ml-agent)

### Inferences
- Duyen's label set (PR1/PR2/PR3/PR4 + particle and deference labels) is directly reusable as the **error taxonomy for the companion's eval suite**. PR3 (cross-turn switching) is exactly the multi-interlocutor failure mode this project worries about, and Duyen left it out of scope, so the project would need its own multi-turn tests.
- The IWSLT formality framing (formal/informal binary) is too coarse for kinship address. A companion needs *relation-conditioned* pairs, not a formality bit. Still, its contrastive-reference design and phrase-tag M-Acc metric transfer well: tag pronoun and particle spans, then compute match against the expected pair.
- Because no public benchmark measures GPT, Gemini or Qwen on kinship-pair consistency, the project should build a small in-house test set: scenarios × interlocutors × closeness stages, multi-turn with speaker switches.

### Gaps
- No quantitative results found on how GPT-4o/5, Gemini or Qwen perform on Vietnamese pronoun-pair consistency. Duyen's results were not visible on the repo page, and its evaluated models are not named there.
- I did not verify whether VLSP has run any task on pronouns or address terms (none surfaced in searches).
- No Vietnamese role-play or politeness dialogue dataset with address-term annotation was found.

---

## Q3. Korean honorifics and Japanese keigo in dialogue systems and LLMs: transferable lessons (LABEL: transferable, not Vietnamese evidence)

### Takeaway
Korean and Japanese work shows that **LLMs still drift in speech level** and mishandle role-based register, especially in multi-turn and complex contexts. The most effective practical tools are (a) explicit per-speaker register state fed into the prompt, (b) fine-tuning over prompting for context-aware honorific conversion, and (c) deterministic post-hoc checkers that flag sentence-level slips. All three transfer to Vietnamese pronoun pairs.

### Cited Findings
- [Korean] LoCar (ACL 2026 Industry): reports that fine-grained Korean honorific control remains unstable in current LLMs. Its pipeline uses LLM augmentation to create honorific variants of single-turn test items, i.e., explicit testing of speech level. [peer-reviewed industry; details from search snippet only, PDF not readable] — [aclanthology 2026.acl-industry.148](https://aclanthology.org/2026.acl-industry.148.pdf)
- [Korean] NormGenesis (Hong, Choi, Kim, Dongguk Univ.; arXiv 2509.18395, Sep 2025): states that existing models frequently show inconsistent honorific usage and weak handling of role-based social dynamics. It conditions generation on style parameters (tone, honorific usage, relational distance, emotional alignment) and uses exemplar-guided iterative refinement (about 1.2 rounds per instance). This raised Korean linguistic quality from 3.589 to 4.910 and norm alignment from 4.577 to 4.908 (5-point), and native speakers preferred it over untuned GPT-4o-mini in 68% of Korean cases. It also models **Violation-to-Resolution** dialogues (violation → recognition → repair). [preprint] — [arXiv 2509.18395](https://arxiv.org/html/2509.18395v1)
- [Korean] KoCoSa: when generating dialogues with GPT-4, the authors fixed each speaker's politeness level by classifying it with a pre-trained formality classifier and **inserting it into the prompt**, to keep each speaker's register consistent. [preprint] — [arXiv 2402.14428](https://arxiv.org/pdf/2402.14428)
- [Korean] A Korean LLM-text detection paper uses a four-level speech-level classifier. It notes that LLMs tend to collapse into a single formal register, and uses formal ratio and speech-level entropy as features. [preprint] — [arXiv 2610.22940](https://arxiv.org/pdf/2610.22940)
- [Korean] ko-speechlevel: a deterministic, dependency-free checker that classifies each sentence by its final ending into 4 levels (hasipsio/haeyo/hae/haera). It flags sentences that slip outside the expected level, with offsets. It scores (judged − violations)/judged, marks ambiguous cases `unknown` and excludes them, skips code and quotes, and has a **streaming checker** plus promptfoo/vitest integrations. Limitation: it judges only sentence endings and has no LLM-drift data. [repo] — [GitHub LeeGyeongPil/ko-speechlevel](https://github.com/LeeGyeongPil/ko-speechlevel)
- [Korean, practitioner] Guidance for voice agents: name the required speech level in the system prompt, include example replies, and audit transcripts for drift. [practitioner blog, not peer-reviewed] — [dograh blog](https://www.dograh.com/hub/blogs/korean-text-to-speech-voice-agents)
- [Japanese] Sekizawa & Yanaka (2023): a task where models must convert verb honorifics according to the social relationships among people in the conversation. A **fine-tuned GPT-3 outperformed prompt-based GPT-3** on context-aware honorific conversion. [preprint/workshop] — [arXiv 2306.03055](https://arxiv.org/pdf/2306.03055)
- [Japanese] JNLP work on contextual honorifics: an acceptability-judgment task plus an honorific conversion task requiring context. Models lag on sentences with complex structures. [peer-reviewed journal] — [J-STAGE JNLP 31(3)](https://www.jstage.jst.go.jp/article/jnlp/31/3/31_1292/_article/-char/en)
- [Japanese] LREC 2026 evaluates LLM social intelligence via Japanese honorifics in email generation. GeBNLP 2026 builds a controlled benchmark varying formality and gender-indexing in user questions. JP-TL-Bench notes that EN→JA systems often pick the wrong formality (too casual or misapplied keigo). [peer-reviewed / preprint; snippet-level verification only] — [LREC 2026.lrec-1.154](https://aclanthology.org/2026.lrec-1.154.bib); [GeBNLP 2026.gebnlp-1.7](https://aclanthology.org/2026.gebnlp-1.7.pdf); [JP-TL-Bench arXiv 2601.00223](https://arxiv.org/pdf/2601.00223)
- [Japanese] Yin et al. study how prompt politeness affects LLM performance cross-lingually, drawing on keigo. [preprint] — [arXiv 2402.14531](https://www.arxiv.org/pdf/2402.14531v2)

### Inferences
- Transferable lesson 1: **make register an explicit per-speaker state variable fed into the prompt** (KoCoSa, NormGenesis). For Vietnamese this means `{interlocutor, self_term, address_term, particles, closeness_stage}`.
- Transferable lesson 2: **deterministic validators are cheap and effective as regression tests and runtime guards** (ko-speechlevel). Vietnamese is arguably easier, because pronoun-pair violations are lexical tokens rather than morphological endings. However, Vietnamese kin terms double as third-person references and common nouns, so the validator has to handle that.
- Transferable lesson 3: if prompting plateaus, **fine-tuning (or LoRA) on relation-conditioned dialogues beats prompting** for context-aware register (Sekizawa & Yanaka). Sentence complexity and long contexts degrade performance (JNLP).
- Transferable lesson 4: model **repair** (NormGenesis V2R). If the companion slips (e.g., says "em" to the mother), it can self-correct in-character ("Dạ cháu xin lỗi bác, cháu quen miệng ạ"), which is more natural than silent regeneration in some designs.
- Transferable lesson 5: LLMs default to a single "safe" register (Korean detection paper). The Vietnamese analogue is defaulting to *tôi–bạn* (Duyen PR4) or carrying the dominant *em–anh* pair into other interlocutors.

### Gaps
- I could not read the LoCar PDF body, so its numeric results and recommendations are unverified.
- No Korean or Japanese paper found that specifically evaluates **multi-interlocutor** register switching (one persona speaking to several people of different status in one session), which is the closest analogue to this use case.
- Older Korean honorific-aware NMT work (e.g., honorific-aware Korean MT papers circa 2021–2022) was not retrieved in this session.

---

## Q4. Practical prompt and structure techniques, validators, and failure modes

### Takeaway
No Vietnamese-specific study evaluates these techniques. The best-supported design (by analogy to Korean and Japanese evidence plus Duyen's taxonomy) is: an explicit **interlocutor registry with pronoun-pair state** injected every turn, few-shot exemplars per interlocutor, a **deterministic post-generation validator** for pair violations (PR1/PR2/PR4-style), and multi-turn regression tests targeting cross-turn switching (PR3). The main failure modes are reverting to the dominant *em–anh* pair, mixing self-terms within a reply, falling back to *tôi–bạn*, and dropping deference particles.

### Cited Findings
- Explicit register in the prompt keeps per-speaker politeness consistent in LLM-generated dialogue (KoCoSa feeding classifier-derived formality into GPT-4 prompts). [preprint, Korean] — [arXiv 2402.14428](https://arxiv.org/pdf/2402.14428)
- Practitioner recipe: state the speech level in the system prompt, give example replies, audit for drift. [practitioner, Korean] — [dograh blog](https://www.dograh.com/hub/blogs/korean-text-to-speech-voice-agents)
- Deterministic sentence-level checker with streaming mode and test-framework integration as a pattern for guarding LLM output. [repo, Korean] — [ko-speechlevel](https://github.com/LeeGyeongPil/ko-speechlevel)
- Relationship-keyed pronoun table as a fix for wrong Vietnamese pronoun mapping. [repo, Vietnamese] — [which-dialect PR #1](https://github.com/nguyen18/which-dialect/pull/1)
- Error taxonomy for Vietnamese: wrong address term for age/status (PR1), self-term not licensed by address term (PR2), cross-turn switching (PR3), textbook *tôi/bạn* where kin terms are needed (PR4), plus deference-word and particle errors. [preprint/repo, Vietnamese] — [Duyen](https://github.com/sNora0912/Duyen)
- Formal Vietnamese register is marked by sentence-final *ạ* (and honorific address such as *quý vị*), which IWSLT used as tagged formality markers. [shared task] — [IWSLT 2023 Formality](https://iwslt.org/2023/formality)
- Exemplar-guided refinement and violation-to-resolution modelling improved Korean norm alignment. [preprint, Korean] — [NormGenesis](https://arxiv.org/html/2509.18395v1)

### Inferences (design proposals, not empirically validated for Vietnamese)
- **State schema** (injected each turn, near the end of the prompt so it is not diluted by long history):
  ```
  current_interlocutor: "me_cua_anh_Minh"
  relation: "mẹ bạn trai"; closeness_stage: 0|1|2
  self_term: "cháu"; address_term: "bác"; particles_required: ["dạ","ạ"]
  third_person_refs: {boyfriend: "anh Minh" | "anh ấy"}
  forbidden_self_terms: ["em","tôi","mình","tớ"]; forbidden_address_terms: ["anh","chị","em","bạn"]
  ```
  Keep a separate registry entry per known person (boyfriend, his mother, father, siblings), and set *who is speaking now* explicitly. In multi-party chat, tag every incoming message with speaker ID. Never let the model infer the interlocutor from content alone.
- **Few-shot exemplars**: 2–4 short exchanges per interlocutor/stage, including a hard case. For example, the mother asks about the boyfriend, and the correct answer uses *cháu/bác* while referring to him as *anh Minh*: "Dạ, anh Minh dạo này bận lắm ạ, cháu cũng nhắc anh ấy ăn uống đầy đủ rồi bác ạ." Include a contrast exemplar showing the wrong *em–anh* carry-over labelled as wrong (use sparingly).
- **Validator (regex plus light heuristics)**, run after generation and before sending:
  - Tokenize on word boundaries (Vietnamese syllables are space-separated). Flag forbidden **sentence-initial or clause-initial self-terms** (e.g., `^(Em|Tôi|Mình)\b` when talking to the mother) and forbidden **address vocatives** (e.g., `\b(anh|em)\s*(ơi|à|nhé|nha)\b` used toward the mother).
  - Allow kin terms in third-person or compound use: *anh Minh*, *anh ấy*, *em gái*, *anh trai*, *em bé*, *chị Lan*. Whitelist `anh\s+(ấy|[A-ZĐ][a-zà-ỹ]+)` and kin compounds. Otherwise, false positives on "anh" will be frequent.
  - Check pair consistency: if the reply contains self-term *cháu*, the address must be in {bác, cô, chú, dì, ông, bà}. If it contains *con*, the address must be in {mẹ, má, bố, ba} (PR2).
  - Check deference: when speaking to an elder, require at least one *ạ* or *dạ* per reply, or per N sentences (PF1/FP analogue).
  - On violation: regenerate with the violation named in a corrective system note, or do a minimal-edit repair pass. Log the failure for eval.
  - Optionally use an LLM-judge second pass (Duyen used Claude as a judge) for cases the regex can't decide.
- **Expected failure modes** (from the Duyen taxonomy plus Korean drift findings; magnitudes unknown):
  1. Dominant-pair carry-over: *em–anh* leaks into speech to the mother after long boyfriend chats (PR3 cross-turn).
  2. Mixed self-terms within one reply (*cháu … em …*) (PR2).
  3. Neutral fallback *tôi–bạn*, especially from models trained heavily on translated data (PR4).
  4. Wrong rank or address: calling the mother *cô* when *bác* is expected, or *chị* (PR1).
  5. Premature intimacy: switching to *con–mẹ* without trigger. This is a social error rather than a grammatical one.
  6. Missing *dạ/ạ* toward elders, or overuse toward the boyfriend (register bleed).
  7. Third-person confusion: referring to the boyfriend as *em* or *anh* without a name when talking to the mother, which is ambiguous ("anh" could read as addressing someone).
- **Stage transitions** (*cháu → con*) should be explicit, logged events triggered by a user or mother cue or a settings change, never by model discretion. Optionally the companion can ask ("Dạ, cháu gọi bác là mẹ được không ạ?") in line with the cultural norm of letting the elder initiate or approve.
- **Evaluation**: build a multi-turn test set (interlocutor switches mid-session, long boyfriend history then mother message, adversarial prompts from the mother asking about "anh"). Score with the validator (automatic M-Acc-style pair-match rate) plus native-speaker spot checks. Track per-model results.

### Gaps
- No empirical Vietnamese data on how much state-injection, few-shot or validators reduce pronoun errors. Effect sizes must be measured in-house.
- No published Vietnamese pronoun-pair validator library was found (only the Korean analogue).
- Unknown how current frontier models (GPT-5.x, Gemini 3.x, Qwen 3.x, Claude) differ on this. No public leaderboard covers it as of Dec 2026, as far as this search found.
