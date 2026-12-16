# 02: The Playthrough Store Behind GameplayContext

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Concurrency risk: the store's draft, queue and commit order, and synchronous writes under React 18 `useSyncExternalStore` (Q5, Q11).

**What to build:** the **Playthrough Store** exists, and GameplayContext reads and writes it. The context keeps its values and setters, so no consumer changes (Q3). Players see no change.

The store has named slices with a read and a write (a value or an updater, applied at once), subscribe and a snapshot read for `useSyncExternalStore`, `snapshot()`, `replace()`, and `draft()` with `commit()` and `drop()`. A draft records which slices it wrote and their values from before. Only one draft is open at a time. Writes from outside an open draft queue and apply after it commits or drops; `replace()` drops the open draft and empties the queue first (Q11). One store exists for each mounted GameplayProvider (Q6). This ticket owns the store and its written-slice record; tickets 07 and 08 use them.

The ticket lands the slice table of Q1 in the spec: every field classed as saved state, per-save value, unsaved runtime state or UI state.

- [x] Store tests cover slice reads and writes, updaters, subscribe with notification counts, snapshot and replace. `src/lib/sliceStore.test.ts`, "slice reads and writes" and "snapshot and replace".
- [x] Store tests cover draft, commit (one notification), drop, the written-slice record, queued outside writes after commit and after drop, and `replace` during an open draft. `sliceStore.test.ts`, "drafts", "outside writes during a draft" and "land"; 10 mutations of the store each fail a test.
- [x] GameplayContext's values and setters read and write the store; every existing GameplayContext and game view test passes unchanged. `GameplayContext.store.test.tsx`; the 40 existing GameplayContext files pass; prepare's gates run the game view tests.
- [x] The spec carries the Q1 slice table, and every GameplayContext field is in it. A script checked every key of the context value against the table.
- [x] UI state stays React state in the provider. `GameplayContext.store.test.tsx`, "keeps UI state out of the store".

For you: Nothing a player sees changes.

## Landed

**Not verified**

- None.

**For the spec session**

- The provider reads the store through a `setState` bridge, not `useSyncExternalStore`. `useSyncExternalStore` renders every store change synchronously, so a chain of effect-driven writes counts as nested updates. The flip-loop test passed React's limit of 50 ("Maximum update depth exceeded"), and two landing tests read mid-landing renders. Ticket 10's slice hooks meet the same limit if they use `useSyncExternalStore`.

**For you**

- Nothing a player sees changes.
- One updater ran later before the store: the move offer's **Go** with a character who comes along. Click Go on a move offer after a character agreed to come along: the character stays in the scene list.
