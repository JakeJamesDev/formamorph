# ADR-0023 — The Playthrough Store holds play state, and landings commit a draft

**Date:** 2026-12-16
**Extends:** ADR-0019, ADR-0020, ADR-0021, ADR-0022

## Context

ADRs 0019 to 0022 moved the landing order out of the game view into four modules, each with an effects port. Each one named "pure landing" as the best test surface and deferred it. The reason was that state lands through React setters.

- Derived values such as the trait state and the gated world are computed in render. A landing that writes must wait for a render before its next step can read.
- The view keeps a second copy of the state in refs, and port adapters write a ref and a setter as a pair.
- The ports are wide (about 22 to 65 members). Most members are state reads and writes, and several repeat across ports under different names.
- Put-back after a Stop or a discard, and restore for each Listed Action kind, are hand-kept field lists.

## Decision

The **Playthrough Store** is one module outside React. It holds one playthrough's runtime state as named slices. GameplayContext is a React view of it.

- **Scope.** Every field a save records, plus the unsaved state the landings touch. UI state stays in React.
- **One per mounted game.** Tests and the Test Bench make their own. No module-level store.
- **Draft landings.** Each unit that a Stop puts back opens a draft: each run between turns, each Before the AI run, the Turn Landing, and the whole stat re-roll. Steps read and write the draft. Commit applies it once. A Stop or a failure drops it.
- **Outside writes wait.** A write to the store while a draft is open applies right after the draft commits or drops.
- **Derived reads are pure.** The trait state, the gated world, live items, script memories and met entities are functions of the store state and the authored world. No landing waits for a render.
- **Ports hold effects only.** Each landing takes the store or a draft, plus a port with effects outside the playthrough: AI requests, read-aloud, toasts, reveal timing, scene images, player prompts.
- **Snapshots replace put-back.** The Running Turn takes a snapshot at send; a discard replaces the store from it. A Listed Action's state is a snapshot.
- **The Save Codec reads and writes the store whole.** The saved bytes do not change.

## Consequences

- A test lands a run, a turn or a re-roll with a store, a recording port and the real sandbox, and asserts on the committed store.
- A Stop needs no put-back order. Dropping the draft is the put-back.
- A script's `player.ask` can hold a draft open for a long time. Outside writes wait for it.
- Behavior stays as it was. The After the AI batch still reads stats from before the regen tick, and its writes compose with the tick.
- One mounted smoke test stays for each landing mode and each Listed Action kind.

## Alternatives rejected

**Keep the setters; land onto the latest state through updaters.** This was the ADR-0019 to 0021 approach. It needs render waits between steps, ref mirrors and hand-kept put-back lists, and only mounted tests reach it.

**Return a patch list from each landing.** Steps that read their own writes would need a local merge, which is a draft by another name.

**A draft for the whole Running Turn.** Panels would show no script writes until the turn lands. That is a visible change.

**Replay the draft onto the latest state at commit.** Outside writes would show at once, but reads inside the draft could be stale, and a race could change the result.

**A store library.** A hand-rolled store over `useSyncExternalStore` is about a hundred lines and fits the save codec's slices. A library adds a dependency for no gain here.
