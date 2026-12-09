# 07: A Departed Library Persona Survives Reload

Status: ready-for-human
Blocked by: 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save-shape change and the load's orphan check; blocked by 05 and 06, which change the same save state and its shape snapshot.

## What to build

After you switch away from a library persona, then save and reload, that persona keeps its items, stats and trait picks. Switching back gives them all back (Q9, story 5). Today the load's orphan check keeps only world entities, discovered entities and the current library persona, so a departed one's items, stats and picks drop on reload.

- The save records each library persona the playthrough has played. The load's orphan check keeps those owners' items, stats and picks, and still drops what belongs to deleted world entities.
- A departed library persona stays out of play: its items apply no effects and its stats don't regen until it is played again.
- A shipped save without the record reads as having only the current library persona.
- **Save-shape change** (additive): name it in the landing notes.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [x] Switch from library persona L to another persona, save, reload, switch back to L: L's items, stats and picks are as they were. `GameViewer.departedLibraryPersona.test.tsx` "keeps its items, stats and picks…", through the real persona picker and `initialSaveId` reload.
- [x] While L is departed, its items apply no effects and its stats don't change. Same test: Grit stays 8 (the standing While Owned +3, per the spec session's ruling) after the switch, through the reload and a turn where the played persona's regen runs.
- [x] A deleted world entity's items, stats and picks still drop on load, with the orphan log line. `GameplayContext.departedLibraryPersona.test.tsx` "keeps its items… and still drops a deleted world entity's", state and history.
- [x] A save without the record loads as before. Same file, "drops them as before from a save without the record…"; and the view test "is recorded on the switch away from it in a save written before the record".
- [x] Each new test fails with the fix reverted. Reverted in turn: the `heldEntityIds` record read (view and context tests red), the switch's `was` (shipped-save view test red), the save line (both view tests red), the load restore (context test red). The "loads as before" test pins unchanged behavior, so it passes either way by design.

## Landed

**Save-shape change (additive):** `GameState.playedLibraryPersonaIds`, the library personas a playthrough has played. Written at new game and on each persona switch (both sides), per state, so history pages and action-list snapshots carry their own. Recorded in `saveTypeDecisions.ts`. Absent (every shipped save) reads as the persona on load.

**Not verified:**
- No live-preview check in a real world.
- The new-game write only resets the record for a fresh playthrough; the switch's `was` covers the same path, so no test fails without it.
- A library entity later deleted from the library stays in the save, inert (spec session ruling); no test.

**For you:**
- Play a library character, switch to another persona, save, load, switch back: its Inventory, stats and traits should be as you left them.
