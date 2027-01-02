# ADR-0023 — The Playthrough Store holds play state, and landings write it directly

**Date:** 2026-12-16
**Extends:** ADR-0019, ADR-0020, ADR-0021, ADR-0022

**Amended 2026-12-20:** The save and load calls left GameplayContext for the save actions family. See [ADR-0025](0025-save-actions-decode-before-they-end-the-play.md).

**Amended 2026-12-22:** The opening redraw that the send's port hands over comes from the New Game Actions family, not from the view. See [ADR-0026](0026-new-game-actions-build-the-whole-start-then-replace-once.md).

**Amended 2026-12-22:** A send with queued Skills opens its turn and lands them first. It then reads the stores, so its requests and landings see what the Skills changed.

## Context

ADRs 0019 to 0022 moved the landing order out of the game view into four modules, each with an effects port. Each one named "pure landing" as the best test surface and deferred it. The reason was that state lands through React setters.

- Derived values such as the trait state and the gated world are computed in render. A landing that writes must wait for a render before its next step can read.
- The view keeps a second copy of the state in refs, and port adapters write a ref and a setter as a pair.
- The ports are wide (about 22 to 65 members). Most members are state reads and writes, and several repeat across ports under different names.
- Put-back after a Stop or a discard, and restore for each Listed Action kind, are hand-kept field lists.

## Decision

The **Playthrough Store** is one module outside React. It holds one playthrough's runtime state as named slices. GameplayContext holds only UI state and the save and load calls. Three values that are not pure over slices keep one owner each in a small context: the library persona, the stat deltas and read-aloud playback.

- **Scope.** Every field a save records, the per-save values included (the Action List, sent actions, memory pins, scene images and the like). Also the unsaved state the landings touch: bar deltas, held writes, the trait cascade, the Effect time, the context memory ids, the runtime character ids and the early Go. UI state stays in React.
- **One per mounted game.** Tests and the Test Bench make their own. No module-level store.
- **Writes apply at once.** A step reads an earlier step's write with no render between them.
- **Three draft rules.**
  - The whole stat re-roll holds one draft. A Stop, a failure or an abandon drops it.
  - Each run's land step uses one short draft with no await inside it. Nested, detached and parallel runs each land through their own, onto the latest state.
  - The live Turn Landing opens no draft. It writes the store step by step.
- **Outside writes wait only on slices the stat re-roll wrote.** Those apply right after its draft commits or drops; a write to any other slice applies at once (Q31). A loaded save drops the open draft and its queue; it never waits.
- **Panels read the store through per-value hooks.** Each hook re-renders its reader on the slices it reads and the page on show, never on the rest. The game view keeps no ref copy of a slice.
- **Derived reads are pure.** The trait state, the gated world, live items, script memories and met entities are functions of the store state, the authored world and a named play context: the persona and library, the Drawn Opening, the calendar, the turn's latest Options, weather and clock, the verbatim-turns setting and the translator. No landing waits for a render.
- **Ports hold effects only.** Each landing takes the store or a draft, plus a port with effects outside the playthrough: AI requests, read-aloud, toasts, reveal timing, scene image requests, player prompts. A landing's play inputs hold no view helper over render state: where the cast stands comes from the derived reads, and the player's move, the follower book and the Inventory pass are store modules. The view binds the Inventory pass to the landing target and its effects. A landing, the send and Stop take run control from the run-control holder, one for each mounted game: the turn count, the held and enabled choices, the abort controllers, the running turn and the player's turn in flight. A send reads the stores when it starts and keeps those values, with its settings, for every request and landing of its turn. A run that a switch fires mid-turn reads the live values. The Action List Runner's port reads and writes the list in the store when it runs. The Turn Replay port reads the stores and the play context when it runs: the cast, location, clock, history and page states, and a stat re-roll's draft while it is open. A stat re-roll takes its page snapshot once its draft commits. One port still holds reads. The send's port hands over the start settings, the opening weather flag, the Tool script source, the saved game state and the opening redraw from the view.
- **Put-back by record.** The Running Turn records each slice's value from before its runs first wrote it, and a discard puts back only those. A Listed Action keeps today's snapshot shape, a named projection of the store; undo restores it and keeps the named kept slices.
- **The Save Codec reads and writes the store whole.** Snapshots loaded from a save are written back as loaded. The saved bytes do not change.

## Consequences

- A test lands a run, a turn or a re-roll with a store, a recording port and the real sandbox, and asserts on the store.
- A Stop of the stat re-roll needs no put-back order. Dropping the draft is the put-back.
- A script's `player.ask` in a stat re-roll can hold its draft open for a long time. Outside writes to the slices it wrote wait for it.
- The After the AI batch is assembled from the stats before the regen tick and folds the tick in itself. The landing must keep that base, or regen applies twice.
- One visible change: during a stat re-roll the panels keep the state from before the re-roll until it commits.
- One mounted smoke test stays for each landing mode and each Listed Action kind.

## Alternatives rejected

**Keep the setters; land onto the latest state through updaters.** This was the ADR-0019 to 0021 approach. It needs render waits between steps, ref mirrors and hand-kept put-back lists, and only mounted tests reach it.

**Return a patch list from each landing.** Steps that read their own writes would need a local merge, which is a draft by another name.

**A draft for the whole Running Turn.** Panels would show no script writes until the turn lands. That is a visible change.

**A draft for the live Turn Landing.** A Stop never drops the live landing, so the draft puts nothing back. A script that waits on the player would hide stat changes, regen and the clock until it answers.

**One draft for each run, one draft at a time.** Detached and parallel runs outlive their parent, so they would wait on each other or deadlock.

**Discard by replacing the store from a snapshot at send.** It would erase what the player and background passes wrote during narration.

**A store library.** A hand-rolled store with a `setState` bridge for its hooks is about a hundred lines and fits the save codec's slices. A library adds a dependency for no gain here.

## Amendment: UI state moves to the Game View Store (2026-12-17)

The render counts of the game-view-renders spec showed that UI state in one GameplayContext value re-renders every reader on each keystroke and each read-aloud frame. UI state now has its own slice store.

- **"GameplayContext holds only UI state and the save and load calls"** becomes: it holds only the save and load calls, the restore-failure call and the log's end ref. Each call keeps one identity for the game's life and reads its inputs when it runs. The value is stable across every write.
- **"UI state stays in React"** becomes: UI state is in the **Game View Store**, a second store built on the same slice-store module. One exists for each mounted game; tests and the Test Bench make their own. Readers use per-value hooks, and an optional hook returns nothing outside a game. The store holds no save data and no playthrough state.
- **The read-aloud line stands, and the code now matches it.** Playback keeps one owner, the engine, in a small context that exposes stable calls only. Its position, duration, paused and ended flags, active sentence and sentence texts are Game View Store fields.
- **"Never on the rest" holds** after the slice hook fix: a reader renders once on a write to its slice and never on another.

**Amended 2026-12-28:** The Options, the weather and the clock in a send's reads follow its scripts. A later request, gate or run of the turn reads the latest values.

**Amended 2026-12-28:** The names in a send's reads follow its scripts. Before the AI and each On Call landing can rename an entity or a place, so the turn reads both names again after them. The Running Turn keeps the names at send beside the current ones, because the history and the player's message still hold the old ones. Who is in the scene stays as the send found it. A discard puts the old names back on screen.
