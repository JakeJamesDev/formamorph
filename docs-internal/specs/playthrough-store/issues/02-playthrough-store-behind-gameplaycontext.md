# 02: The Playthrough Store Behind GameplayContext

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the store's draft, queue and commit order, and synchronous writes under React 18 `useSyncExternalStore` (Q5, Q11).

**What to build:** the **Playthrough Store** exists, and GameplayContext reads and writes it. The context keeps its values and setters, so no consumer changes (Q3). Players see no change.

The store has named slices with a read and a write (a value or an updater, applied at once), subscribe and a snapshot read for `useSyncExternalStore`, `snapshot()`, `replace()`, and `draft()` with `commit()` and `drop()`. A draft records which slices it wrote and their values from before. Only one draft is open at a time. Writes from outside an open draft queue and apply after it commits or drops; `replace()` drops the open draft and empties the queue first (Q11). One store exists for each mounted GameplayProvider (Q6). This ticket owns the store and its written-slice record; tickets 07 and 08 use them.

The ticket lands the slice table of Q1 in the spec: every field classed as saved state, per-save value, unsaved runtime state or UI state.

- [ ] Store tests cover slice reads and writes, updaters, subscribe with notification counts, snapshot and replace.
- [ ] Store tests cover draft, commit (one notification), drop, the written-slice record, queued outside writes after commit and after drop, and `replace` during an open draft.
- [ ] GameplayContext's values and setters read and write the store; every existing GameplayContext and game view test passes unchanged.
- [ ] The spec carries the Q1 slice table, and every GameplayContext field is in it.
- [ ] UI state stays React state in the provider.

For you: Nothing a player sees changes.
