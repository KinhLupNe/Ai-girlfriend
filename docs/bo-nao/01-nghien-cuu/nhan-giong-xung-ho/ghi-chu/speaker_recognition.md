# On-device speaker recognition for a personal voice companion (Electron, Windows): is this the owner speaking?

Research date: 2026-12-08. About 19 tool calls. Most model numbers come from 2023–2024 papers and READMEs; the newest dated items are 2026 forum posts and arXiv papers. Dates are flagged where they matter.

## 1. Which speaker-embedding models are state of the art yet small enough for real-time laptop CPU? (size, VoxCeleb EER, latency)

### Takeaway
CAM++ (7.2M params, 0.65% EER on Vox1-O) and ERes2Net-base or ResNet34 (6–7M params, about 0.84–1.05% EER) are the best accuracy-per-size choices. Each is about 26–40 MB as an fp32 ONNX file. ECAPA-TDNN is larger (20.8M) and no better. Big ResNet293 or W2V-BERT models improve the EER by only fractions of a percent and are not worth it on a laptop CPU.

### Cited Findings
- 3D-Speaker benchmark table (params / EER on VoxCeleb1-O / CN-Celeb / 3D-Speaker): Res2Net 4.03M / 1.56% / 7.96% / 8.03%; ResNet34 6.34M / 1.05% / 6.92% / 7.29%; ECAPA-TDNN 20.8M / 0.86% / 8.01% / 8.87%; ERes2Net-base 6.61M / 0.84% / 6.69% / 7.21%; CAM++ 7.2M / 0.65% / 6.78% / 7.75%; ERes2NetV2 17.8M / 0.61% / 6.14% / 6.52%; ERes2Net-large 22.46M / 0.52% / 6.17% / 6.34% — [3D-Speaker GitHub](https://github.com/modelscope/3D-Speaker)
- 3D-Speaker is Apache-2.0. Its 2024.4 release added an ONNX Runtime inference path and a lighter, faster ERes2NetV2. The newest dated news entry is 2024.12 (diarization), so treat the model zoo as mature but not recently updated — [3D-Speaker GitHub](https://github.com/modelscope/3D-Speaker)
- WeSpeaker provides pretrained VoxCeleb models with ONNX exports for ResNet34(/LM), ResNet152/221/293_LM, CAM++(/LM), ECAPA512/1024(/LM) and Gemini_DFResnet114_LM. It also has CNCeleb ResNet34 and multilingual VoxBlink2 SimAMResNet34/100 (plus a VoxCeleb2 fine-tuned "_ft" version). ReDimNet and W2V-BERT2.0 models have no ONNX export. "LM" (large-margin fine-tuned) models "may perform better on audio over 3s" — [WeSpeaker pretrained.md](https://github.com/wenet-e2e/wespeaker/blob/master/docs/pretrained.md)
- ONNX file sizes in the sherpa-onnx model collection: wespeaker_en_voxceleb_resnet34(_LM) 26.5 MB; wespeaker_en_voxceleb_CAM++(_LM) 29.3 MB; 3dspeaker campplus en_voxceleb 29.6 MB; 3dspeaker campplus zh_en_16k-common_advanced 28.3 MB; 3dspeaker eres2net_base_200k zh-cn 39.6 MB; 3dspeaker eres2netv2 zh-cn 71.4 MB; eres2net_large 116 MB; nemo titanet_small 40.3 MB; titanet_large 101 MB; nemo speakernet 23.4 MB; wespeaker resnet293_LM 114 MB — [HF csukuangfj/speaker-embedding-models](https://huggingface.co/csukuangfj/speaker-embedding-models/tree/main)
- Vendor benchmark (Picovoice, not independent): Eagle 0.18% EER vs SpeechBrain 0.49% vs pyannote 0.70%. WeSpeaker is said to be included. Picovoice says Azure Speaker Recognition could not be benchmarked — [Picovoice benchmark, via search](https://picovoice.ai/docs/benchmark/speaker-recognition/)
- Off-the-shelf speech-aware LLMs are poor speaker verifiers, with EER above 20% on VoxCeleb1. A dedicated embedding model is still needed; the paper injects ECAPA-TDNN embeddings into the LLM — [arXiv 2603.10827](https://arxiv.org/html/2603.10827v1)

### Inferences
- For a companion app, CAM++ (WeSpeaker or 3D-Speaker export, about 29 MB) or WeSpeaker ResNet34_LM (26.5 MB) are the obvious defaults. They are small enough to bundle, and embedding a 2–5 s utterance on a CPU should take tens of milliseconds (estimated from param counts; not measured).
- int8 quantization could shrink the files to about a quarter, but I found no published accuracy numbers for quantized speaker models.

### Gaps
- I found no published per-utterance CPU latency or RTF numbers for CAM++/ResNet34/ECAPA on a laptop CPU. The CAM++ paper (Interspeech 2023) reports speed comparisons, but I did not fetch it. This needs benchmarking in the app.
- TitaNet EER numbers were not retrieved; NeMo docs were not fetched.

## 2. ONNX exports and JavaScript runtimes (onnxruntime-web/node, sherpa-onnx Node/WASM); feature extraction

### Takeaway
sherpa-onnx is the practical path. It ships ready-made ONNX speaker models (WeSpeaker, 3D-Speaker, NeMo), a native Node addon (`sherpa-onnx-node`, multi-threaded) and a WASM build (`sherpa-onnx`, single-thread). Fbank feature extraction happens inside the library, so no JS fbank port is needed. The raw ONNX files on onnxruntime-web would need a Kaldi-compatible 80-dim fbank written in JS; I found no maintained one.

### Cited Findings
- The sherpa-onnx speaker identification docs point to a dedicated release, "speaker-recongition-models" (typo is in the tag name). The release notes say each model has its own license, and the models come from 3D-Speaker and WeSpeaker — [sherpa-onnx docs](https://k2-fsa.github.io/sherpa/onnx/speaker-identification/index.html); [release page](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models)
- The npm package `sherpa-onnx` is WebAssembly-based and has no multi-threading. `sherpa-onnx-node` is the node-addon-api package and supports multi-threading — [search summary of npm / sherpa docs](https://npmjs.com/package/sherpa-onnx)
- nodejs-addon-examples includes `test_speaker_identification.js` (identify speakers from audio) and `test_offline_speaker_diarization.js`. For Electron, the README says to use `enableExternalBuffer: false` for "runtimes such as Electron that require JavaScript-owned buffers" — [sherpa-onnx nodejs-addon-examples](https://github.com/k2-fsa/sherpa-onnx/tree/master/nodejs-addon-examples)
- sherpa-onnx has a SpeakerEmbeddingManager concept: register, search and verify named embeddings. A documented example exists for the Rust API; the JS diarization API takes an embedding-extractor config — [Rust example](https://csukuangfj.github.io/sherpa/onnx/rust-api/examples/speaker_embedding_manager.html); [JS diarization API](https://csukuangfj.github.io/sherpa/onnx/javascript-api/examples/api_speaker_diarization.html)
- 3D-Speaker has its own `runtime/onnxruntime` scripts (2024.4) — [3D-Speaker GitHub](https://github.com/modelscope/3D-Speaker)

### Inferences
- Recommended architecture: run speaker embedding in the Electron main process (or a utilityProcess or worker) with `sherpa-onnx-node`. Feed it 16 kHz PCM segments that the renderer's Silero VAD already cuts, and get back a 192- or 256-dim embedding. This avoids writing fbank in JS and keeps the renderer free.
- The WeSpeaker/3D-Speaker models expect 16 kHz input with 80-dim Kaldi-style log-mel fbank (25 ms window, 10 ms shift) and CMN. This is standard for these toolkits, but I did not confirm it on a fetched page; verify it in the model metadata or sherpa source.

### Gaps
- I did not confirm prebuilt Windows binaries for `sherpa-onnx-node` speaker APIs or Electron ABI compatibility. The README is silent on Windows; check npm platform packages.
- I found no JS/TS implementation of Kaldi fbank for an onnxruntime-web-only route.

## 3. Short utterances, far-field, noise, enrollment size, cross-language (Vietnamese)

### Takeaway
Accuracy drops sharply below about 3 s. On VoxCeleb1-O, the best small models go from about 0.6% EER (full length) to about 1.5% (2 s), and generic ECAPA reaches about 18% at 1 s. Out-of-domain language hurts a lot: VoxCeleb-trained models score about 15–18% EER on Vietnamese test sets, against about 6.5–8% when trained or fine-tuned on Vietnamese data. Multilingual models (VoxBlink2-trained, 3D-Speaker "16k-common") and enrolling the owner in their own language and room are the mitigations.

### Cited Findings
- ERes2NetV2 on VoxCeleb1-O: 0.61% EER full-length, 0.98% at 3 s, 1.48% at 2 s. The authors say current SV models "lose effectiveness" on short clips — [arXiv 2406.02167 (Interspeech 2024)](https://arxiv.org/abs/2406.02167)
- An ECAPA-TDNN baseline goes from 2.393% EER at 3 s to 18.437% at 1 s. Retraining on 1 s segments gives 10.346%, and the proposed VAM-ECAPA gives 8.334% at 1 s — [arXiv 2609.25007 (2026)](https://arxiv.org/pdf/2609.25007)
- On the short-utterance Vox1-S set: ECAPA-TDNN 11.05% EER, fwSE-ResNet-87 9.02%; ECAPA2 is 12.2% relatively better than the latter — [ECAPA2 arXiv 2401.08342](https://arxiv.org/pdf/2401.08342)
- Training on random 2 s chunks reduces train/test duration mismatch (SdSV 2021) — [SJTU SdSV 2021](https://arxiv.org/pdf/2208.01933)
- Vietnamese: on Vietnam-Celeb, a VoxCeleb2-trained model got 14.79% (E protocol) and 17.80% (H) EER. A model trained on Vietnam-Celeb-T got about 6.53% and 7.92%. Fine-tuning the VoxCeleb2 model on Vietnam-Celeb-T gave 5.79% on E. These numbers come from a search snippet of the 2026 VieSpeaker paper and were not verified on the full page — [arXiv 2606.24066](https://arxiv.org/pdf/2606.24066)
- The Vietnam-Celeb dataset was introduced at Interspeech 2023 — [ISCA Interspeech 2023, Pham et al.](https://www.isca-archive.org/interspeech_2023/pham23b_interspeech.html). VoxVietnam (multi-genre) reports that single-genre-trained models degrade substantially on multi-genre tests; Vietnam-Celeb-T model 3.25% vs VoxVietnam-T 3.03% EER on its eval — [arXiv 2501.00328](https://arxiv.org/html/2501.00328v1); [HF VoxVietnam](https://huggingface.co/datasets/hustep-lab/VoxVietnam-Dataset)
- Speaker verification is not language-independent: English-trained models did worse on unheard languages (MAV-Celeb) — [arXiv 2004.13780](https://arxiv.org/pdf/2004.13780)
- Cross-domain degradation for Chinese data, from the 3D-Speaker table: CAM++ 0.65% on VoxCeleb vs 6.78% on CN-Celeb — [3D-Speaker](https://github.com/modelscope/3D-Speaker)
- Home Assistant community project (April 2026): fixed-window speaker gate plus GTCRN denoising before ASR. The author says thresholds vary with mic array, room and distance; TV and other real speakers are "much harder" than music; separate-then-verify worked for 2 speakers but failed for 3+ and was slow on CPU — [HA forum "Make your assistant listen only to your voice"](https://community.home-assistant.io/t/make-your-assistant-listen-only-to-your-voice/1003960)

### Inferences
- Verify on VAD segments of at least 2–3 s where possible. For shorter turns, combine evidence (average embeddings across recent segments in the same session) or return "unsure" rather than deciding.
- For Vietnamese owners, prefer a model trained on large multilingual or Chinese+English data (3D-Speaker `campplus_zh_en_16k-common_advanced`, ERes2Net "200k", or WeSpeaker VoxBlink2 SimAMResNet34). Calibrate the threshold on the owner's own audio and not on published VoxCeleb thresholds. This is an inference: none of these were tested on Vietnamese in a source I read.

### Gaps
- I found no source quantifying enrollment length vs EER (for example 10 s vs 30 s vs 60 s). Standard practice is several utterances totalling about 20–60 s, but that is unverified.
- I found no specific far-field or laptop-mic numbers (VOiCES or FFSVC results were not fetched).
- I found no direct test of WeSpeaker/3D-Speaker models on Vietnamese.

## 4. Practical design patterns (enrollment, threshold calibration, continuous verification, unsure fallback, anti-spoofing, privacy)

### Takeaway
Production SDKs (Picovoice Eagle) use a guided multi-utterance enrollment with progress percentage and quality feedback, then output continuous per-frame scores. Pair that with a calibrated two-threshold design (accept / unsure / reject) and running score smoothing. Anti-spoofing models such as AASIST-L are tiny (85K params) but target TTS/VC deepfakes, and replay detection is less mature. Voiceprints count as biometric data, so store them locally with consent.

### Cited Findings
- Eagle enrollment: an `EagleProfiler.enroll()` call returns a percentage and is repeated until it reaches 100%, then `flush` and `export` produce a Profile. The Web SDK returns a `feedback` field (`AUDIO_OK`, otherwise a reason the audio was rejected). Recognition outputs per-speaker likelihood scores. SDKs: Node.js (`@picovoice/eagle-node`, Node ≥18), Web, Python, C, Android, iOS; platforms include Windows x86_64/arm64. Processing is 100% offline, but the AccessKey must be validated online against Picovoice license servers, and continued use after the trial requires contacting sales — [Picovoice Eagle README](https://raw.githubusercontent.com/Picovoice/eagle/main/README.md); [Eagle docs](https://picovoice.ai/docs/eagle/)
- Picovoice notes that EER describes a single threshold point, and that real-world accuracy depends on audio quality, enrollment length and noise — [Picovoice blog, via search](https://picovoice.ai/blog/evaluating-speaker-recognition-performance/)
- Cloud alternatives are disappearing: Azure AI Speaker Recognition retired by 30 Sep 2025 with no replacement — [Picovoice "State of speaker recognition" (updated Jan 2026)](https://picovoice.ai/blog/state-of-speaker-recognition/). Amazon Connect Voice ID exit in May 2026 is per a Picovoice search snippet only (vendor source, unverified).
- Fixed-window gating with block-reconstruction (keep one block before the first accepted block and one after the last) "significantly reduces missing beginning/ending words" — [HA forum, Apr 2026](https://community.home-assistant.io/t/make-your-assistant-listen-only-to-your-voice/1003960)
- Anti-spoofing: AASIST-L has about 85K params and about 0.99% EER on ASVspoof2019 LA (logical access = TTS/VC); full AASIST has about 298K — [AASIST arXiv 2110.01200](https://www.arxiv.org/pdf/2110.01200); [HF AASIST-L](https://huggingface.co/SpeechAntiSpoofingBenchmarks/AASIST-L). For replay (PA), small CNNs reached 0.88% EER on ASVspoof2019 PA — [Interspeech 2019](https://www.isca-archive.org/interspeech_2019/biaobrzeski19_interspeech.html). PA numbers may be inflated by trailing silence in the dataset — [arXiv 1909.10324](https://arxiv.org/abs/1909.10324v1)
- Spoofing-aware SV robust to domain and channel mismatch is an active research area — [arXiv 2409.06327](https://arxiv.org/pdf/2409.06327)

### Inferences
- Suggested flow:
  - **Enrollment:** 5–10 prompted sentences in Vietnamese and in the owner's normal room and mic, reject segments under about 2 s, and store the mean (L2-normalized) embedding plus the individual ones.
  - **Calibration:** score the enrollment utterances against each other (leave-one-out) to get the owner's own score distribution, and score a bank of other-speaker utterances (or impostor embeddings from public data). Set an accept threshold and a lower reject threshold, with "unsure" in between.
  - **Runtime:** EMA or majority vote across consecutive VAD segments in the same conversation turn.
  - **Adaptation:** slowly add high-confidence owner segments to the profile, capped to avoid drift.
- Ask the owner to re-enroll when the score distribution drifts, for example after changing the mic.
- Anti-spoofing is probably overkill for a companion. It matters only if speaker ID gates sensitive actions; for those, use an explicit confirmation instead.
- Privacy: keep embeddings on the local disk (optionally encrypted with OS-level DPAPI or safeStorage in Electron), never upload them, provide a "delete my voiceprint" control, and don't enroll guests without their consent. Vietnam's Decree 13/2023 and GDPR Art. 9 class biometric data as sensitive, but this is from background knowledge and was not verified in this session.

### Gaps
- I found no sourced, recommended cosine threshold values. They are model-specific and must be calibrated.
- I did not retrieve Picovoice's minimum enrollment duration or exact feedback code list.
- I found no lightweight replay-detection model with an ONNX export ready for JS.

## 5. Owner vs. a person on speakerphone (8 kHz telephone band-limited audio through a loudspeaker)

### Takeaway
Telephone band-limiting produces a large channel mismatch. The relevant risk is false rejection of real callers, not false acceptance: a different person's voice through a phone speaker should still score low against the owner's wideband profile, because both the speaker and the channel differ. The bigger risk is the owner's own voice played back, which is a replay attack. Spectral cues such as no energy above about 3.4–4 kHz could serve as a cheap "phone channel" detector.

### Cited Findings
- With bandwidth mismatch, downsampling the wideband signal to 8 kHz gave 40–70% relative improvement (i-vector, NIST SRE 2010/TIMIT). Wideband still outperformed narrowband in matched conditions — [ANU, i-vector SV for narrowband speech](https://researchportalplus.anu.edu.au/en/publications/i-vector-speaker-verification-for-speech-degraded-by-narrowband-a/)
- Wideband-trained models lose accuracy on telephone audio because the high bands are missing. Bandwidth expansion gave a 4.4% EER reduction on NIST SRE 2010 telephone data, and mixed-bandwidth training "significantly" reduces EER — [Odyssey 2020, Sivaraman et al.](https://www.isca-archive.org/odyssey_2020/sivaraman20_odyssey.pdf)
- A study of 16 kHz vs 8 kHz x-vector mismatch proposes using the 16 kHz model on 8 kHz/telephone data — [arXiv 2007.14146](https://arxiv.org/pdf/2007.14146.pdf)

### Inferences
- For "owner vs. someone on speakerphone", a standard verifier should reject the remote person, because the speaker differs and the channel mismatch pushes scores even lower. To also label them as "a phone voice" (so the companion can address them differently), add a simple band-energy heuristic: the ratio of energy above 4 kHz to energy at 300–3400 Hz on the VAD segment. Alternatively, use a small classifier for the "phone/loudspeaker channel".
- If the owner phones in through speakerphone, the verifier will likely reject them. That is acceptable, or the owner can enroll an additional "phone" profile.

### Gaps
- I found no research specifically on acoustic re-recording of telephone audio (a phone loudspeaker picked up by a laptop mic) for speaker verification. It is closest to ASVspoof PA replay plus band-limiting, and was not studied directly in the sources found.

## 6. Open-source companion / VTuber / assistant projects that identify speakers

### Takeaway
None of the main open-source AI-companion projects (Open-LLM-VTuber, AIRI) were found to have speaker identification. Home Assistant has no native speaker ID as of its 2026.12 release, and community add-ons fill the gap. Picovoice Eagle is the main turnkey on-device SDK, but it needs an online-validated AccessKey and a commercial license after the trial.

### Cited Findings
- Home Assistant's 2026.12 release notes say a voice satellite isn't signed in to a user account, so HA can't tell who is speaking — [HA 2026.12 release, via search](https://www.home-assistant.io/blog/2026/12/02/release-202612/). Users have long requested speaker recognition in Assist/Wyoming — [HA community thread](https://community.home-assistant.io/t/speaker-recognition-in-voice-assistant/654276)
- Community projects:
  - `Speaker-ID`: a local REST service for enroll/identify that plugs into the HA Assist pipeline — [GitHub mirror](https://gh.r-mj.com/Identitry/speaker-id)
  - A speaker-verification proxy that filters TV voices — [HA forum](https://community.home-assistant.io/t/i-built-a-speaker-verification-proxy-that-filters-out-tv-noise-from-voice-commands/986233)
  - `wyoming-sherpa-onnx`: GTCRN denoise, then a speaker gate, then Qwen3-ASR, fully local (April 2026) — [HA forum](https://community.home-assistant.io/t/make-your-assistant-listen-only-to-your-voice/1003960)
- Picovoice publishes a "speaker-aware voice assistant" cookbook built on Eagle — [Picovoice cookbook](https://picovoice.ai/cookbook/ai-voice-assistant-speaker-recognition/)
- Searches for speaker or voiceprint features in Open-LLM-VTuber and AIRI (moeru-ai) returned nothing relevant — [search: Open-LLM-VTuber/AIRI](https://cnb.cool/vmss/airi)

### Inferences
- A sherpa-onnx based owner-verification module would be a differentiating feature for this app compared with other open-source companions.

### Gaps
- I could not search the GitHub issue trackers of Open-LLM-VTuber or AIRI directly (the `gh` CLI was unavailable), so absence there is not confirmed.
- I did not research Rhasspy/Mycroft/OVOS speaker-ID plugins or Neuro-sama-like projects; no sources were found in the time budget. Rhasspy and Mycroft are largely inactive, which is background knowledge, not verified.
- Licenses: 3D-Speaker code is Apache-2.0. WeSpeaker says pretrained models follow their dataset license (VoxCeleb is cited as CC BY 4.0, which permits commercial use with attribution). sherpa-onnx says "each model has its own license". I did not check the license of each ONNX file individually, nor the ModelScope model-card licenses for the 3D-Speaker zh/en "common" models.
