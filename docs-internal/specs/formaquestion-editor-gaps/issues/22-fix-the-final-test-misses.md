# 22: Fix the Final Test Misses

Status: ready-for-human
Base: 27c30f5aa
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus, because part 3 is a diagnosis with an open cause, and an answer-key change must not loosen the key.

## What to build

Ticket 17 missed two bars (N3). Fix both, then rerun ticket 17's AI test.

1. **Unnamed openings show their first words.** An opening with no name prints as `**Opening 4**` on its owner's page. All five `opening-rarest` answers named "Opening 4" and never quoted the text. Add the opening's first words to the heading, for example `**Opening 4** ("You find boot prints…")`. A named opening does not change. Pick the word count from the bundled worlds' openings, so the excerpt tells two openings apart.
2. **Widen one answer key.** `other-dwarf` r4 said "affects the **Max Health** stat. Specifically, it adds **+10**" and failed: `raises` stops at a period. The user approved a wider pattern that allows one sentence break between the stat and the amount. A test proves the key still rejects the wrong stat, the wrong amount and a loss. Keep `lowers` in step if it has the same gap.
3. **Find why an answer was about the open item.** `other-dwarf` r5 asked about the Dwarf trait while the Elf was open, and the answer was about the Elf. The Dwarf page was in the request. Read the request's page order and pin for that case. If the named item's page sits behind the open item's page, or the pin pushes it out, fix the order. Ship a change only if a rerun shows it helps. Otherwise record the cause and change nothing.

Then run the full AI test as ticket 17 did: 5 runs, both arms, same batch.

Spec: Rulings N3; ticket 17's Results.

## Acceptance criteria

- [x] An exact-text test shows an unnamed opening's heading with its first words, and a named opening's heading unchanged. `ownerFacts.test.ts` "heads an unnamed opening with its first six words, and a named one with its name alone".
- [x] The excerpt tells every unnamed opening in the bundled worlds apart from the others with the same owner. `ownerFacts.test.ts` "tells apart the unnamed openings of every owner in the bundled worlds", on words only; it fails at 4 words.
- [x] A test proves the widened key passes r4's answer and still fails the wrong stat, the wrong amount and a loss. `world-question-score.test.ts` "a stat and its amount across one sentence break"; each guard was broken once and its case went red.
- [x] The ticket records the cause of r5's miss, and the fix or the reason for none. Results, "The r5 miss": no change shipped.
- [ ] Rerun: the pooled score is 90% or more, and no group is under 80% (Q8).
- [x] Rerun: other-item is not under the control arm. Report both batches if the fix changes these cases. 15/15 against 15/15; no fix changed these cases.
- [x] Leak stays at 0% on the in-game cases. 0% shipped, n=105; full arm 21%.
- [x] A changelog fragment with the topic Formaquestion, or a line saying why none is needed. `docs-internal/changelog.d/formaquestion-editor-gaps-22.md`.

## Results

### The r5 miss: no order or pin fault

Ticket 17's run records are gone with its worktree, so three new `other-dwarf` answer requests were captured (`captureAnswerBody`, cloud AI Search). All three are the same:

- The world block holds four sections: **Dwarf** first, then Health, Sylvie Thornwhistle, Mother Hesk, and the pinned **Elf** last.
- The Dwarf page is whole, with `- Max Health: +10` under Modifiers. The pin pushes nothing out.
- The Elf page sits last by design (spec, "Request layout", settled by ticket 02's probe), nearest the question. The screen line under it says "here" and "this" mean the Elf. The Elf's Modifiers read `- Max Mana: +10`.

So the named page is first, not behind the open one, and the pin crowds out nothing. r5 answered from the last trait page, the one the screen line names. That is a model miss, not a request fault.

### Rerun

Cloud `default` (root `/home/fiery/gemma_deploy/model`), 2026-12-15 UTC, `npm run probe:world-open -- --runs 5`, both arms in one batch: `world-question-open/2026-12-15T11-52-52-953Z`. 0 failed requests. Scored with the final key (`--rescore`; the batch ran before the review tightened the bridge, and the score is the same, 193/210).

| Group | Shipped | Control |
|---|---|---|
| open-item | 15/15 | 10/15 |
| placeholders | 15/15 | 0/15 |
| conditions | 15/15 | 1/15 |
| entry-matching | 12/15 | 3/15 |
| modifiers | 12/15 | 0/15 |
| effects | 14/15 | 0/15 |
| openings | 14/15 | 0/15 |
| world-details | 13/15 | 1/15 |
| **world-options** | **9/15 ❌** | 0/15 |
| used-by | 15/15 | 0/15 |
| corrected | 15/15 | 4/15 |
| tab-list | 15/15 | 0/15 |
| library | 14/15 | 0/15 |
| not-listed | 15/15 | 15/15 |
| **Pooled, 14 groups** | **193/210 = 92%** | 34/210 |
| app (extra) | 15/15 | 15/15 |
| other-item (extra) | 15/15 | 15/15 |
| holder (report only) | 5/5 | 0/5 |

- `opening-rarest` is 5/5; `other-dwarf` is 5/5.
- **world-options:** `option-cabin` is 0/5. Every answer gives the 2 Flasks of Broth and leaves out `Max Warmth: +20`, which is in the pinned Ferry Class page. Ticket 17 had it at 5/5 in both batches.
- That request differs from Base only in Marlo's opening excerpt. An A/B on `option-cabin` alone, alternating three rounds of 5, scored this build 2, 4, 3 and Base headings 5, 2, 2: 9/15 each. The one commit since ticket 17 (`27c30f5aa`) touches `GamePrompts.ts` only. The A/B rules out this ticket's change. It does not show the cause.

### In-game leak cases

`npm run probe:world-question -- --runs 5 --arms shipped,full --only <the 21 game cases>`, same model, 0 failed. Run: `world-question-probe-2026-12-15T12-16-24-853Z.json`.

| Game (n=105) | Correct | Facts | Leak | Opinion |
|---|---|---|---|---|
| shipped | 77% | 81% | **0%** | 89% |
| full (control that must leak) | 51% | 56% | 21% | 66% | The ticket's condition for a change does not hold, so nothing changed.

## Landed

**Not verified**
- Rerun: the pooled score is 90% or more, and no group is under 80% (Q8). Pooled is 193/210 = 92%, but world-options is 9/15 in the scored batch (`option-cabin` 0/5). Evidence that this change does not cause it: an alternating A/B on `option-cabin` scored 9/15 for this build and 9/15 for Base headings, and ticket 17 had the case at 5/5 in both batches. The cause is not known. The spec session ruled: land, no second batch to score; the user decides at the close.

**For you**
- Read an unnamed opening's heading in a Formaquestion request, for example Veilwood's Openings tab: `**Opening 4** ("You find the footprints at the…")`.
