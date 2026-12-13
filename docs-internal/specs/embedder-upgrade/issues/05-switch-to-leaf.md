# 05: Switch the App to LEAF

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the ticket has a `For you:` line, changes shipped data, and the gates never load the model.

## What to build

Spec: "Part B: the model", "cutoffs", "download and cleanup" and "shipped help vectors"; rulings R4, Q1, Q8, Q12, Q13, Q14. LEAF replaces MiniLM in every on-device semantic feature.

**Context Selection:** its lore cutoff moves with this change, and its meaning cutoff stops working under LEAF. Do not tune that one here. Every Context Selection ticket has landed, and the Story Planning spec session, whose probes use the same picks, was told on 2026-12-13. Before the first edit, check that no Story Planning ticket is `in-progress`.

- The app loads our pinned copy from ticket 02. The shared module from ticket 03 learns LEAF: the model's own sentence output, normalized, 1,024 numbers, with the prefix on queries only. The cached-file list includes the second weights file and uses the pinned address.
- **A cut download must show as an error.** On the server, transformers.js 4.3.2 left an unhandled rejection when LEAF's graph file failed while its second weights file still loaded (ticket 06). Check the app's version for the same fault, in the worker and in Node.
- The cutoffs change together, with the values in the spec's table. Semantic Lore is 0.67.
- The diary near-duplicate value (0.86) comes from digests. Measure it on diary entries. If the result disagrees, ask the spec session before changing it.
- The section vectors store one signed byte per number, scaled per vector, and are normalized again on load. Rebuild them. The help pack keeps float32 and its format version. Update the help pack's format document.
- After LEAF has loaded on a device, the app deletes the MiniLM files, by exact address, and the stored vectors whose key has the MiniLM id. The voice model shares that cache and stays. A failed delete is ignored.
- **The real-model check** runs by hand and in the help-vector build, never in the normal gates. It embeds one text at a time and compares with saved vectors. Measure the spread between correct runs and the two faults (no prefix, token mean), then set the minimum cosine between them.
- Update the guide pages that state the model or its size. The changelog says that the Test Bench's semantic switch stays off for a world until the author plays it once.

## Acceptance criteria

- [x] The real-model check passes, and fails on a missing prefix and on the token mean. The measured spread is in this ticket. *Run on the finished module: correct passes, no prefix and token mean both throw. Spread under "Measurements".*
- [x] On the 264 actions (`semantic-oblique-cases.json`), the finished code path gives a top 12 of about 95.8% in Node and 96.2% in a browser worker, the numbers in the note. The tracked phone-check page can drive the browser run. *Node 95.8%, browser worker 96.2% (95.5% in calls of eight). Driven by a Playwright script on the app's own worker, not the phone-check page.*
- [x] The lore, scene recall, recall Tool and help search results match the numbers in the note. Any difference is explained in this ticket. *All match. See "Measurements". The Memory Cap did not hold, and is fixed here.*
- [x] A failed download of either LEAF file, the graph or the weights, shows the error with Retry and leaves no unhandled rejection. *Chromium, request dropped and 404, for each file: both waiting callers reject, Settings shows Retry, Retry loads, no unhandled rejection.*
- [x] The diary near-duplicate measurement is in this ticket. *Under "Measurements". 0.86 stays.*
- [x] A one-byte vector reads back normalized, and the section vector file is about 1 MB. *Unit test, and the file is 1.1 MB.*
- [x] The help pack builds with the new model name and size, and still passes the format version that the server reads today. *`npm run build:help-pack`, 22.7 s: 5.5 MB, format version 1, 1,024 numbers, the new model id. The built pack is not committed: release step 4c does that.*
- [x] Cleanup removes the MiniLM files and vectors only after LEAF has loaded, removes nothing after a failed load, and leaves the voice model's files. Each is proven by putting the bug back. *Unit tests, each shown red with its bug put back. Also seen in Chromium with a voice file in the same cache.*
- [x] In a browser that holds only MiniLM with Semantic Memory on, a game session downloads LEAF, embeds the old memories again, and ranks by meaning. *A 60-turn session: LEAF downloaded, the MiniLM files and 60 vectors went, 60 memories were embedded again in 1.1 s, and the picks followed the action.*
- [x] An old save loads, and its file format is unchanged. *The old-save tests pass, and the save type snapshot did not change.*
- [x] Changelog fragment. *`docs-internal/changelog.d/embedder-upgrade-05.md`.*

For you: install the finished Android build, turn on Semantic Memory, and play a few turns. Check that the model downloads and that the game does not crash.

## Measurements

**Real-model check** (11 texts, cosine to the saved vectors; the minimum is 0.985):

| Run | Lowest | Highest |
|---|---|---|
| Correct, Node, one at a time | 0.9997 | 0.9999 |
| Correct, Node, one batch per role | 0.9899 | 0.9948 |
| Correct, browser worker, one at a time | 0.9958 | 0.9999 |
| Correct, browser worker, one batch per role | 0.9906 | 0.9949 |
| Fault: no prefix on queries | 0.9188 | 0.9741 |
| Fault: token mean | 384 numbers, so 0 | 0 |

**Memory Cap: LEAF needed a base value.** The cap ranks by similarity times an age discount, and the note measured similarity alone. LEAF scores unrelated texts at about 0.48 (MiniLM 0.13), so age outweighed meaning. Right memory in the top 12 on the 264 actions, with the app's own formula:

| Score | All 264 | Right memory 20 or more turns old (184) |
|---|---|---|
| MiniLM, before this ticket | 75.0% | 65.8% |
| LEAF, no base | 40.9% | 15.8% |
| **LEAF, similarity minus 0.39** | **82.2%** | **74.5%** |
| LEAF, similarity minus 0.46 | 90.5% | 87.5% |

The spec session ruled 0.39, with the result never under 0. Both rows with a base are measured with that floor. A negative score would turn age, importance and the sticky bonus around. 6.6% of all pairs are under the base, and no right memory is. A test fails without the floor. When two memories both score 0, the older one goes, whatever its importance.

0.39 puts LEAF's score range on MiniLM's, so age keeps its weight. The tracked band probe keeps 4 of 4 planted memories with it, as with MiniLM, and 1 of 4 without it.

**Diary near-duplicate.** 267 generated diary entries of 31 characters, and a second entry for each scene:

| Pairs at or over the value | MiniLM 0.75 | LEAF 0.84 | LEAF 0.86 | LEAF 0.88 |
|---|---|---|---|---|
| Two entries for one scene | 13.5% | 26.2% | 16.1% | 9.0% |

Different entries of one character (1,507 pairs): MiniLM 1, LEAF at 0.86 2. One real save (58 pairs): MiniLM 2, LEAF 5. Equal shares fall at 0.863, so 0.86 stays.

**Against the note:**

| Result | Note | Finished code |
|---|---|---|
| Top 12, Node / browser / browser in eights | 95.8 / 96.2 / 95.5% | 95.8 / 96.2 / 95.5% |
| Lore at 0.67, both worlds | 77 right, 14 wrong | 77 right, 14 wrong |
| Scene recall at 0.15 | 4 of 5 returns, 4 of 4 clean | 4 of 5 returns, 4 of 4 clean |
| Recall Tool found: digests / diary / mixed | 56 / 28 / 31% | 56 / 28 / 31% |
| Recall Tool unrelated matches | 1.2 / 0.3 / 0.9 | 0.9 / 0.3 / 0.8 |
| Help Search tab: known / blind | 65.6 / 66.7% | 65.6 / 66.7% |

The Tool's unrelated matches differ because this run embeds one text at a time, and the note's run used calls of 16. Ask (help with AI Search) was not run again.

**transformers.js 3.8.1 has the fault of ticket 06, and a worse one.** A failed graph file leaves an unhandled rejection. A failed weights file does that too, and the load never settles. So the browser path downloads and caches the weights file itself. It refuses a file that ends early, so Retry never reads a short copy from the cache. Node keeps the library's path, where a failed download ends the script.

## Landed

**Not verified**

- The Android build and the desktop app. The browser runs used Chromium on the PC.
- Ask (help with AI Search) on the finished build. It was level with MiniLM in the note.
- The Memory Cap's base value on a long real save. The 264 actions are generated, and their stories have 60 memories.

**Seen, not changed**

- A session's first action is never ranked by meaning. The game embeds the old memories only when the story changes after the model is ready. MiniLM did the same.

**For you**

- install the finished Android build, turn on Semantic Memory, and play a few turns. Check that the model downloads and that the game does not crash.
