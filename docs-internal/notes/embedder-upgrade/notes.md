# Embedder upgrade for semantic memory

Status: spec written and phone check passed 2026-12-13 (`docs-internal/specs/embedder-upgrade/spec.md`). Probed 2026-11-06.

Question: should semantic memory move off `Xenova/all-MiniLM-L6-v2`, and is there a high-quality tier worth a setting?

## Rulings

- **R1 (2026-11-06):** the default moves to `Xenova/bge-small-en-v1.5`. Replaced by R4.
- **R2 (2026-11-06):** the high-quality tier is deferred.
- **R3 (2026-12-13):** diary recall passes the closest X older entries with no similarity floor. X is a player setting, default 2. The newest three entries still always go in.
- **R4 (2026-12-13):** one model, `MongoDB/mdbr-leaf-mt`, for semantic memory and help search. The slightly worse help Search tab is accepted.

### Grill answers (2026-12-13)

The user confirmed these. The spec is `docs-internal/specs/embedder-upgrade/spec.md`.

| # | Topic | Ruling |
|---|---|---|
| Q1 | Download | Players with a semantic feature already on get LEAF quietly, the first time the game or the help window needs it. Until then the feature falls back as it does today. |
| Q2 | Range of X | 1 to 5, default 2. |
| Q3 | Name of X | "Older Entries", under Diary Recall, shown only while Diary Recall is on. |
| Q4 | Android check | Before any LEAF build work. The spec can be written first. |
| Q5 | Discord help bot | The server learns both models first, and deploys before the app release. Its saved past answers are indexed again. |
| Q6 | Source | Our own copy of the tested files on our Hugging Face account, as for the voice model, with credit. |
| Q7 | Scope | One spec. The diary setting is built first, and the LEAF part waits for Q4. |
| Q8 | Old files | The app deletes only the MiniLM files, once LEAF has loaded on that device. |
| Q9 | Repeated entries | Diary Recall keeps its near-duplicate skip. The next closest entry takes the place. |
| Q10 | Phone pass bar | LEAF loads without a crash, ranks the test memories as on the PC, and embeds one action within 2 seconds (`EMBED_BOUND_MS`). |
| Q11 | Phone failure | Every platform keeps MiniLM, the diary setting still ships, and the model choice goes back to the user. |
| Q12 | Cutoffs | The measured values below, except Semantic Lore (Q14). The build checks the near-duplicate value again, because it comes from one save. |
| Q13 | Tests | The existing test points, plus one hand-run check against the real model. |
| Q14 | Semantic Lore minimum | **0.67**, not 0.65. See the table under this one. |
| Q15 | Phone bar, added | Eight typical memories in one call within 10 seconds, and the right memory in the top 12 for at least 95% of the 264 actions. |

**Semantic Lore again, on both test worlds.** The table further down holds one world only (Vane Hollow). These are the sums over both worlds, each with imported and authored names:

| Minimum | Right entries | Wrong entries | Precision | Recall |
|---|---|---|---|---|
| MiniLM 0.39 (today) | 80 | 11 | 88% | 68% |
| LEAF 0.65 | 91 | 26 | 78% | 77% |
| LEAF 0.66 | 83 | 19 | 81% | 70% |
| **LEAF 0.67** | 77 | 14 | 85% | 65% |

The two name styles use the same actions, so the sums are not independent samples.

Facts for the spec:

- **Full 1,024-number vectors, one byte per number in the shipped section vectors.** Help search scored the same as with full precision, and better than 512 or 384 numbers:

  | Vectors | Known-answer top five (of 100) | Blind top five (of 107) | MRR known / blind |
  |---|---|---|---|
  | 1,024 | 53 | 62 | 0.397 / 0.447 |
  | 1,024, one byte each | 54 | 62 | 0.399 / 0.447 |
  | 512 | 53 | 61 | 0.381 / 0.437 |
  | 384 | 50 | 61 | 0.364 / 0.424 |

  The vectors take about 1 MB that way. Today's file is 1.6 MB. Script: `.scratch/embedder-probe/help-dims-leaf.ts` (untracked).
- **The recall tool borrows `DIARY_SIM_THRESHOLD`.** It keeps its floor when Diary Recall loses its own.
- **The Diary Recall help text says that it costs nothing extra.** That is true only at X = 2.
- **The bot hard-codes MiniLM** in `src/discordBot/queryEmbedder.js` (FormamorphServer), and refuses a help pack with another `formatVersion`.
- **The worker needs** a LEAF load path, the query prefix, and a query or document flag. The cached-file list needs `onnx/model_quantized.onnx_data`.

## ▶ Resume here: build LEAF into the app

**LEAF passed on a real phone, and our copy is online.** R4 picks LEAF q8 (23 MB) for every feature. R3, the top-X diary setting, works with any model.

- **Our copy:** [JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph](https://huggingface.co/JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph), pinned in [embeddingModelPin.json](../../../src/lib/embeddingModelPin.json). Its five model files match the tested ones by hash. It loads in Node and in Chromium.
- **Next:** tickets 03 to 06 of the spec.
- **Optional, not tested:** e5-small-v2 (best small model on the LMEB memory benchmark) and `Mercity/memory-retrieval-minilm-l6-v2` (MiniLM tuned on message-to-memory pairs, no stated license).

### Phone check (2026-12-13)

A Pixel 8 with Chrome 156, against Chromium 151 on the PC. Both ran the same page: a worker, WASM, one thread, and the app's own ONNX runtime (onnxruntime-web 1.31.1). The model files came from the PC.

| | MiniLM, PC | LEAF, PC | MiniLM, phone | LEAF, phone | Limit for LEAF |
|---|---|---|---|---|---|
| Load | 484 ms | 472 ms | 2,192 ms | 2,046 ms | – |
| First action after load (also the slowest) | 53 ms | 69 ms | 388 ms | **336 ms** | 2,000 ms |
| One action (median) | 7.5 ms | 9.8 ms | 39 ms | 50 ms | – |
| Eight memories in one call (median) | 94 ms | 92 ms | 436 ms | 437 ms | – |
| Eight memories in one call (slowest of 56) | 172 ms | 170 ms | 782 ms | **780 ms** | 10,000 ms |
| Right memory in the top 12 | 87.1% | 96.2% | 87.1% | **96.2%** | 95% |
| Top 12, memories in calls of eight | 87.5% | 95.5% | 87.5% | 95.5% | Information only |
| Runtime memory | 79 MB | 54 MB | 79 MB | 54 MB | – |

- **LEAF passes every limit.** No action and no call went over its limit.
- **The phone ranks exactly like the PC.** None of the 264 ranks moved, for either model, one at a time or in calls of eight.
- **Reference for the app build: 96.2% (LEAF) and 87.1% (MiniLM)** in a browser worker on the app's runtime, and 95.5% and 87.5% with memories in calls of eight. The Node numbers below (95.8% and 87.5%) come from another runtime. One action of 264 crosses the top 12 line for each model.
- **Calls of eight leave little room:** 252 of 264 actions, where 95% needs 251.
- **Not covered:** other phones, and the Android app, which runs in a WebView with its own memory limits. The finished Android build gets one more phone check before release.

Run it again: `node docs-internal/notes/embedder-upgrade/phone-check/serve.mjs`, then open the printed address on the phone. Both models must be in the Transformers.js cache. Results go to `.scratch/phone-check/results/`. The memories, actions and labels are in [semantic-oblique-cases.json](../../../testing/baseline/semantic-oblique-cases.json).

### LEAF confirmation (2026-12-13)

LEAF was picked from about a dozen models on the old 61 cases, so it needed fresh data. The rule was written before any story, action or score existed: better means that the 95% interval of the MRR gap is above 0, and the top 12 is not lower.

Data: eight new 60-turn stories in eight genres, written by the cloud default model. The game's own summary prompt wrote the memories. Two agents, blind to the models, wrote 264 hinting actions (33 per story). Labels were frozen before the single scoring run.

| Model | Download | Top 2 | Top 5 | Top 12 | MRR | Wins / losses against MiniLM | MRR gap (95%) |
|---|---|---|---|---|---|---|---|
| MiniLM q8 (today) | 23 MB | 54.2% | 74.6% | 87.5% | 0.549 | – | – |
| **LEAF mt fp16 (contender)** | 46 MB | 64.4% | 85.2% | 95.1% | 0.656 | 117 / 57 | **+0.107 (0.058 to 0.157)** |
| LEAF mt q8 (reference) | 23 MB | 66.3% | 82.6% | 95.8% | 0.643 | 112 / 60 | +0.094 (0.045 to 0.143) |
| bge-small q8 (reference) | 34 MB | 43.6% | 67.0% | 82.2% | 0.473 | 85 / 111 | −0.076 (−0.122 to −0.029) |
| EmbeddingGemma q4 (reference) | 197 MB | 79.2% | 90.5% | 97.7% | 0.779 | 133 / 36 | +0.230 (0.177 to 0.284) |

- **LEAF passes.** The top 12 also rises by 7.6 points (95% 3.8 to 11.7). Resampling whole stories instead of actions gives an MRR gap of 0.060 to 0.157. It is ahead in seven of eight stories and level in heist (−0.01).
- **q8 does as well as fp16 here.** On the old 61 cases q8 was only level with MiniLM (23 wins, 21 losses), so confirm the file choice.
- **q8 is also faster:** 3.9 ms against 21.3 ms for a short text (Node CPU).
- **Vectors are 1,024 numbers, against MiniLM's 384.** The model card says that they can be shortened; not tested. The final vector is the `sentence_embedding` output, so the mean-pooling pipeline call in `embeddingWorker.ts` does not produce it.
- **Limits:** the stories are generated, English only, and 60 memories long, so the top 12 is a fifth of the list. A long real save is harder: on the 36 older actions MiniLM found 69% in the top 12.

### LEAF in a desktop browser (2026-12-13)

Headless Chromium, in a worker with the app's settings: WASM, one thread. Same 264 actions. Model files came from a local server, so load time excludes the download.

| | MiniLM q8 | LEAF q8 | LEAF fp16 |
|---|---|---|---|
| Load | 393 ms | 386 ms | 437 ms |
| Embed one memory (median) | 12.5 ms | 11.9 ms | 26.8 ms |
| Embed one action (median) | 9.9 ms | 12.2 ms | 26.8 ms |
| Whole tab process, after / peak | 228 / 427 MB | 198 / 392 MB | 280 / 587 MB |
| Top 12 / MRR in the browser | 87.5% / 0.550 | 96.2% / 0.644 | 95.1% / 0.656 |

- **Use q8.** It costs about the same as MiniLM, and fp16 takes about twice the time for no clear gain.
- An earlier run of the same page was about 1.7 times slower for every model, so compare within a run only.
- **Shorter vectors work, at a cost.** LEAF q8 cut to 384 numbers, MiniLM's size, gives 92.8% and 0.617. The gap to MiniLM is +0.067 (95% 0.016 to 0.116), against +0.095 (0.046 to 0.143) at 1,024. These cuts were not in the plan, so treat them as a first look.
- Embedding 16 memories at once was slower per memory than one at a time, for all three models. With q8 it also changes the vectors slightly (cosine 0.987 or higher). MiniLM does the same today.

Plan and scripts: `.scratch/embedder-probe/leaf/` (`PLAN.md`, `gen.mjs`, `score.mjs`; untracked). The memories, actions and labels are tracked in [semantic-oblique-cases.json](../../../testing/baseline/semantic-oblique-cases.json).

### LEAF cutoffs, help search and recall tool (2026-12-13)

LEAF q8, full vectors, query prefix on the query side only. Unrelated texts score much higher than under MiniLM (median digest pair 0.63 against 0.36), so MiniLM's cutoffs let nearly everything through.

| Cutoff | MiniLM today | LEAF | Evidence |
|---|---|---|---|
| `SEMANTIC_LORE_THRESHOLD` | 0.39 | **0.65** | 84% precision / 72% recall on imported names, 75% / 75% on authored names. MiniLM: 92% / 64% and 100% / 67%. Best F1 is level on imported (0.79 and 0.75), lower on authored (0.78 and 0.80). Split-half tuning picks 0.64 to 0.66. |
| `REHYDRATE_SIM_THRESHOLD` | 0.35 | **0.55** | Set by the recall tool. All expected scenes score 0.69 or more, so it drops none of them. |
| `REHYDRATE_MARGIN` | 0.15 | **0.15 (keep)** | 4 of 5 returns found, 4 of 4 charged scenes clean. MiniLM: 4 of 5 and 3 of 4. |
| `REHYDRATE_DUP_THRESHOLD`, `DIARY_DUP_THRESHOLD` | 0.75 | **0.86** | Same share of 4,950 real digest pairs (0.57%). Generated stories give 0.83. No diary fixture pair is a near-duplicate, so the diary value is UNVERIFIED. |
| `DIARY_SIM_THRESHOLD` | 0.34 | **0.55, recall tool only** | R3 removes the floor from diary recall. |
| `HELP_SEMANTIC_FLOOR`, `GUIDE_SEMANTIC_FLOOR` | 0.45, 0.37 | **0.70** | Below. Gibberish needs at least 0.67. |

`meaningThreshold` in `contextSelection.ts` is 0.39 too. Only the retrieval and narration probes use it today, so it was not tuned.

**Help search.** Same 239 questions and method as the bge test, with a new set of 717 pick replies (0 failed). A right section in the top five:

| Search | Set | MiniLM | LEAF at 0.70 |
|---|---|---|---|
| Search tab | known | 69.7% | 65.6% |
| | blind | 68.4% | 66.7% |
| Ask (with AI Search) | known | 75.7% | 76.2% |
| | blind | 77.8% | 77.5% |

- **Ask is level:** +0.1 points (95% −3.5 to 3.9).
- **The Search tab is slightly worse.** Top five: −2.9 (95% −7.5 to 1.7). Right section first: −5.9 (95% −10.9 to −0.8). It still beats keyword search alone on both sets.
- 0.70 is the best Search tab floor on the known set. For Ask, 0.72 is 1 point better on known and 2 points worse on blind, so one value serves both.

**Recall tool.** Right memory found / unrelated meaning matches when there is nothing to recall:

| Setup (both floors, margin) | Digests | Diary | Mixed |
|---|---|---|---|
| MiniLM 0.35 / 0.34, +0.15 (today) | 67% / 0.7 | 23% / 0.5 | 26% / 1.1 |
| LEAF 0.55, +0.15 | 56% / 1.2 | 28% / 0.3 | 31% / 0.9 |

Level. The digest column has 9 actions with a right answer, so one action is 11 points. Unlike bge, LEAF needs no margin of its own here.

Scripts: `.scratch/embedder-probe/leaf/cutoffs/`, `help-sweep-leaf.ts`, `help-variants-leaf.ts`, `recall-tool-sweep-leaf.ts`, `sweeps/leaf-*.mjs` (untracked).

### Wider oblique test (2026-12-13)

R1 rested on thin evidence. The 12 real-oblique cases are **two actions** ("I go through my pack…", the map seal) over six scripted runs, so "9 wins, 0 losses" was not nine independent wins.

The new set has 36 actions over three lists of real digests: one player save (100 digests, 14 actions) and two scripted runs (52 digests each, 11 actions each). One agent wrote and labeled them. It did not know the models, and the scoring script was written before the cases existed. Files: `.scratch/embedder-probe/oblique/` (untracked, because the save is private).

| | Right memory in top 3 | Top 5 | Top 12 (Memory Cap) | Top 20 | MRR |
|---|---|---|---|---|---|
| MiniLM | 17/36 | 20/36 | **25/36** | 28/36 | 0.391 |
| bge | 17/36 | 19/36 | 23/36 | 28/36 | 0.376 |
| bge, no prefix | 14/36 | 18/36 | 20/36 | 29/36 | 0.396 |

- **No difference.** Action by action, bge ranks the right memory higher 14 times, lower 15 times, and level 7 times.
- **At the Memory Cap**, bge gains 5 actions and loses 7: −5.6 points (95% −25 to 14). A moderate difference either way is still possible.
- By story: bge is one action ahead on the save (8 to 7) and on run A (8 to 7), and four behind on run B (7 to 11).
- A random order puts a right memory in the top 12 for 24% of the actions, so both models do real work.
- Limits: one writer, one reader for the labels, English only, two of the three stories share a script.

### Why bge does not win, and what else exists (2026-12-13)

**Our bge setup is correct.** On SciFact (5,183 documents, 300 questions, nDCG@10) bge scores 70.9 here against 71.3 published, and MiniLM 65.2 against 64.5 published. bge's lead exists on that benchmark and not on our text.

**What differs is the task, as far as we can tell.** SciFact matches a claim to a passage about the same subject. An oblique action and its memory often share no subject. The two models order our memories quite differently (Spearman 0.48), but are right equally often. bge also follows shared words more (ρ 0.24 against 0.15), which these actions avoid on purpose. That last link is a correlation, not a proven cause.

Ruled out as the cause: q8 rounding (fp32 is level), "I" against "you", memories that match every action, memory length, the query prefix. Training on Reddit is also a weak explanation: Reddit is 62% of MiniLM's available pairs but about 7% of its sampling weight.

Newer and other models, on the same 36 oblique actions plus the 25 diary fixture actions. Wins and losses are the rank of the right memory against MiniLM over all 61:

| Model | Released | Download | Oblique top 12 | Oblique MRR | Diary MRR | Wins / losses |
|---|---|---|---|---|---|---|
| MiniLM q8 (today) | by 2022-03 | 23 MB | 25/36 | 0.391 | 0.592 | – |
| bge-small v1.5 q8 | 2023-09 | 34 MB | 23/36 | 0.376 | 0.640 | – |
| LEAF mt q8 | 2025-08 | 23 MB | 24/36 | 0.349 | 0.683 | 23 / 21 |
| LEAF mt fp16 | 2025-08 | 46 MB | 27/36 | 0.398 | 0.739 | 23 / 15 |
| granite small r2 q8 | 2025-07 | 52 MB | 21/36 | 0.266 | 0.569 | 22 / 26 |
| granite 97m r2 q8 | 2026-04 | not checked | 20/36 | 0.270 | 0.600 | 16 / 30 |
| bekko a8m fp32 | 2026-07 | 130 MB | 23/36 | 0.258 | 0.508 | 17 / 28 |
| hs-embed-1 | 2026-10 | 152 MB | 23/36 | 0.398 | 0.630 | 21 / 20 |
| **EmbeddingGemma 300m q4** | 2025-07 | 197 MB | **31/36** | **0.576** | **0.860** | **29 / 9** |

- **No model near MiniLM's size clearly beats it.** LEAF mt fp16 is the best of them: MRR +0.064 (95% −0.025 to 0.160), so it is not proven.
- **EmbeddingGemma does beat it:** MRR +0.219 (95% 0.130 to 0.314), top 12 +9.8 points (95% 0.0 to 19.7). This is new evidence for R2. It has about 13 times MiniLM's parameters and a Gemma license. Browser and Android speed and memory are not measured.
- EmbeddingGemma 2 (2026-10) did not load in `@huggingface/transformers` 3.8.1. Its q4 file is 174 MB. Not tested.
- Also level: gte-small, mxbai-xsmall, arctic-s, all-mpnet-base. multilingual-e5-small is lower.

Other roleplay apps, read from their source on 2026-12-13:

| App | Default embedder | Notes |
|---|---|---|
| SillyTavern | `Cohee/jina-embeddings-v2-base-en` (2023, 109 MB) | Chat vectors are off by default. It inserts 3 messages at a 0.25 floor, and it offers many hosted models. |
| RisuAI | `Xenova/all-MiniLM-L6-v2` | bge-small, nomic and bge-m3 are options. |
| Agnai | `Xenova/all-MiniLM-L6-v2` | Larger models are options. |
| Talemate | `all-MiniLM-L6-v2` | gte-base and OpenAI are options. |
| AI Dungeon | Not published | Its help pages say that the Memory Bank ranks memories by relevance and that the memory system uses embeddings. |

In our library, `Cohee/jina-embeddings-v2-base-en` scores near chance, while `Xenova/jina-embeddings-v2-base-en`, the same base model, is level with MiniLM. The cause is unknown, so this says nothing about SillyTavern itself.

Scripts: `.scratch/embedder-probe/why.mjs`, `newer.mjs`, `newer2.mjs`, `newer3.mjs` (untracked).

### Help search under bge (2026-12-13)

Scripts: `.scratch/embedder-probe/help-sweep.ts` and `help-variants.ts` (untracked). 239 questions: 122 known, 117 blind. They run the app's own search over fresh vectors of all 765 sections. Floors were picked on the known set only. Every AI Search arm shares the same 717 pick replies (cloud default, 3 runs, 0 failed). Follow-ups use a stand-in first answer.

Share of questions with a right section in the top five:

| Search | Set | No semantic | MiniLM (today's floor) | bge at 0.68 |
|---|---|---|---|---|
| Search tab (keyword + semantic) | known | 59.0% | **69.7%** (0.37) | 63.9% |
| | blind | 65.0% | 68.4% | 68.4% |
| Ask (with AI Search) | known | 72.1% | 74.6% (0.45) | 74.0% |
| | blind | 76.1% | 78.1% | 76.9% |

- **Ask:** level. bge minus MiniLM is −0.8 points (95% −4.5 to 2.8).
- **Search tab:** bge is level or slightly worse: −2.9 points (95% −7.5 to 2.1). A right section comes first less often: −4.6 (95% −9.6 to 0.4).
- **Gibberish:** bge needs 0.67 to block 200 random queries, and 80% of known top hits pass that. MiniLM needs 0.35 and keeps 95%.
- **Not a setup fault:** prefix, batch size, full precision, pooling and section length leave bge at 45–51 of 100 known questions by meaning alone. MiniLM finds 58. The blind set is level (62 and 61 of 107).
- If bge ships, both floors become **0.68**, and the section vectors and help pack need a rebuild.

### Recall tool under bge (2026-12-13)

Script: `.scratch/embedder-probe/recall-tool-sweep.ts` (untracked). The cloud model wrote three queries for each of 60 actions through the app's own tool definition. The call was forced, so queries for actions with nothing to recall are unnatural. At today's values the script matches the app's `recallMatches` on every query.

Each cell: right memory found / unrelated meaning matches returned when there is nothing to recall.

| Setup (digest floor / diary floor, margin) | Digests | Diary | Both mixed |
|---|---|---|---|
| Words only | 56% / 0.0 | 5% / 0.0 | 11% / 0.0 |
| MiniLM 0.35 / 0.34, +0.15 (today) | 67% / 0.7 | 23% / 0.5 | 26% / 1.1 |
| bge at today's values | 56% / 0.6 | 12% / 0.2 | 30% / 0.5 |
| bge 0.55 / 0.55, +0.08 | 56% / 0.5 | 21% / 0.4 | 26% / 0.8 |
| bge 0.50 / 0.50, +0.12 | 56% / 0.7 | 28% / 0.4 | 36% / 1.6 |

- **Level.** At a similar amount of unrelated results, neither model finds clearly more. The digest column has only 9 actions with a right answer, so one action moves it by 11 points.
- **The tool needs its own floors and margin** under bge. Its digest margin is the scene recall one, which stays at 0.15.
- The weak part is the query. The model wrote "pack" for "I go through my pack piece by piece", so both models miss the compass.

### Diary use test (2026-12-13, cloud default)

Question: does a character act on an unrelated old entry? If not, recall needs no floor.

Probe: [diary-use-probe.cli.ts](../../../testing/baseline/harness/diary-use-probe.cli.ts), run `diary-use/2026-12-13T13-41-40-376Z`. It sends the app's own character prompt and message for all 44 fixture actions, 12 runs per arm, 1,356 replies in 160 s. Every arm sends five entries:

- **recent:** the newest five. This is the control.
- **top2:** the newest three plus bge's closest two, with no floor.
- **right:** the newest three plus the entry the action should recall and the closest wrong one (25 recall actions).

I read 452 replies (runs 1–4) with the arm hidden, and wrote the labels before opening the key.

| Arm | Replies read | Clear use of an old entry | Of those, unrelated to the action |
|---|---|---|---|
| recent (entries not sent) | 176 | 0 | 0 |
| top2 | 176 | 6 (3%) | 2–3 |
| right | 100 | 4 (4%) | 0 (3 fit either entry) |

The range is one reply that calls the pack animal "the mule", which fits either a right or a wrong entry.

Word overlap on all 12 runs agrees. A wrong entry's telling words appear in 10.0% of top2 replies and 7.1% of control replies (gap 2.9 points, 95% 0.4 to 5.7). Right entries: 22.0% against 12.5% (gap 9.5, 95% 1.8 to 17.9, only 14 actions).

- **Wrong entries do little harm.** The unrelated uses were passing mentions, such as "my unease about the river gate remains". No reply dropped the player's action to follow a memory.
- **Right entries do little good either.** Even with the right entry always sent, 96 of 100 replies showed no clear trace of it. A better embedder cannot fix that.
- **Other counts, ranking only** (25 recall actions, 32 entries, script `.scratch/embedder-probe/leaf/diary-topk.mjs`). How often the right entry is in the closest X: MiniLM 14, 18, 19 and 19 for X = 2, 3, 4 and 5. LEAF 18, 18, 22 and 24. No test shows what a character does with more than two.
- **Limits:** one model, invented entries, a fixed calm scene, and recent entries with a quiet mood that the replies copy. One reader. A stronger model may use memories more, for better and for worse.
- The cloud model cannot judge this. In a smoke run it answered "used" for every entry, including ones the character never saw.

## Diary retrieval tests (2026-11-06)

**Diary recall does not work on either small model, under any firing rule tried.** The grown fixture showed that MiniLM's 0.34 never worked either. **embeddinggemma with a gap rule does work** (76% / 62% held out), which is the first concrete case for the deferred tier. Every other threshold transfers to bge. Options:

1. bge everywhere; diary recall falls back to recent-only until a diary-specific fix.
2. bge for band, lore and scene recall; MiniLM stays for diary only (two models, two vector caches). No longer justified: MiniLM is no better on diary.

### Grown diary fixture (2026-11-06)

[semantic-diary-cases.json](../../../testing/baseline/semantic-diary-cases.json) grew from 8 entries / 8 actions to **32 entries / 44 actions** (25 positives, 19 negatives, 11 of them hard: same topic or word, nothing to recall). A fresh agent wrote the new cases blind to models and scores. Ten actions were reworded to pass the probe's shared-word guard; no label changed.

| | MiniLM | bge |
|---|---|---|
| Shipped floor | 0.34: **19% precision / 42% recall** | (0.34 fires everything) |
| Best usable floor | 0.44: 78% / 27% | 0.66: 67% / 8% |
| Top-2 recall, no floor | 54% | 54% |
| AUC (threshold-free) | 0.89 | 0.86 |

- MiniLM's old 100% / 60% was a small-fixture artifact. At the shipped 0.34, four in five diary pulls are wrong.
- Ranking is equal: both models put the right entry in the top 2 for 54% of positives. Neither score is calibrated enough to decide whether to pull anything.
- Style, re-checked on the larger set: stripping first-person words lifts bge's AUC 0.86 → 0.91 and lowers MiniLM's 0.89 → 0.87. Voice is a small factor for bge, not the cause.

Diary recall ships dark (semantic memory is off by default), so no player sees this today.

### Diary firing rules (2026-11-06)

Script: `.scratch/embedder-probe/diary-rules.mjs`. Grown fixture, cap 2. Each rule's parameter is tuned on one half of the actions and scored on the other (stratified 2-fold); the table shows the held-out numbers at each fold's best-F1 parameter.

Rules: **abs** = today's floor. **zscore** = score against the character's own pool mean and spread. **center2** = minus the action's mean and minus each entry's "hubness" (its mean similarity to 77 real player actions from the Sedge Landing runs). **gap** = fire only the top entry, and only when it leads the second by a margin.

| Model | abs | zscore | center2z | gap |
|---|---|---|---|---|
| MiniLM | **92% / 27%** | 19% / 35% | 34% / 31% | 58% / 23% |
| bge | 29% / 27% | 39% / 35% | 31% / 38% | 26% / 38% |
| bge, no prefix | 36% / 27% | 28% / 42% | 32% / 35% | 59% / 23% |
| embeddinggemma q8 | 47% / 62% | 69% / 54% | 67% / 46% | **76% / 62%** |
| embeddinggemma, similarity prompt | 44% / 50% | 58% / 50% | 61% / 42% | 85% / 42% |

(precision / recall, held out)

- **No rule rescues diary recall on a small model.** MiniLM at a raised floor (0.45) is precise but recalls 1 in 4. bge stays under 60% precision here; `center2` (not in the table) gave it 80%, but at 12% recall.
- **embeddinggemma makes diary recall work.** Gap rule: 76% precision / 62% recall held out (83% / 58% at the precision-first setting). It is the only model where ranking and calibration both hold.
- Hubness correction did not help any model.

## Recommendation (before rulings)

| Slot | Pick | Why |
|---|---|---|
| **Default** | `Xenova/bge-small-en-v1.5` q8, CLS pooling, query prefix | Fixes most real oblique misses (9 wins, 0 losses vs MiniLM). +11 MB. Same speed class. |
| **High-quality tier** | `onnx-community/embeddinggemma-300m-ONNX` q8 (or q4) | Best on the real save (44 wins, 16 losses). Not better than bge on oblique recall at cap 12. 200–330 MB and about 15–25× slower. |
| Multilingual middle | Skip for now | `multilingual-e5-small` has no English win and we have no non-English data to justify it. |

## Threshold re-sweep for bge

The six cosine thresholds are absolute and tuned to MiniLM's score range. bge scores everything higher (median digest pair 0.36 under MiniLM, 0.59 under bge), so each was swept again with the existing deterministic probes. Probe copies with model, pooling and query-prefix overrides: `.scratch/embedder-probe/sweeps/` (untracked); calibration script `.scratch/embedder-probe/calib.mjs`.

| Threshold | Today (MiniLM) | bge | Evidence |
|---|---|---|---|
| `SEMANTIC_LORE_THRESHOLD` ([semanticDictionary.ts:29](../../../src/lib/semanticDictionary.ts:29)) | 0.39 | **0.61** | bge 0.61: 89% precision / 70% recall (imported), 100% / 57% (authored). Matches MiniLM at 0.40 (89% / 70%). |
| `REHYDRATE_SIM_THRESHOLD` ([semanticRehydration.ts:18](../../../src/lib/semanticRehydration.ts:18)) | 0.35 | inert at 0.35 | Every bge score clears 0.35; the margin does the work. Raise only if a floor is still wanted. |
| `REHYDRATE_MARGIN` | 0.15 | **0.15 (keep)** | Bare action: 4/5 return hits, **4/4** charged scenes clean. MiniLM: 4/5 and 3/4. Same with or without the prefix. |
| `REHYDRATE_DUP_THRESHOLD` | 0.75 | **0.84** | Mapped by percentile over 4,950 real digest pairs: MiniLM ≥ 0.75 is the top 0.51%; bge's value there is 0.837. |
| `DIARY_DUP_THRESHOLD` ([semanticDiary.ts:29](../../../src/lib/semanticDiary.ts:29)) | 0.75 | **0.84** | Same mapping. UNVERIFIED on diary-shaped text. |
| `DIARY_SIM_THRESHOLD` ([semanticDiary.ts:24](../../../src/lib/semanticDiary.ts:24)) | 0.34 | 🚫 **none works** | Best bge floor: 50% precision / 60% recall (0.58–0.60). A median-plus-margin rule peaks at 50% too. Without the prefix: same. MiniLM: 100% / 60% at 0.34. |

Why diary fails: negatives score as high as positives under bge (an off-topic shopping action scores 0.66 against the weapon entry). Rank is still fine (R@1 4/5); the absolute score is not. arctic-s fails the same way (50% at best); mxbai-xs behaves like MiniLM (100% / 40% at 0.34). The diary fixture is small (8 actions, 5 positives), and the MiniLM threshold was already noted as fragile ("the margin is a hundredth").

### Style hypothesis: a small factor, not the cause

Hypothesis: shared first-person register ("I…", "today") drives bge's diary scores. Test (`.scratch/embedder-probe/diary-style.mjs`): strip first-person words, or keep content words only, on both sides. Threshold-free metric: pooled AUC of the 5 expected pairs against the 59 others.

| Model | Original | No first person | Content words | Lore (control) |
|---|---|---|---|---|
| MiniLM | AUC 0.96 · P@R60 100% | 0.89 · 100% | 0.88 · 38% | 0.99 · 88% |
| bge | AUC 0.94 · P@R60 50% | 0.92 · 38% | 0.80 · 27% | 0.98 · 93% |

Stripping the voice made both models worse, not bge better. Overall separation is nearly equal (AUC 0.94 vs 0.96). The top bge negatives are topical near-misses, not voice matches: salt haggling → the miscount entry (0.63), clouds over the marsh → the home-marshes song (0.62). bge scores shared topic and shared words high, as a retrieval model should. The diary positives are thematic analogies (repaying ↔ lending coppers), which bge scores no higher than those neighbors.

**The real limit is the fixture.** With 5 positives, precision turns on one or two pairs. MiniLM's 100% at 0.34 also rests on one pair: its best negative is 0.33, against a 0.34 positive. Neither verdict is firm until the diary fixture grows.

The enriched-query arm (action + narration tail) stays rejected under bge too: at margin 0.15 it fires nothing.

## Live model facts (Hugging Face API, 2026-11-06)

Download = ONNX weights + `tokenizer.json`.

| Model | Weights (dtype) | Tokenizer | Max tokens | Dim | Pooling / prefix |
|---|---|---|---|---|---|
| all-MiniLM-L6-v2 (today) | 23.0 MB (q8) | 0.7 MB | 512 tokenizer, **256 trained** (`max_seq_length`) | 384 | mean, none |
| bge-small-en-v1.5 | 34.0 MB (q8) | 0.7 MB | 512 | 384 | **CLS**; query prefix `Represent this sentence for searching relevant passages: ` |
| snowflake-arctic-embed-s | 34.0 MB (q8) | 0.7 MB | 512 | 384 | CLS; same query prefix |
| mxbai-embed-xsmall-v1 | 24.4 MB (q8) | 0.7 MB | 512 (4096 positions) | 384 | mean, none |
| multilingual-e5-small | 118.3 MB (q8) | 17.1 MB | 512 | 384 | mean; `query: ` / `passage: ` |
| embeddinggemma-300m | 196.7 MB (q4) · 308.9 MB (q8) · 175.4 MB (q4f16) | 20.3 MB | 2048 | 768 (MRL to 128) | model outputs `sentence_embedding`; `task: search result \| query: ` / `title: none \| text: ` |
| Qwen3-Embedding-0.6B | 567.5 MB (q4f16) · 613.5 MB (q8) | — | — | — | not probed |

- 🚫 **embeddinggemma q4f16 is not usable.** Its model card says the activations do not support fp16 and lists `fp32`, `q8`, `q4` only. The real floor is q4 at about 217 MB with tokenizer.
- The input limit does not bind today. Real digests average about 300 characters (roughly 70 tokens).
- Qwen3 0.6B was ruled out on size alone.

## Probe

Embedding-only, deterministic, no LLM. Each case ranks a target among candidates by cosine. Node CPU (onnxruntime-node), not browser WASM. Script: `.scratch/embedder-probe/probe.mjs` (untracked), results in `.scratch/embedder-probe/results.json`.

Case sets:
- **real-oblique (12):** the real failures from the 50-turn A/B (`semQB-*` dumps, scripted harness runs rather than player saves). Oblique actions ("I go through my pack…" → compass digest) against the 43–49 band digests. This is the failure mode that blocks default-on.
- **real-save (111):** two real player saves. Each player action ranks its own turn's digest among all digests in the save (99 + 12 cases). Measures action-to-memory alignment on real prose.
- **fixtures (35):** the existing labeled sets (band, recall-margin, diary, lore).

### Results

R@12 matches the Memory Cap of 12.

| Model | Oblique R@12 | Oblique MRR | Real save (99) MRR | Real save R@12 | Fixtures R@1 (34) |
|---|---|---|---|---|---|
| MiniLM (today) | 6/12 | 0.200 | 0.577 | 81/99 | 25 |
| **bge-small** | **9/12** | 0.350 | 0.604 | 83/99 | 26 |
| arctic-s | 8/12 | 0.302 | 0.649 | 90/99 | 26 |
| mxbai-xs | 6/12 | 0.229 | 0.594 | 82/99 | 25 |
| me5-small | 9/12 | 0.261 | 0.616 | 85/99 | 22 |
| **embeddinggemma q4** | 7/12 | **0.405** | **0.723** | 89/99 | **29** |
| embeddinggemma q8 | 7/12 | 0.391 | 0.723 | 89/99 | 29 |

Paired against MiniLM, case by case (wins / losses / ties):

| Model | Oblique | Real save | Fixtures |
|---|---|---|---|
| bge-small | **9 / 0 / 3** | 34 / 30 / 47 | 5 / 4 / 25 |
| arctic-s | 8 / 4 / 0 | 32 / 26 / 53 | 5 / 5 / 24 |
| mxbai-xs | 4 / 2 / 6 | 22 / 17 / 72 | 3 / 2 / 29 |
| me5-small | 8 / 2 / 2 | 34 / 32 / 45 | 3 / 6 / 25 |
| embeddinggemma q4 | 8 / 3 / 1 | **44 / 16 / 51** | 7 / 3 / 24 |

Prefix check: without their query prefix, bge stays level, but arctic loses clearly (real save MRR 0.649 → 0.510, fixtures 3 W / 11 L). The prefix must ship with either model.

### Speed (Node CPU, default threads; browser WASM is single-thread and slower)

| Model | Load (includes the download, except MiniLM) | Per text |
|---|---|---|
| MiniLM | 0.1 s | 1.5 ms |
| bge-small / arctic-s | 2–3 s | 2.0 ms |
| me5-small | 8 s | 3.3 ms |
| embeddinggemma q8 | 18 s | 23 ms |
| embeddinggemma q4 | 12 s | 40 ms |

A cached bge load took about 0.13 s. q4 is smaller but slower than q8 on CPU. On a phone, a backfill of a 100-turn save is seconds for bge and likely a minute or more for embeddinggemma. UNVERIFIED: not measured in a browser or on Android.

## Reading

- **bge-small is the default upgrade.** It never lost an oblique case (two actions over six runs, see ▶) and lifts cap-12 recall from 6/12 to 9/12. Elsewhere it is level with MiniLM. arctic-s is stronger on the real save but loses 4 oblique cases and needs its prefix to stay level. mxbai-xs is a tie with MiniLM.
- **embeddinggemma is the best general embedder here, not an oblique-recall fix.** Its gain is in R@1 and R@3. Three compass cases stay at rank 25–33 under MiniLM and embeddinggemma. bge ranks them 17, 12 and 19.
- None of the candidates closes the oblique gap. The best is 9/12 at cap 12, so the default-on question stays open.

## Limits

- One real save carries the save set (99 of 111 cases); the second has 12 turns. Both English.
- Multilingual quality was not tested. There is no non-English save to test on.
- Ranks only. Thresholds and narration impact are not measured; the threshold re-sweep and a live A/B come before any switch.
- The band fixture's `control-generic` case has no target and was excluded.

## Build cost when picked

- bge-small: change `EMBEDDING_MODEL_ID` ([memoryRelevance.ts:12](../../../src/lib/memoryRelevance.ts:12)), switch pooling to `cls` in [embeddingWorker.ts](../../../src/lib/embeddingWorker.ts), and add the query prefix on query-side calls only. The worker protocol needs a query/document flag. The cache key already re-embeds through backfill.
- Also affected by any switch: Formaquestion's [section vectors](../../../src/lib/formaquestion/sectionVectors.ts) and [two floors](../../../src/lib/formaquestion/helpSession.ts), the Discord bot's help pack, and the [recall tool](../../../src/lib/tools/toolRecall.ts), which borrows the scene and diary floors. If diary drops its floor, that tool needs its own.
- embeddinggemma: a second load path (`AutoModel` + `AutoTokenizer`, read `sentence_embedding`), both prefixes, a per-model threshold set, and an Android memory check. The quality setting needs its own download UI (about 220–330 MB).
