# 03: The Recall Tool and Character Rewrites Use the Model When It Is There

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: concurrency. The indexer must notice a model that arrives during play from another window, and a wrong gate starts a download that the player did not ask for.

## What to build

Spec: "The model"; rulings Q4, Q14. The recall Tool and the rewrite of a discovered character's description match by meaning whenever the model is on the device. No setting turns this on, and neither ever downloads.

- When the recall Tool is on offer and the model is on the device, play opens the model and indexes memories. It indexes diary entries too while Character Diaries is on.
- The indexer already starts when a load ends, whoever started it (4a6a53b62), but only while a semantic setting is on. It must do the same for the recall Tool alone.
- A cached model is not opened for a session in which nothing can use it.
- The character rewrite opens the cached model itself and embeds that character's missing memories before it ranks. It is bounded in time. On a miss it uses the next source, as today.
- Without the model, both work as they do today with Semantic Memory off.

## Acceptance criteria

- [x] With every semantic setting off, Tools on and the model cached, recall finds a memory that shares no word with the query. *`GameViewer.cachedModel.test.tsx`: "finds a memory that shares no word with the query". With the real model in the browser, the query "hidden letter" found the memory of a folded note and no memory by words.*
- [x] The same for a diary entry while Character Diaries is on. With it off, no diary entry is indexed. *Same file: "finds a diary entry …" and "indexes no diary entry while Character Diaries is off".*
- [x] Without the model, recall matches by words, and no model file is requested. *Same file: "matches by words and asks for no model file without the model". In the browser with an empty model cache, the cache stayed empty and the model stayed closed.*
- [x] A model that the help window downloads during play makes the next recall match by meaning, with no reload. *Same file: "matches by meaning after the help window downloads the model". In the browser, a real download under the help window's hold gave 18 of 18 vectors with no reload, and the model stayed open after the help window released it.*
- [x] In a resumed story with every semantic setting off, Tools on and the model cached, the memories are indexed before the first action, with no story change. *Same file: "has the memories of a resumed story indexed before the first action". In the browser, 18 of 18 vectors were there with no action.*
- [x] With Tools off and every semantic setting off, play does not open the cached model. *Same file: "stays closed while Tools is off", and the same for recall off, Memory Summaries off, and an endpoint without Tools. In the browser with the model cached, it stayed closed.*
- [x] A character rewrite with the model cached and Tools off uses that character's closest memories. *Same file: "uses that character’s closest memories, then closes the model".*
- [x] A rewrite with no model, with a slow model, or after a cancel uses the next source or stops, and requests no model file. *Same file: the three "without the model" cases, "when the model is slow to load" and "to embed", and "stops after a cancel, sends nothing, and closes the model". `embeddingIndex.test.ts` covers the bound and the cancel alone.*
- [x] Each guard fails a named test when its bug is put back. *30 bugs put back one at a time; each failed a named test.*
- [x] The guide pages and the tool's help text that tie these to Semantic Memory are corrected. *No page and no help text tied them to it. `Tools.md` and `How-to-Play.md` now say when recall and Regenerate match by meaning.*
- [x] Changelog fragment. *`docs-internal/changelog.d/memory-settings-rework-03.md`.*

## Landed

Three rulings came from the spec session. Recall is on offer when Tools, recall and Memory Summaries are on, a prompt that offers it has an endpoint that takes Tools, and no World Tool takes its place. The closest memories come first in a rewrite for every player, also with Memory Summaries off. One 10-second bound covers the whole ranking of a rewrite, and a cancel stops it at once.

- **Who holds the model:** recall and the rewrite hold it as `'recall'` and `'rewrite'`, apart from `'game'`. They are not in `embeddingModelNeeds`, because an active need there downloads the model. `releaseEmbeddingModel` is for a holder that may hold nothing; it leaves a download alone.
- **Indexer:** `fillVectors` in `src/lib/embeddingIndex.ts` serves play and the rewrite. It stops when the model closes, because an embed would open it again with no holder.
- **Dispose:** it now waits 2 s at most for the worker. A worker that did not answer blocked every later load.
- **The player's changes:** the rewrite reads a memory as the player rewrote it, and skips a deleted one. Recall and the indexer read the same text.
- **Help window:** it has no recall Tool, so nothing changed there. Try It uses a model that is ready and opens nothing.
- **For ticket 04:** the `diaries` need served only the recall Tool's diary match and the relevant entries. Recall now has its own condition, so `diaries` can go once `diaryPriority` covers the rest.
- **Changelog:** the fragment replaces the unreleased entry "With Semantic Memory on, the Recall Tool now always finds diary entries…", which leaves after the landing.
- **Review, not changed:** when the model is cached but fails to load, a later open by recall, a rewrite or the help window clears the error and Retry from the Settings row. The help window did this before.

**Not verified**

- A real narrator that calls recall in play. The browser check ran the real model, the real index and the real matcher, without an AI request.
- A rewrite with the real model. Its tests use a scripted worker.
- The time a large story needs to index on a slow device.

**For you**

- Settings › Output: turn the semantic settings off and Tools on, with **recall** on in your preset. In a long story, ask about an old event in other words.
- In **Entities**, open a character the story invented and select **Regenerate**. The first time can take up to 10 s longer while the model opens.
