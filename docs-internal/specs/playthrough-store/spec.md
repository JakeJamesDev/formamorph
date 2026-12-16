# Spec: Playthrough Store

Status: ready-for-agent
Status note: 2026-12-16 · from the architecture review and grill; Q1–Q18 settled.

## Problem Statement

A playthrough's runtime state lives in GameplayContext as about 81 React states with about 80 bare setters. The context is a shallow module: its interface is its implementation. Everything that needs the latest value outside a render works around it.

- The game view keeps a second copy of the state in refs: about 120 render-time mirrors and about 500 ref reads.
- Port adapters write a ref and a setter as a pair, so two copies must agree.
- Field lists are kept by hand in many places. The save snapshot and the load each list about 40 fields. The trait fan-out of five setters appears four times. The stat re-roll lists one slice three times (read 17, put-back 19, reset 14).
- The four landing modules (**Turn Landing**, **Script Landing**, **Turn Replay**, **Action List Runner**) take wide effects ports: about 47, 22, 40 and 65 members. Most members are state reads and writes, and several repeat across ports under different names. The Effect time is written from six sites under three names.
- Landings wait for React renders. Derived values (the trait state, the gated world, live items, script memories, met entities) are computed in render. So a landing that writes must wait for a render before the next step can read. ADRs 0019, 0020 and 0021 each name "pure landing" as the best test surface and defer it for this reason.
- Restore for each **Listed Action** kind, the stat re-roll's put-back and the **Running Turn**'s put-back are hand-kept lists of fields.
- 110 test files mount the whole game view, because only a mount reaches the adapters and the render waits.

## Solution

A **Playthrough Store** module outside React holds one playthrough's runtime state as named slices. GameplayContext becomes a React view of it. The Save Codec reads and writes it whole.

Landings become pure over the store. Each stoppable unit opens a draft of the store, reads and writes the draft, and commits once. A Stop or a failure drops the draft. Derived values become pure functions over the store and the authored world, so a draft computes them at once and no landing waits for a render. Each landing's port keeps only effects outside the playthrough.

Players see no change (Q12). Saves keep their exact bytes (Q18).

## Rulings

| # | Ruling |
|---|---|
| Q1 | The store holds every field the save records, plus the unsaved runtime state the four ports touch: the Action List, the sent actions, memory pins, scene images, turn text edits and the like. UI state (the open tab, the input box, the flash, the edit mode, the selected entity) stays React state. |
| Q2 | The effort goes through pure landing: the store, the adapters, and the four landings working on drafts. |
| Q3 | Migration goes slice by slice. GameplayContext keeps its values and setters, backed by the store, while consumers move to slice hooks one ticket at a time. Each ticket ships on its own. |
| Q4 | The store is hand-rolled over `useSyncExternalStore`. No new dependency. |
| Q5 | A landing works on a draft transaction. Every step reads the draft, so a later step sees an earlier write. Commit applies the draft once. A Stop or a failure drops it. Dropping replaces the stat re-roll's put-back. |
| Q6 | One store for each mounted GameplayProvider, made at mount and disposed at unmount. Tests and the **Test Bench** make their own. No module-level store. |
| Q7 | Each mounted test whose subject now lives in a module moves to an unmounted test at that module's entry. One mounted smoke test stays for each landing mode and for each Listed Action kind. |
| Q8 | The module is named **Playthrough Store** in GLOSSARY.md. |
| Q9 | The values a landing reads that are computed in render today become pure functions over the store plus the authored world: the trait state, the gated world, live items, script memories and met entities. The settle moves into the module. React memos call the same functions. `useLandedWrites` and the settle effect go. |
| Q10 | One draft covers one unit that a Stop puts back: each run between turns, each **Before the AI** run, the Turn Landing, and the whole stat re-roll. Panels still show Before the AI writes during narration, as today. |
| Q11 | A write from outside an open draft waits. It applies right after the draft commits or drops. The known case is a background pass already in flight that lands history and discovered entities. |
| Q12 | Behavior stays as it is today. Any change in what the player or a script sees is a named ruling in this spec. Example: After the AI scripts keep reading stats from before the regen tick, and their writes still compose with the tick. |
| Q13 | Each landing takes the store (or a draft) plus a small effects port. The port holds only effects outside the playthrough: AI requests, read-aloud, toasts, reveal timing, scene images, player prompts. Fake ports become effect recorders. |
| Q14 | The effort folds in shared port capabilities (each port names only its own effects) and the Action List restore: the handler table and restore move out of the view, and a Listed Action's state becomes a store snapshot. The live turn's order stays in the view; it is a later effort. |
| Q15 | The Save Codec reads the store whole on save and replaces it whole on load. Autosave fires on a store commit, not on a React state change. |
| Q16 | ADR-0023 records Q2, Q5, Q9, Q10, Q11 and Q13. ADRs 0019–0022 get amend lines that point to it. |
| Q17 | The Running Turn takes a store snapshot at send. A discard replaces the store from it, then applies the outside writes queued since send. This replaces the Running Turn's field-by-field put-back, the Item Instance put-back included. |
| Q18 | The saved shape of Listed Actions and sent actions stays byte-equal. The Save Codec converts store snapshots to and from it. No export-shape change. |

## User Stories

1. As a player, I want every turn to land exactly as it does today, so that the refactor changes nothing I see.
2. As a player, I want a stat re-roll's Stop to put the game back exactly, so that a stopped re-roll leaves no trace.
3. As a player, I want a discarded turn to put back every write its Before the AI scripts made, so that a discard is exact.
4. As a player, I want the panels to show Before the AI script writes during narration, as today, so that what I see does not lag.
5. As a player, I want a background pass that finishes during a landing to still show its result, so that no discovered entity or memory is lost.
6. As a player, I want a script's question to me to pause the landing without losing other work, so that answering late is safe.
7. As a player, I want undo of every Listed Action kind to restore the state from before the entry, so that undo stays exact.
8. As a player, I want undo to keep what I wrote by hand since the entry, so that my own text survives.
9. As a player, I want the Action List to re-land after a stat re-roll as it does today, so that my panel actions survive the re-roll.
10. As a player, I want saves to load the same as before, so that my old saves still work.
11. As a player, I want a save, load and save to give the same file, so that nothing drifts across sessions.
12. As a player, I want autosave to capture each landed turn, so that a crash loses at most the turn in flight.
13. As a player, I want autosave not to capture a half-landed turn, so that a crash never leaves a broken save.
14. As a player, I want regen and starvation to tick at the same point in the landing as today, so that stats move the same way.
15. As a player, I want the settle (items, Effects, Bodies) to read every write before it in the landing, so that equipment and Effects stay correct.
16. As a player, I want Each Turn ticks to see the weather, clock and items the landing just wrote, so that ticks act on the current turn.
17. As a player, I want scripts that read memories to see the turn the landing just stored, so that memory reads stay current.
18. As a player, I want a clock edit to land as it does today, so that time corrections behave the same.
19. As a player, I want a page change, effect expiry and the runs between turns to behave as today, so that play between turns is unchanged.
20. As a world author, I want the Test Bench to run a Script Chain over the same store shape as play, so that its findings match play.
21. As a world author, I want the bundled-world tests to land runs as play does, so that a passing test means the world works.
22. As a developer, I want to test a landing by giving it a store and a recording effects port, so that I need no mount.
23. As a developer, I want to assert on the committed store, so that a test reads the outcome, not the calls that made it.
24. As a developer, I want each field list to exist once, so that a new field is one edit.
25. As a developer, I want no ref mirrors of playthrough state, so that there is one copy to trust.
26. As a developer, I want the derived values to be pure functions, so that I can test the trait state and the gated world alone.
27. As a developer, I want a Stop to drop a draft, so that put-back is not a list I keep by hand.
28. As a developer, I want a discard to replace the store from a snapshot, so that the Running Turn carries no put-back list.
29. As a developer, I want each port to hold only effects outside the playthrough, so that a fake port is a short recorder.
30. As a developer, I want the Effect time and the stored turn written through one store slice each, so that one name means one write.
31. As a developer, I want each Listed Action kind's land, re-land and undo tested without a mount, so that a kind's protocol is in one place.
32. As a developer, I want GameplayContext consumers to move one slice at a time, so that each ticket ships on its own.
33. As a developer, I want each test to make its own store, so that tests never share state.
34. As a developer, I want writes from outside a draft to apply in a fixed order after it, so that a race cannot change the result.
35. As a developer, I want a save round-trip test that compares bytes, so that the save shape cannot drift.
36. As a developer, I want one mounted smoke test for each landing mode and each Listed Action kind, so that the wiring in the view stays proven.

## Implementation Decisions

**The Playthrough Store module**

- Named slices. Each slice has a read and a write. A write takes a value or an updater.
- Subscribe and a snapshot read, for `useSyncExternalStore`. Slice hooks select one slice, so a component re-renders only when its slice changes.
- `snapshot()` returns the whole state as an immutable value. `replace(state)` sets it whole.
- `draft()` opens a transaction. The draft has the same reads and writes as the store. `commit()` applies it once and notifies subscribers once. `drop()` discards it.
- One draft at a time. A write to the store while a draft is open is queued. Queued writes apply in order right after the draft commits or drops (Q11).
- The store holds no authored world. Hard constraint 5 stands: gameplay never writes GameDataContext.

**Derived reads**

- The trait state, the gated world, live items, inventory reads, script memories and met entities become pure functions of (store state, authored world). They run over a draft or the committed store alike.
- The settle (item, Effect and Body) becomes a step inside the landing over the draft, not a React effect.
- GameViewer's memos call the same functions over the committed store.

**GameplayContext**

- It becomes a React view of the store during migration: its values come from the store and its setters write the store.
- Consumers move to slice hooks one ticket at a time (Q3). The context's setter list shrinks as they move.
- UI state stays React state inside the provider (Q1).

**The four landings**

- Each landing entry takes a store or a draft plus an effects port with only effects outside the playthrough (Q13).
- A shared set of effect capabilities is defined once. Each port composes it and adds only its own effects (Q14).
- The **Script Landing** opens a draft for each run between turns and each Before the AI run, and commits at the run's end.
- The **Turn Landing** opens one draft for the whole landing and commits it before the snapshot step. The regen tick writes the draft at today's point. The After the AI batch reads from before the tick, and its writes compose with the tick, as today (Q12).
- The **Turn Replay** opens one draft for the whole stat re-roll. A Stop or a failure drops it. Its capture and put-back go.
- The **Action List Runner** builds its handler table and restore from a module over the store, not from the view. A Listed Action's state is a store snapshot; undo is `replace` plus the hand-written text the entry keeps.
- The Running Turn takes a store snapshot at send. A discard replaces the store from it, then applies the queued outside writes (Q17).

**Save and autosave**

- The Save Codec saves from `snapshot()` and loads through `replace()`. Its field lists go.
- The codec converts Listed Action and sent action snapshots to and from today's saved shape. The saved bytes do not change (Q18).
- Autosave subscribes to store commits.

**ADR**

- ADR-0023 records the store and draft landings. ADRs 0019, 0020, 0021 and 0022 get an amend line each.

## Testing Decisions

A good test gives a module real inputs at its entry and asserts on what comes out: the committed store and the effect calls. It does not assert on private steps or on how many writes happened.

**Seams (no new ones)**

1. **Each landing's entry.** The main seam. A test makes a Playthrough Store with a state, passes a recording effects port and the real sandbox, runs the landing, and asserts on the committed store and the recorded effects.
2. **The Playthrough Store's interface.** Draft, commit, drop, queued outside writes, snapshot and replace, with subscriber notification counts.
3. **The Save Codec round trip.** Save, load, save gives today's bytes, including Listed Actions and sent actions.
4. **The mounted game view.** One smoke test for each landing mode and each Listed Action kind.

**Required cases**

- A Stop at each stage of a stat re-roll leaves the store equal to its state before the re-roll.
- A discard leaves the store equal to its state at send, plus any outside writes queued since.
- An outside write during an open draft applies after commit and after drop.
- The regen tick and the After the AI batch compose as today, at the same values.
- The settle and the Each Turn ticks see earlier writes in the same draft.
- A save, load and save of a current save and of a 3.9.0 save gives the same bytes as today.
- Each derived-read function matches the value today's render memo gives for the same state.

**Prior art**

- The landing tests with fake ports: the Turn Landing tests, the Script Landing tests, the Turn Replay stat re-roll tests and the Action List Runner tests with their fake port.
- The runner parity test, which compares two orders with fake adapters.
- The Save Codec tests and the save type-hash snapshot test.
- The mounted re-roll parity test, which becomes a smoke test.

Every test follows the `test-bar` skill.

## Out of Scope

- The live turn's order (sending, before-AI runs, plan, `runTurn`, commit) stays in the game view. That is the Live Turn candidate, a later effort with its own ADR.
- The scene-image module and the middle panel's props.
- One settings schema.
- Any change in what the player or a script sees, unless a later ruling names it.
- Any change to the save or world export shape.

## Further Notes

- Source: the architecture review of 2026-12-16 and its grill. The review found 81 `useState` calls in GameplayContext and 110 mounted GameViewer test files.
- Regen means the hourly stat regen tick and the starvation loss. Only the Turn Landing and the clock edit fire it.
- The Action List Runner guards while the AI runs. Any panel write that skips the Runner enters through the store's queue like any outside write.
- A script's `player.ask` or `confirm` can hold a draft open for a long time. Queued writes wait for it.
