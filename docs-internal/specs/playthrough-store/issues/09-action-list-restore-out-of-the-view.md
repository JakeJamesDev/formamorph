# 09: Action List Restore Out of the View

Status: ready-for-agent
Blocked by: 03, 05
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Save-shape risk: a Listed Action's state is the saved projection, and undo's kept slices must match today (Q14, Q18).

**What to build:** the **Action List Runner**'s handler table and restore move out of the game view into a module over the store. The Runner writes the store directly and its port composes the shared effect capabilities. A Listed Action's state keeps today's snapshot shape, built from ticket 03's projection. Undo writes the projection's slices back and keeps the named kept slices: the live history, the discovered entities, the suppressed names, the look, the notes, the gameplay text, the stat deltas and the merged hides (Q14). Each kind's land, re-land and undo get unmounted tests; one mounted test stays for each kind (Q7).

- [ ] The handler table and restore live in a module over the store; the view passes no state closures to them.
- [ ] Tests show undo of each Listed Action kind keeps each named kept slice and every per-save value.
- [ ] Tests cover first land, re-land and undo for each kind without a mount.
- [ ] The Action List Runner has no render wait (`awaitRender` over `useLandedWrites`). If no other user of the hook remains, the hook is deleted (Q28).
- [ ] Ticket 01's byte tests pass unchanged.

For you: Nothing a player sees changes.
