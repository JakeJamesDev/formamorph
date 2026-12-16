# 03: The Save Codec Over the Store

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Save-shape risk: the codec's field lists, the Listed Action projection and byte-equal saves (Q14, Q15, Q18).

**What to build:** a save reads the store whole and a load replaces it whole. The save snapshot's and the load's field lists become one list, and that list also builds the Listed Action projection (Q14). A Listed Action or sent action snapshot loaded from a save stays as loaded and is written back as it is (Q18). Autosave still fires when a completed turn's page snapshot is placed (Q15). Players see no change.

- [ ] Save reads `snapshot()` and load goes through `replace()`; the hand-kept field lists in GameplayContext are gone.
- [ ] One field list builds the save and the Listed Action projection.
- [ ] Ticket 01's byte tests pass unchanged.
- [ ] A test shows a loaded Listed Action snapshot is written back byte for byte.
- [ ] A test shows autosave fires once for a completed turn and not on other store writes.

For you: Nothing a player sees changes.
