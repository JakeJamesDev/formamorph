# 04: Build The Save Codec's Write Side

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save shape. The written record is the exported save; a flipped omit-when-empty rule still round-trips, and only the written-record fixtures show it.

## What to build

The Save Codec module exists and writes every save. The player sees no change, and a save file is the same as before. This ticket owns the module; later tickets build against it.

- The module sits outside React and imports no React, no toast, no log and no storage call (spec, "The module").
- One pure function builds the state snapshot from plain playthrough values, with the rules the provider holds today: fields left out when empty, trait copies in the Modifier ledger, the saved forms of weather and cascade state.
- One pure function builds the save record from a state snapshot, the rollback states and the per-save values. It strips each snapshot's own history.
- The caller passes the clock time and the record id. The codec reads no clock and makes no id.
- The provider gathers the values and calls the codec. Its snapshot callback keeps its identity and its result, so its callers in the game view do not change (Q12).
- Storage, the autosave queue and trim, and the Supporter Copy lookup stay in the provider (Q3).

**No export-shape change.** The record keeps every field, every omission rule and the key order it has today.

## Acceptance criteria

- [x] The provider holds no second copy of the snapshot rules or the record rules: it calls the codec for both. *`snapshotThisRender` calls `buildStateSnapshot`; `prepareSave` calls `buildSaveRecord`. The provider's inline lists, `historyFree` and the scene-image rule are gone.*
- [x] A codec test builds each of the five written records of ticket 03 from plain values and matches the stored record. *`saveCodec.test.ts`, compared as text against `written/*.json`. The autosave case writes with the scene-image flag off and on and gets the same record.*
- [x] The existing test of the snapshot callback's identity passes unedited. *`GameplayContext.saveStateGetter.test.tsx`, green.*
- [x] The mounted gameplay provider tests pass unedited. *Review gates green; no mounted test file is in the diff. The fixture harness re-exports the stored-text helpers it moved, so the ticket 03 test keeps its imports.*
- [x] One guard is proved to bite: with one omit-when-empty rule flipped once, a written-record test is red. *`metEntities` kept when empty: empty, with-images and without-images red in the codec test and in the mounted fixture test.*
- [x] The codec module imports no React and no storage module; a test or the lint boundary shows it. *`eslint.config.js` block on `src/lib/saveCodec.ts`. Imports of react, dbUtils, WorldStorageService and linkToast added once: four lint errors.*

## Landed

**Not verified**
- (none)

**For you**
- (none: no player-visible change)

**Notes for the next tickets**
- The codec is `src/lib/saveCodec.ts`; the read side grows it.
- `playedStates` in `playthroughs.ts` gives a playthrough's rollback states and Action List from one snapshot, for the harness and the codec test alike.
- Stored-fixture text helpers live in `src/test/saveFixtures/stored.ts`.
