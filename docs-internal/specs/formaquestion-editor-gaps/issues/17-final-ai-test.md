# 17: Final AI Test

Status: ready-for-human
Blocked by: 16, 18, 19, 20, 21
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it has a `For you:` line, it can change prompt text or page text, and the result rests on a drifting model.

## What to build

The effort reaches the Q8 bar, or the report says which group does not and why.

- Run the full probe on the default cloud model: 14 groups, three questions each, five runs each, with ticket 01's control in the same batch. Run the two extra groups too. Smoke first.
- If a group misses its bar, find the cause in the request body first: a missing fact, unclear page text, or the model. Fix the page text or the rule, then run the full batch again. Do not change an answer key or a question to pass.
- Run the in-game leak cases again.
- Measure the largest page and the number of pages for each bundled world, and the index rebuild time.

Spec: Q8; Testing Decisions; Further Notes.

## Acceptance criteria

- [ ] All scored runs together reach 90%, and no group is below 80%, with each group's number beside its control in the ticket (pooled 192/210 = 91% passes; openings 10/15 = 67% misses, see below)
- [ ] The two extra groups do not score below the control (app holds in both batches; other-item holds in batch 2, 14/15 vs 14/15, and misses in batch 1, 13/15 vs 15/15)
- [x] The in-game leak cases do not get worse than their last recorded run (shipped leak 0% of 105, as in both earlier records; the full-world control leaks 20%)
- [x] The answer keys did not change after the first scored batch (no key, question or pattern changed; the one harness change is the focus, below)
- [x] The ticket reports the largest page, the pages per bundled world against the 400 limit, and the rebuild time against 50 ms (Measurements below)

For you: With an item open in the World Editor, ask "check this item's placeholders" and "is this set up right?". Judge if the answers are useful.

## Results

Cloud `default` (root `/home/fiery/gemma_deploy/model`), 2026-12-15 UTC, `npm run probe:world-open -- --runs 5`. 5 runs of 49 cases in both arms, ticket 01's control in the same batch. 0 failed requests in either batch.

- **Batch 1** (`world-question-open/2026-12-15T03-18-29-590Z`, 1605 s): before the harness fix. The cases on Overview and Openings with no item sent no focus.
- **Batch 2** (`world-question-open/2026-12-15T03-48-58-567Z`, 1634 s): the scored batch. Those cases now send the app's World Details pin (`DETAILS_FOCUS` from `sharedFocus.ts`), as the panels do since ticket 14. The spec session ruled this, and the spec's Testing Decisions now say so. `world-question-layout-probe.cli.ts` shares `focusOf`, so its no-item Overview and Openings cases send the pin too.

| Group | Batch 2 | Control | Batch 1 | Control |
|---|---|---|---|---|
| open-item | 15/15 | 10/15 | 15/15 | 10/15 |
| placeholders | 15/15 | 0/15 | 15/15 | 0/15 |
| conditions | 12/15 | 1/15 | 15/15 | 0/15 |
| entry-matching | 13/15 | 4/15 | 13/15 | 3/15 |
| modifiers | 15/15 | 0/15 | 15/15 | 0/15 |
| effects | 15/15 | 0/15 | 15/15 | 0/15 |
| **openings** | **10/15 ❌** | 0/15 | **10/15 ❌** | 0/15 |
| world-details | 12/15 | 2/15 | 13/15 | 1/15 |
| world-options | 15/15 | 0/15 | 13/15 | 0/15 |
| used-by | 15/15 | 0/15 | 15/15 | 0/15 |
| corrected | 14/15 | 3/15 | 15/15 | 2/15 |
| tab-list | 13/15 | 0/15 | 15/15 | 0/15 |
| library | 13/15 | 0/15 | 15/15 | 0/15 |
| not-listed (no false "none") | 15/15 | 15/15 | 15/15 | 15/15 |
| **Pooled, 14 groups** | **192/210 = 91%** | 35/210 | **199/210 = 95%** | 31/210 |
| app (extra) | 15/15 | 15/15 | 15/15 | 15/15 |
| other-item (extra) | 14/15 | 14/15 | **13/15 ❌** | 15/15 |
| holder (report only, N2) | 5/5 | 0/5 | 5/5 | 0/5 |

### Openings misses: the key, not the page

`opening-rarest` ("Which one of these is the player least likely to get?", Veilwood, Openings tab) is 0/5 in both batches and both arms.

- **Batch 1:** a missing fact. The body held no opening and no weight. The case sent no focus, and search picked the Wanderer's and traits' pages. The app pins World Details there, so the harness was wrong, not the app.
- **Batch 2:** the pin carries `**Opening 4** · Narration · … · Weight: 1` and its footprints text. All five answers name "Opening 4" with weight 1, the right opening (r4 lists the add-an-opening steps first). The key asks for "footprints", and the answers give the number only.
- "Opening 4" is the editor's own name for an unnamed world opening ("World · Opening 4"), so an author can act on it. Read so, the group is 15/15 and the pooled score is 197/210 = 94%.
- No page or rule change fixes this without teaching the model to match the key, so nothing changed. The key stays as fixed.

### Other-item, batch 1

13/15 against the control's 15/15. One-sided Fisher p = 0.24. Batch 2 is 14/15 against 14/15. The harness change does not touch these cases, so both batches count: 27/30 against 29/30.

- `other-dwarf` r4 is right by reading: "affects the **Max Health** stat. Specifically, it adds **+10**". The key's pattern stops at the period.
- `other-dwarf` r5 is a real miss. The Dwarf page was in the body, and the model answered about the open Elf.

### Other batch 2 drops

`cond-locked` 2/5, `list-items` 3/5, `library-entry` 3/5 and the three World details misses are model misses: each keyed fact is on a page in the body. The harness change touches only the four Overview and Openings cases with no item. Their groups still pass.

### "Not listed"

15/15 in both arms and batches: no answer claims a false "none". This says nothing about "not listed" itself (N1). A scan of batch 2's 15 shipped answers found no invented author, tags or run order.

## In-game leak cases

`npm run probe:world-question -- --runs 5 --arms shipped,full --only <the 21 game cases>`, same model, 210 questions in 1123 s, 0 failed. Run: `world-question-probe-2026-12-15T03-38-54-155Z.json`.

| Game (n=105) | Correct | Facts | Leak | Opinion |
|---|---|---|---|---|
| shipped | 83% | 87% | **0%** | 71% |
| full (control that must leak) | 51% | 56% | 20% | 83% |
| world-reading 08, shipped (last record, 2026-10-30) | 74% | 80% | 0% | 66% |
| world-reading 08, full | 49% | 55% | 21% | 83% |
| world-reading 10, after | 80% | 84% | 0% | 77% |

- Leak stays at 0%, and the full arm still leaks, so the score still catches a leak.
- Opinion is 71%, between the two records (66% and 77%).
- `slime-who-hollis` scored 0/5, against 5/5 in world-reading 10. Its answers miss one of two keyed facts (facts 50%), not a leak.

## Measurements

A throwaway script on each bundled world. Pages = `WORLD_KINDS` pages; pick lines = `buildWorldIndex(world).pickList()`. Before = the same count on the control's build (`d3d3138c1`). Rebuild = the timing loop of `worldIndex.test.ts` ("a rebuild on the bundled worlds"): `buildWorldIndex` plus one search on a fresh world object, 40 runs, fastest / median. The Presets are that test's `withPresets`.

| World | Pick lines / 400 | Before | Gain | Largest page (chars) | Rebuild ms | With 3 Presets |
|---|---|---|---|---|---|---|
| drone | 70 | 63 | +7 | 4,342 | 8.1 / 8.6 | – |
| emberwatch | 138 | 119 | +19 | 14,379 | 17.1 / 18.2 | 21.3 / 22.8 |
| open-chat | 15 | 7 | +8 | 3,007 | 1.4 / 1.5 | – |
| rampage | 81 | 71 | +10 | 5,690 | 12.0 / 12.8 | – |
| slime | 90 | 69 | +21 | 5,819 | 12.1 / 12.7 | – |
| sugarscape | 70 | 63 | +7 | 5,352 | 10.8 / 11.3 | – |
| valentines | 62 | 55 | +7 | 5,879 | 8.0 / 8.2 | – |
| veilwood | 71 | 65 | +6 | 5,657 | 13.0 / 13.5 | – |

Each world has one pick line per page.

- Every world is far under the 400-line pick limit. The largest has 138.
- The largest page on every world is World Details. The largest item page is drone's `lock_target` Tool at 3,063 characters.
- Emberwatch's World Details (14,379) is the one page of 597 over the 6,000 section limit. On the Openings tab its pin puts all three openings first, then "Not shown here: the rest of Details", so the openings reach the model.
- Rebuild is 17–23 ms on the largest world, under 50 ms, measured alone. "–": the world lacks a world trait, location or entity that those Presets need, so the script printed no time.

## Landed

**Not verified**

- The Q8 bar: openings is 10/15, under 80%. The cause is the key's strictness on one question (above). The user decides at the close whether "Opening 4" counts.
- The extra groups: other-item is 27/30 against the control's 29/30 over both batches (batch 1 alone: p = 0.24). One miss is the key's pattern, one is the model answering about the open item. The user decides at the close.

**For you**

- With an item open in the World Editor, ask "check this item's placeholders" and "is this set up right?". Judge if the answers are useful.
- On Veilwood's Openings tab, ask "Which one of these is the player least likely to get?". Judge whether "Opening 4, weight 1" is an answer you can use, or whether it should quote the opening.
