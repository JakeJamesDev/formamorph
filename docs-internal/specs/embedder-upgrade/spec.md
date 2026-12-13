# Spec: Embedder Upgrade

Status: done
Status note: Closed 2026-12-13, tickets 01 to 06. Last landing `fa260bab1`, and `7cf0506` in FormamorphServer. Review: spec text corrected, 1 gap deferred to the backlog. Closed red: `eslint.rules.test.ts`, `src/lib/statCodeExecutor.preludeCost.test.ts` and `src/views/GameViewer.chipOptions.test.tsx` failed in the full run and passed in a rerun of the three files. Ticket 01 describes the first form of the diary setting, and Q16 to Q19 replaced it. The spec `docs-internal/specs/memory-settings-rework/spec.md` replaces Q16 to Q19 and the Settings half of ticket 04's download progress. If a release ships the diary counts before that effort lands, tell its spec session, because it gives them no migration.
Spec session: embedder-upgrade — spec

Evidence and measurements: `docs-internal/notes/embedder-upgrade/notes.md`. Rulings are R2 to R4 and Q1 to Q19, listed under Rulings below.

In this spec, **MiniLM** is the on-device embedding model of today (`Xenova/all-MiniLM-L6-v2`), and **LEAF** is its replacement (`MongoDB/mdbr-leaf-mt`, q8, Apache 2.0).

## Problem Statement

Semantic Memory picks which memories the AI gets by how close they are to the player's action. Players often hint at a memory and do not name it. MiniLM then misses: across 264 new hinting actions, the right memory was in the top 12 for 87.5% of them, and in the top two for 54.2%.

Diary Recall has a second problem. It brings back an older diary entry only when the entry scores above a minimum. Diary entries are short and indirect, so the right ones often score below it. The character then gets only the newest three entries, with no sign that anything was left out. The player cannot choose how many older entries come back.

## Solution

**Part A, diary counts.** Two independent settings replace the Diary Recall switch and say how much of its diary each character reads. Limit Newest Entries keeps the newest ones: 5 by default, or no limit. Relevant Entries adds the older ones closest to the player's action: 0 to 5, 0 by default. There is no minimum score.

**Part B, LEAF.** One new model replaces MiniLM for Semantic Memory, Semantic Lore, Scene Recall, Relevant Entries, the recall Tool and the help window's Semantic Search. The download stays about 23 MB. On the same 264 actions it finds the right memory in the top 12 for 95.8%, and in the top two for 66.3%. Players who already use one of these features get the new model with no action. The Discord help bot changes over at the same release.

## Rulings

| # | Ruling |
|---|---|
| R2 | No high-quality model tier. |
| R3 | Older diary entries have no minimum score. The closest X go in. (Q16 replaces the second half, "the newest three always go in".) |
| R4 | One model, LEAF, for every feature. The slightly worse help Search tab is accepted. |
| Q1 | Players with a semantic feature on get LEAF quietly, when the game or the help window first needs it. |
| Q2 | Replaced by Q17. Still true: a setting with both limits uses a slider, not a text box. |
| Q3 | Replaced by Q18. |
| Q4 | The Android phone check comes before any LEAF code. |
| Q5 | The help bot's server learns both models, and deploys before the app release. |
| Q6 | The app downloads LEAF from our own copy. |
| Q7 | One spec. Part A is built first. |
| Q8 | The app deletes the MiniLM files once LEAF has loaded on that device. |
| Q9 | A near-duplicate older entry is still skipped, and the next closest takes its place. |
| Q10 | The phone check passes when LEAF loads without a crash, ranks the test memories as on the PC, and embeds one action within 2 seconds. |
| Q11 | If the phone check fails, every platform keeps MiniLM, Part A still ships, and the model choice goes back to the user. |
| Q12 | The measured cutoffs are used as they are, except Semantic Lore (Q14). The build checks the diary near-duplicate value again. |
| Q13 | Existing test seams, plus one real-model check that runs by hand and with the help-vector build. |
| Q14 | The Semantic Lore minimum is 0.67, not 0.65. |
| Q15 | The phone check also needs eight typical memories in one call within 10 seconds, and the right memory in the top 12 for at least 95% of the 264 test actions. |
| Q16 | Limit Newest Entries is a checkbox plus a number, at least 1. It is on at 5 by default. Off sends the whole diary. |
| Q17 | Relevant Entries is a slider from 0 to 5, 0 by default. |
| Q18 | Diary Recall and Older Entries are gone. An install with Diary Recall and Semantic Memory both on starts at 3 newest and 2 relevant, the counts it had before. Every other install starts at 5 and 0. |
| Q19 | Diary entries get vectors, and the recall Tool matches diaries by meaning, whenever Character Diaries and Semantic Memory are both on. |

## User Stories

### Part A: diary counts

1. As a player, I want to set how many of the newest entries a character reads, so that I can trade tokens for memory.
2. As a player, I want to add the older entries closest to my action, so that what comes back fits the moment.
3. As a player who changes nothing, I want the newest five entries as before, so that the update does not change my story.
4. As a player who had Diary Recall working, I want the same counts as before, so that the new settings take nothing away.
5. As a player, I want Relevant Entries kept between 0 and 5, so that a slip cannot fill the prompt with diary text.
6. As a player, I want to see why Relevant Entries is disabled, so that I know what to change.
7. As a player, I want to send the whole diary if I choose to, so that a character forgets nothing.
8. As a player, I want at least one newest entry always included, so that a character's current mood carries on.
9. As a player, I want near-copies of an entry skipped, so that one repeated thought does not take every place.
10. As a player, I want a skipped near-copy replaced by the next closest entry, so that I still get the number I chose when the diary holds enough different entries.
11. As a player, I want entries in story order, so that the character reads them oldest first.
12. As a player with a short diary, I want every entry included, so that nothing is left out for no reason.
13. As a player, I want an entry that has no vector yet to be passed over, so that a turn never waits or fails on it.
14. As a player, I want the help text to say what the number costs, so that I know a higher number sends more text.
15. As a player who uses presets or Settings modes, I want both counts treated like the other memory settings, so that the advanced-change marker counts them.

### Part B: LEAF

16. As a player who hints at a past event, I want the right memory to reach the AI more often, so that the story remembers what I mean.
17. As a player with Semantic Memory or Semantic Lore on, I want the new model to download by itself when I play, so that the feature carries on after an update.
18. As a player with Semantic Search on in the help window, I want the same when I open that window, so that search by meaning comes back by itself.
19. As a player, I want play and help to work during the download, so that an update never blocks me.
20. As a player, I want memories to fall back to the oldest-first rule until the model is ready, so that no memory is lost.
21. As a player who is offline after an update, I want the download tried again later, so that one bad start does not switch the feature off.
22. As a player who never turned on a semantic feature, I want no download, so that my data use is my choice.
23. As a player, I want Settings to show progress and Retry as today, so that I can fix a failed download.
24. As a player, I want the old model's files removed once the new one works, so that they do not waste 23 MB.
25. As a player whose new download failed, I want nothing deleted, so that a failure never costs me files.
26. As a player, I want my old saves to work with no action, so that the update does not touch my stories.
27. As a player with a long story, I want its memories read again in the background, so that play stays smooth.
28. As a player, I want Semantic Lore to fire about as precisely as today, so that unrelated entries do not flood the prompt.
29. As a player, I want Scene Recall to bring back true returns about as reliably as today, so that charged scenes stay clean.
30. As a player, I want the recall Tool to return few unrelated memories, so that a search with no answer stays close to empty. The measured level is about one, the same as today.
31. As a player who types nonsense in help search, I want no results by meaning, so that the list does not look random.
32. As a player, I want help search to cover the open world as today, so that world sections are still found by meaning.
33. As an Android player, I want the model proven on a phone before it ships, so that an update does not crash my game.
34. As an author, I want the Test Bench to score my lore with the same model and minimum as play, so that its result matches the game. The Test Bench reads vectors that play has stored and never builds them. So its semantic switch is off for a world until the author plays that world once after the update. The changelog says so.
35. As a person in #help on Discord, I want the bot to find guide sections through the release change, so that answers stay good.
36. As a person in #help, I want past answers found after the change, so that the bot does not forget them.
37. As the operator, I want to deploy the server days before the app release, so that the two do not have to land together.
38. As the operator, I want the bot to fall back to keyword search when a model does not load, so that it still answers.
39. As a maintainer, I want the model pinned to an exact version of our own copy, so that nobody can change it under our shipped vectors.
40. As a maintainer, I want a check against the real model, so that a wrong load path or a missing prefix cannot pass every test.

## Implementation Decisions

### Part A

- **The diary picker** takes both counts from its caller and has no minimum score. It keeps the newest entries, ranks the older ones by similarity to the action, skips near-duplicates, and returns story order. A diary no longer than both counts together comes back whole.
- **Play reaches the picker through one path:** the game view collects each character's diary for the character pass. The staged planner's all-in-one runner also calls the picker, but only its own tests use that runner.
- **Relevant entries need Semantic Memory on.** With it off, the character gets only the newest entries.
- **When no older entry has a vector, or the action has none,** the newest entries fill the same total. Otherwise a long diary would lose its relevant entries after a model change, until its vectors are made again.
- **The rows** show while Character Diaries is on, in Staged mode. Relevant Entries is disabled, with the reason shown, while Semantic Memory is off or the newest entries have no limit. A stored value outside its range is clamped on load. Both settings join the lists that the other memory settings are in.
- **The recall Tool has its own diary minimum,** with its value unchanged until Part B.
- **Copy** is written from the Writing Guide, not from this spec.
- **Part A ships on MiniLM if it lands first.** Nothing in it depends on the model.

### Part B: the gate

- **A phone test page comes first.** It is not app code. Its source is tracked beside the note, because the LEAF ticket runs the same actions again. It uses the app's ONNX runtime. It runs MiniLM and LEAF one after the other in a worker with the app's settings (WASM, one thread). It shows load time, time for one action, time for eight typical memories in one call, and the share of the 264 test actions with the right memory in the top 12. The user opens it on their Android phone over local Wi-Fi.
- **Pass and fail** follow Q10, Q11 and Q15. MiniLM's numbers are for comparison and are not part of the bar.
  - The slowest action, the first action after load, and the slowest full call of eight memories decide, because the app's limits apply to every call.
  - The 95% bar uses vectors made one text at a time, as on the PC. The page also reports the share with memories made eight at a time, as in play. If that share is under 95%, the spec session hears about it before any upload.
  - On a fail, the fixture, the page and the results still land, and the LEAF tickets stay on hold.
- **Why the eight memories count:** play embeds memories eight at a time with a 10 second limit. A batch over the limit is dropped, and one missing vector sends the whole memory ranking back to oldest-first.
- **The app itself runs in a WebView,** which can have other memory limits than the phone's browser. The finished Android build is checked on the phone once before release.

### Part B: the model

- **Our own copy** lives on the project's Hugging Face account, beside the patched Kokoro model. It holds the tested q8 files unchanged, with the Apache 2.0 license and credit to the source. It keeps the source's config file, because that file tells the loader about the second weights file. The upload needs the user's yes at that time, and the signed-in account is checked first.
- **The model id is a contract between the two repos.** Cached vectors, section vectors, the help pack and the bot all compare it exactly. The bot loads the same copy at the same revision. So the upload is its own step, right after the phone check, and its id and revision are written here before either repo builds on them: id `JakeJamesDev/mdbr-leaf-mt-ONNX-Formamorph`, revision `0d5b589417843a19e0f95b08751f6d83e5f486f2`. The app's pin file holds the same two values.
- **Changed files get a new id.** The vector key holds the id and not the revision, so new files under the old id would reuse old vectors.
- **The app pins the repository and the revision**, in the way the Kokoro pin works. The cache check uses the pinned address.
- **LEAF does not work through the current call.** Its vector is the model's own sentence output, not the mean of the token outputs. The worker loads the tokenizer and the model, reads that output, and normalizes it. The model has a second weights file, which the list of cached files must include. In the browser, the shared module loads that file itself, because with the app's transformers.js 3.8.1 a failed weights download never settles, and the app would show a download forever.
- **Queries and documents differ.** A query gets the prefix `Represent this sentence for searching relevant passages: `. A document gets none. The embed call names which of the two it embeds, as a required argument, so no caller can forget it.
  - Queries: the player's action, the recall Tool's query, the help question, the text pasted into the Test Bench's Triggers tab, and the character text that ranks memories when the game rewrites a discovered character's description.
  - Documents: digests, diary entries, dictionary entries, guide sections, and world sections.
  - The help window's own embedder interface serves both roles, so it takes the argument too. No stored vector is used in both roles.
- **Full vectors:** 1,024 numbers. Vectors cut to 512 or 384 scored lower.
- **No migration.** The vector cache key holds the model id, so old vectors simply miss, and each text is embedded again in the background. The cache keeps its limit of 5,000 entries. It can grow to about 20 MB, from 8 MB. The cleanup below removes the old vectors, because pruning runs only past the limit.
- **One shared load-and-embed module,** with the device as a parameter. The worker, the help-vector build, the probes and the real-model check all use it. Today each has its own copy of the MiniLM call, which would give wrong LEAF vectors with no error.

### Part B: cutoffs

| Cutoff | Today | LEAF |
|---|---|---|
| Memory ranking base, subtracted before the age discount | none | 0.39, floored at 0 |
| Semantic Lore minimum | 0.39 | 0.67 |
| Scene Recall minimum | 0.35 | 0.55 |
| Scene Recall margin | 0.15 | 0.15 |
| Scene Recall near-duplicate | 0.75 | 0.86 |
| Diary near-duplicate | 0.75 | 0.86 |
| Recall Tool diary minimum | 0.34 | 0.55 |
| Help minimum, both | 0.45 and 0.37 | 0.70 |

- **The memory ranking base** was found in ticket 05. Semantic Memory ranks by similarity times an age discount. LEAF scores unrelated texts at about 0.48, MiniLM at about 0.13, so without a base age outweighs meaning. With the game's own ranking, the right memory is in the top 12 for 75.0% of the 264 actions with MiniLM, 40.9% with LEAF and no base, and 82.2% with the base and the floor. The base puts LEAF's scores on MiniLM's scale, so age keeps its weight. The 87.5% and 95.8% elsewhere in this spec measure similarity alone.
- The diary near-duplicate value came from digest pairs of one real save. Ticket 05 measured it on 267 new diary entries before the build, and 0.86 stays: it flags about as many pairs as MiniLM does at 0.75.
- **Context Selection** has two of these values in its own ruling (its Q12): a meaning cutoff and a lore cutoff, both 0.39. Its lore cutoff reads the Semantic Lore constant, so it moves to 0.67 with this change. Its meaning cutoff was not tuned, and at 0.39 LEAF lets nearly everything through. Only probes use both today. That effort owns the new meaning value and its ruling, and tunes it before the app uses it. Its spec session hears about this before the model ticket starts, because a swap in the middle of an A/B test breaks the comparison.

### Part B: download and cleanup

- **In play,** the existing load at the start of a session already downloads a missing model when a semantic feature is on. That behavior stays.
- **In the help window,** a switch that is on with its model missing starts the download when the window opens, with no offer card. The source joins once the model is ready. The ranking call itself still never starts a download.
- **The download state lives in the embedding client:** progress, and the error of the last failed try. Play, Settings and the help window all read it, and a second request joins a download that is already running. Today Settings shows only downloads that it started, so a quiet one would show neither progress nor Retry.
- **A failed quiet download** is tried again in the next session, or the next time the help window opens, once each time. A download that another feature already runs counts as that one try. Settings shows the error with Retry. Opening a model from the cache shows no progress, but a failed open shows its error.
- **Turning off the last semantic switch** stops a running download only when nobody else waits for it. The embedding client knows who waits.
- **In the help window, a failed quiet download leaves the switch on.** The Semantic Search row shows the error with Retry, and questions use the other sources. A failure never changes a switch that is already on, also after Retry. A first download that the player starts keeps today's behavior: on failure the switch goes off. The help window's settings guide page gets both cases.
- **Cleanup** runs after LEAF has loaded on that device. It deletes the MiniLM files, matched by their exact addresses, from the browser's model cache, and the stored vectors whose key has the MiniLM id. A player who uses no semantic feature never loads LEAF, so any old files stay. A failed delete is ignored. The voice model shares that cache and is never touched. The voice model's own cleanup of its old files is the pattern to follow.

### Part B: shipped help vectors

- The section vectors are rebuilt with LEAF. They store **one signed byte per number**, scaled per vector, and are normalized again on load. Help search scored the same as at full precision. The file goes from 1.6 MB to about 1 MB.
- The help pack keeps its float32 format and its format version, so a server from before the change still reads it. Its model name and vector size change. It grows to about 5.5 MB.
- The help pack's format document is updated with the new model and size.

### Part B: the Discord bot (FormamorphServer)

- **The query embedder follows the pack's model.** It knows both models, each with its load path, query prefix and minimum score. The server uses a newer transformers.js version than the app, so the first server step is to prove that it loads LEAF with its second weights file.
- **The pack sync announces a new pack.** It tells nobody today, and past answers are embedded again only at startup.
- **When a synced pack names the other model,** the bot loads that model and embeds its past answers again. During that time it searches the guide by keywords, and the old model keeps serving past answers. The switch of past answers happens in one step, when all of them have new vectors.
- **A failed load is tried again at each hourly sync.** Today a failed load is final until a restart. Meanwhile the old model keeps serving past answers.
- **One pair, one model.** A pair's two vectors and its stored model name come from the same model, fixed before the first of them is made. Today the name is read after both, so a switch in between would store a mixed pair that nothing repairs. A pair that is being made at the moment of the switch is stored whole under the old model, and the next hourly sync embeds it again.
- **A restart during a change:** the bot first loads the model of the stored past answers and serves them, then changes over to the pack's model. The same holds for a start with an unknown pack model.
- **With no pack stored,** the bot loads no model until the first pack arrives. It answers nothing without a pack today, so nothing is lost.
- **An unknown model name** in a pack means keyword search for the guide, as today.
- **Questions and stored answers:** the player's question is a query. Both sides of a stored past answer are documents.
- **The minimum for LEAF is 0.70** for the guide and for past answers, as two separate constants. The value for past answers comes from a small sample, eight stored answers, so it may move alone later.
- **Order:** the server change deploys first and runs on MiniLM until a release carries a LEAF pack. A return to an older tag also works.

### Export shape

World and save files do not change. The new setting lives on the device.

## Testing Decisions

A good test here checks what a player or a caller can see: which entries reach the character, which files are in the cache, whether a download starts. It does not check which function ran. Each guard is proven by putting the bug back.

| Seam (existing) | What it covers |
|---|---|
| Diary picker tests | No minimum score, both counts, no limit, near-duplicate replacement, story order, short diaries, missing vectors, and the fallback when no older entry has one. The test for the minimum goes, because the rule goes. |
| Game view request tests | In play, both counts reach the character's request, and Semantic Memory off gives only the newest entries. The staged planner's tests cannot prove this, because play does not use that runner. |
| Settings section and advanced-settings tests | Both rows show only with Character Diaries on, Relevant Entries is disabled with its reason, an old install starts at the right counts, and both count as memory settings. |
| Embedding client tests | The file list, the pinned address, query or document passed to the worker, shared progress and error, a second request that joins a running download, cleanup only after a load, and other models' files left alone. |
| Help search switch tests | A switch that is on with no model starts the download; a switch that is off does not; a failed quiet download leaves the switch on with an error and tries again at the next open. |
| Section vector and help pack tests | The one-byte form reads back as a normalized vector; the pack stays float32; another model's file is refused. |
| Recall Tool tests | Its own diary minimum. One test today needs the diary minimum to be lower than the digest minimum. With LEAF they are equal, so it is rewritten to hold each kind to its own value. |
| Bot guide, sync and memory tests (server) | Both models, the change while running, a failed load that a later sync repairs, no mixed pair, the keyword fallback, and past answers found before, during and after the change. |

**One new check, against the real model (Q13).** It runs in Node on the shared load-and-embed module, with the pinned LEAF files. It embeds a few queries and documents one at a time, because batch size alone moves q8 vectors (cosine 0.987), and compares them with saved vectors. The ticket measures the spread between correct runs and the two faults, then sets the minimum cosine between them. The faults are a missing prefix and the token mean, and the check must fail on each. It runs by hand and as part of the help-vector build. It is never in the normal gates, because it needs the 23 MB model.

Search and recall results are confirmed once on the finished build, against the numbers in the note. The tracked probes cannot do that as they are: they read the app's model id, but call it the MiniLM way. All of them move to the shared module first: the diary, recall margin, lore, lore replay, band, freeze replay and rerank probes, the diary use probe, and the shared Node embedder that the help, retrieval and narration probes use. One call never holds both queries and documents. So the rerank probe's single call is split, and its numbers move a little (10 to 9 of 17 in the top 12).
## Out of Scope

- A high-quality model tier (R2).
- Turning Semantic Memory on by default.
- A minimum score for relevant diary entries.
- Character diaries in modes other than the staged one.
- Shorter vectors, and a different model per platform.
- e5-small-v2 and the memory-tuned MiniLM variant. Neither was tested.
- Tuning the Context Selection meaning cutoff.
- Removing the staged planner's unused runner.

## Further Notes

- **Suggested split:** the diary settings; the phone test page; the upload of our copy; the app's switch to LEAF; the bot's two-model support. The app and server work do not depend on each other, but both need the upload, and the upload needs the phone check to pass.
- **Release order:** server deploy, then the app release. The help pack is built at release, as today.
- **Known limits of the evidence:** the 264 actions come from generated English stories of 60 memories. Non-English play was not measured. On 61 older cases, LEAF q8 was level with MiniLM.
- **Found by ticket 05:** a session's first action was never ranked by meaning, with MiniLM too. Commit `4a6a53b62` fixed it apart from this effort.
- **The diary change will be subtle.** In the earlier diary test, a character clearly used a recalled entry in about 4% of replies.
- Two texts name MiniLM or its size and need a look: the credits spec's model row, and the server's operations document.
