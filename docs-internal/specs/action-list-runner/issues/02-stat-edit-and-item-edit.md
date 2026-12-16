# 02: Stat Edits and Item Edits Enter the Runner

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk: it adds two kinds to an existing contract, and the item edit and redo mounted tests check the whole result.

**What to build:** a stat edit from the panels and a save or redo in the item edit form enter through the **Action List Runner**. The item edit form does so from both places it mounts. Players see no change.

The stat handler reads the held value, not the panel's (spec differences table). The item edit handler sets the entry's fields; the form keeps its own rules before it calls. The redo list moves to the handler extras (Q5): an item edit save clears that item's redo stack and a redo pops it, as act-only extras; an undo of an item edit puts it on the redo list, and an undo of a stat edit reverts the stat on the page, as undo extras.

- [x] The panels' stat-edit lister and the item edit form's snapshot and add are calls into the Runner; their own copies are gone. Verified: both call `settle.act`; typecheck.
- [x] Back-to-back stat edits and item edits merge as today, through the Runner. Verified: `actionListHandlers.test.ts`, and the mounted drag case.
- [x] A module test shows an act-only extra runs on a first land and not on a reverse. Verified: `actionListRunner.test.ts`, "runs on a first land, not on a reverse". The item redo step runs in the form from `act`'s outcome (Q15).
- [x] Module tests show the stat and item edit undo extras run on undo. Verified: `actionListHandlers.test.ts`.
- [x] The item edit, item redo and stat-edit mounted tests pass, their protocol-only cases moved to the Runner's tests (Q7). The mounted view cases all prove tray or restore effects, so all stay. The panel tests' snapshot assertion is now the Runner's.

## Landed

**Not verified**

- Nothing.

**For you**

- Nothing. Players see no change.
