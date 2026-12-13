# 06: Teach the Discord Bot Both Models

Status: ready-for-human
Base: 30acbe0
Blocked by: 02
Repo: FormamorphServer
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the bot changes models while it answers (concurrency), and a mixed vector pair in the live database fails no check.

## What to build

Spec: "Part B: the Discord bot (FormamorphServer)"; ruling Q5. The help bot uses the embedding model that the loaded help pack names. It runs on MiniLM until a release carries a LEAF pack, then changes over while it runs.

- **First step:** prove that the server's transformers.js version loads LEAF with its second weights file, and gives the same vectors as the app's version. If it does not, stop and tell the spec session.
- The query embedder knows both models, each with its load path, query prefix and minimum score. LEAF is our pinned copy from ticket 02, at the same id and revision.
- The player's question is a query. Both sides of a stored past answer are documents.
- The pack sync announces a new pack. When its model differs, the bot loads that model and embeds its past answers again. Until all of them are done, the guide is searched by keywords and the old model serves past answers. Then past answers change over in one step.
- A failed load is tried again at each hourly sync. The old model serves past answers until then.
- The two vectors of a pair and its stored model name come from one model, fixed before the first vector is made.
- With no pack stored, the bot loads no model. A pack with an unknown model means keyword search for the guide. A return to an older tag works.
- The LEAF minimum is 0.70 for the guide. For past answers it was never measured: measure it on stored pairs first, read-only, and copy no message text, user name or id into the repo, the ticket or a test.
- Update the operations document.

## Acceptance criteria

- [x] With a MiniLM pack, the bot's search results are the same as before. The four fixture questions give the same vectors (cosine 1.00000) and the same hits with the new code and the real model. `discordBotGuide.test.js` keeps its expected hits.
- [x] With a LEAF pack, a question finds guide sections by meaning at the LEAF minimum. `discordBotModels.test.js`, "finds guide sections by meaning, at its own minimum", on real LEAF vectors.
- [x] A change of model while running: past answers are found before, during and after it, and the guide falls back to keywords during it. The test of that name, and one run of the real bot process with both real models, with no Discord connection.
- [x] A pair made during the change never holds vectors of two models. Putting the late read of the model name back fails a named test. "stores a pair whose embed spans it with the vectors and the name of one model, and the next sync embeds it again". The late read was put back, and it failed.
- [x] A failed load is repaired by a later sync, with no restart. "leaves the old one serving past answers, and a later sync repairs it without a restart". Also with the real loader and downloads cut halfway.
- [x] An unknown model name, and a return to the older model, both work. The two tests under "the pack's model name", and the older-tag test in `discordBotSync.test.js`.
- [x] The past-answer measurement and the chosen minimum are in this ticket, as numbers only. Below.
- [x] The operations document says that this deploy comes before the first app release with LEAF. `docs-internal/server.md`, "When a help pack names another query model".

For you: deploy the server before the first app release that has LEAF. Then ask the bot a question in Discord and check that it still links a guide page.

## Measurements

**The first step (transformers.js 4.3.2 on the server, 3.8.1 in the app).** Both ran in Node, on all 765 guide sections and 96 questions. The server's version loads our LEAF copy with its second weights file and gives 1,024 numbers.

| | LEAF | MiniLM, for comparison |
|---|---|---|
| Token ids identical | 861 of 861 | not compared |
| Lowest cosine between the versions | 0.995 | 0.994 |
| Same top section | 96 of 96 | 96 of 96 |
| Overlap of the top five | 99.6% | 99.8% |

The vectors are not identical to the bit. The spec session ruled this passed, because the search results are the same.

**The past-answer minimum for LEAF: 0.70**, in its own constant (`pastFloor`), apart from the guide's.

The sample is small: 8 stored past answers, and 398 scores of a player message against a past answer. It was read on 2026-12-13 from the live database, opened read-only.

| Minimum | Scores that pass | Questions that find their own answer |
|---|---|---|
| MiniLM 0.37 (today) | 28 | 7 of 8 |
| LEAF 0.60 | 123 | 8 of 8 |
| LEAF 0.66 | 49 | 7 of 8 |
| LEAF 0.68 | 36 | 7 of 8 |
| **LEAF 0.70** | **18** | **7 of 8** |
| LEAF 0.74 | 9 | 7 of 8 |
| LEAF 0.78 | 4 | 6 of 8 |

One agent judged the pairs: about half of those at 0.70 or more are useful, and about 4 of the 30 between 0.66 and 0.70.

**Found on the way:** when the download of LEAF's graph file fails while the second weights file loads, transformers.js 4.3.2 leaves an unhandled rejection, which ends a Node process. The bot puts the graph file in the cache first, so a failed download leaves the old model serving.

## Landed

**Not verified**

- The deployed bot on the server, and an answer in Discord. That is the step below.

**For you**

- Deploy the server before the first app release that has LEAF. Then ask the bot a question in Discord and check that it still links a guide page.
- After that app release, look for `Past answers: N embedded with JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph` in the bot's log within about an hour.
