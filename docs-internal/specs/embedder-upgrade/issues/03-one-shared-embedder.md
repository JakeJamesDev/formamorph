# 03: One Shared Way to Run the Model

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Default model at high: the gates never load the model, so a wrong vector passes them. The evidence is the byte comparison in the criteria.

## What to build

Spec: "Queries and documents differ" and "One shared load-and-embed module". The change that makes ticket 05 easy. The model stays MiniLM, and every vector stays the same.

- One module loads the embedding model and turns texts into normalized vectors. The device is a parameter: WASM in the worker, the default in Node.
- The worker, the help-vector build, the shared Node embedder of the probes, and every probe with its own copy of the model call use this module. The spec lists the probes. One of them has the model id written in by hand, so it takes the app's id.
- Every embed call says whether its texts are queries or documents. The argument is required, in the embedding client and in the help window's embedder interface. MiniLM treats both the same.
- The spec lists which call is which. The Test Bench's pasted text and the discovered-character rewrite are queries.

This ticket owns the embed call of the embedding client. Ticket 04 can run at the same time and owns its load and download state.

## Acceptance criteria

- [x] The same texts give byte-equal MiniLM vectors before and after, in Node and in a browser worker. The comparison and its result are in this ticket.
- [x] A rebuild of the section vectors changes no file. The spec session ruled that this means the same file as the old code builds; see **Evidence**.
- [x] A call without a role fails the typecheck.
- [x] A test proves the role that each call site passes: the action, the recall query, the help question, the Test Bench text, the character rewrite, and each kind of document.
- [x] A search finds no other direct use of the model call in the app, the scripts or the probes. Three files keep their own model call on purpose: `docs-internal/notes/embedder-upgrade/phone-check/worker.js`, and the cross-encoders in `t6-rerank-probe.mjs` and the focus reranker probe. The spec session ruled them outside this criterion.
- [x] Each moved probe starts and reports the same numbers as before. The rerank probe is split; see **Evidence**.
- [x] Changelog fragment (tooling).

## Evidence

**Vectors.** 131 texts from the diary and lore probe cases, in 83 calls, 201,216 bytes. The SHA-256 covers every byte.

| Where | Before | After, as queries | After, as documents |
|---|---|---|---|
| Node | `56167beb8fdd…` | equal | equal |
| Browser worker (WASM, one thread) | `028daca67544…` | equal | equal |

The two places differ from each other, before and after. Node and WASM round differently.

**Section vectors.** A forced rebuild of all 765 sections gives a byte-identical file before and after. On the base commit, a plain rebuild already changes the tracked file: the text of 20 sections changed in the docs since the last build. This ticket does not land that rebuild, because ticket 05 rebuilds the file for LEAF. The stale sections:

- How-to-Play: how-to-rewind-to-an-earlier-turn, how-to-use-your-inventory, the-item-dialog
- Formaquestion: how-to-ask-about-your-world, how-to-add-an-entity-from-an-answer, ask, ai-context
- Formaquestion-Settings: general · Memory: memory-settings · Settings: output · Test-Bench: ai-context
- Prompts: the-prompts, the-surfaces-of-a-prompt · Prompt-Chips: the-chip-editor, chip-options
- World-Editor-Entities: descriptions-and-summaries, locations, entity-stats
- World-Editor-Items: items-in-the-story · World-Editor-Locations: what-reaches-the-ai

**Probes.**

| Probe | Result against the old code |
|---|---|
| diary-retrieve, freeze-replay, lore-realaction, recall-margin, semantic-band, semantic-lore (also `--matrix --holdout`) | Identical output |
| help-recall, narration-ab `--cheap`, retrieval `--rescore` | Identical numbers |
| t6-rerank | Target in the top 12 by cosine: 10/17 before, 9/17 after. The cross-encoder stays at 9/17. The old probe put the query and its memories in one batch, and a vector moves a little with its batch. The old call, split the same way, gives the same 9/17. |
| diary-use | Starts. The run of 2026-12-13 used bge-small; the probe now uses the app's model, so its numbers will differ. |
| memory-story (`keep+sem` replay), help-recall `--ai` | Start. Their answers come from the cloud model, so no equal numbers are possible. |
| help-baseline `--semantic` | Runs in a copy with one import repaired. As committed it fails at start, before this ticket too: `DEFAULT_MASCOT_RIG` is now `defaultMascotRig()`. |

**Tests.** Fourteen planted bugs (a wrong role at each call site, a dropped role, a missing guard, a wrong batch size, shared buffers, wrong pooling) each turned the expected test red. `embedder.ts` has 94% statement coverage. No test runs `embeddingWorker.ts`; the browser comparison above covers it.

## Landed

**Not verified**

- `help-baseline.cli.ts`, `help-create-probe.cli.ts` and `help-face-probe.cli.ts` still import the missing `DEFAULT_MASCOT_RIG`, so none of them starts. The break is older than this ticket. The commit "Repair the Help Probes' Mascot Import" repairs all three.
- narration-ab was compared on its `--cheap` run only, and retrieval on `--rescore` only. Their full runs answer from the cloud model.

**For you**

- Nothing to check in the app. No vector changed.
