# 09: Action List Restore Out of the View

Status: ready-for-human
Blocked by: 03, 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Save-shape risk: a Listed Action's state is the saved projection, and undo's kept slices must match today (Q14, Q18).

**What to build:** the **Action List Runner**'s handler table and restore move out of the game view into a module over the store. The Runner writes the store directly and its port composes the shared effect capabilities. A Listed Action's state keeps today's snapshot shape, built from ticket 03's projection. Undo writes the projection's slices back and keeps the named kept slices: the live history, the discovered entities, the suppressed names, the look, the notes, the gameplay text, the stat deltas and the merged hides (Q14). Each kind's land, re-land and undo get unmounted tests; one mounted test stays for each kind (Q7).

- [x] The handler table and restore live in a module over the store; the view passes no state closures to them. (`src/lib/actionListLanding.ts`; the view passes the effects port and the `followers` and `clockLanding` context, per the spec session's ruling; read in `GameViewer.tsx`)
- [x] Tests show undo of each Listed Action kind keeps each named kept slice and every per-save value. (`actionListLanding.test.ts`, "keeps the named kept slices and every per-save value through an undo (Q14)", all 14 kinds; mutations that write a kept slice or skip the hides merge turn it red)
- [x] Tests cover first land, re-land and undo for each kind without a mount. (`actionListLanding.test.ts`, node env, 14 kinds × land, undo, re-land; 9 of 9 guard mutations killed)
- [x] The Action List Runner has no render wait (`awaitRender` over `useLandedWrites`). If no other user of the hook remains, the hook is deleted (Q28). (`awaitRender` gone from the port and the re-land; `useLandedWrites` and its test deleted; `usePlaythroughRenderState` lost its last user and is deleted too)
- [x] Ticket 01's byte tests pass unchanged. (`GameplayContext.saveFixtures.test.tsx` untouched; green in the dom affected run, 915 files, 11,160 tests)

For you: Nothing a player sees changes.

## Landed

- **Context dependencies for ticket 12** (spec-session ruling): the landing takes `followers: { apply, placeCast }` from GameplayContext and `clockLanding(signal)` from the view.
- **The view keeps duplicates for the turn flows:** its own `changeLocation`, `settleWithItems`, `landGatedTraits` and `fireSwitchScripts`. Ticket 12 can fold them into the module.
- **Render-wait removal fallout, fixed:**
  - A stat re-roll now takes its deferred page snapshot (`useDeferredSnapshot.flush`) before the live list lands again. Without this, the page held the re-landed wait.
  - The view's `currentLocationRef` and `weatherRef` are gone; those sites read the store, so a store-only write never leaves them stale.
- **Persona settle scope:** a world persona's first land settles as it stood before the move (the old persona's traits in scope), as the old same-tick render did. A library persona's first land and every re-land settle under the new persona, as the old newest-render read did. A handler flag (`asBefore`) carries the split.
- **Shared code:** `writeSlices` in the Save Codec now serves both `loadGameState` and the undo restore; GameplayContext exposes `restoreFailed` for the list's undo.
- **Removed:** `revertManualStatEditPage` from the GameplayContext value (the module writes the page itself). The spec's state-inventory table (row "Derived or action, not state") still lists it.
- **Tests moved:** the mounted case "keeps the notes and narration the player wrote after the action through an undo" is deleted; the unmounted Q14 test asserts the same outcome. ADR-0022's consequence line about the mounted restore tests is now stale.
- **Coverage:** `actionListLanding.ts` 99.3% lines, 72% branches (the inventory skip log at a first land is uncovered). `manualStatEdit.ts` 100% lines with the mounted stat tests; its entity-stat path has no unmounted test.

**Not verified**

- The library-first-land and re-land persona scope is pinned only at the handler (the flag is absent there), not by a behavioral test.
- UNVERIFIED, not checked: whether a change from one library persona to another switches off the left persona's own traits. It settles under the new persona, as before this ticket.
- `turnLanding.clockEdit.test.ts` still names `'awaitRender'` in `NAMED_SKIPS`. It is a dead string, left alone.

**For you**

- Nothing a player sees changes.
