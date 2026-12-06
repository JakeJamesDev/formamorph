# 04: Build The Save Codec's Write Side

Status: ready-for-agent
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

- [ ] The provider holds no second copy of the snapshot rules or the record rules: it calls the codec for both.
- [ ] A codec test builds each of the five written records of ticket 03 from plain values and matches the stored record.
- [ ] The existing test of the snapshot callback's identity passes unedited.
- [ ] The mounted gameplay provider tests pass unedited.
- [ ] One guard is proved to bite: with one omit-when-empty rule flipped once, a written-record test is red.
- [ ] The codec module imports no React and no storage module; a test or the lint boundary shows it.
