# ADR-0025 — Save actions are a Game Actions family, and a load decodes before it ends the play

**Date:** 2026-12-20
**Extends:** ADR-0023

**Amended 2026-12-27:** The end of the old play starts with the panel actions that wait, before any abort: an aborted Script Landing lets its hold go, which would run them. A save that waits at a load writes the state of its press. The port also holds the stops of the command preview, the narration reveal and read-aloud.

**Amended 2026-12-31:** The last step after a load, behind the rebase of the change dots, gives the turns of an older save their character ids. It needs the settled cast. From the replace until that step ends, the view value `idsPending` holds back the background passes, a new turn, a re-roll and a story edit, because each would read a turn without its ids.

## Context

ADR-0023 left the save and load calls in GameplayContext. The game view called the load from four places: the dev fixture, the cold load, the menu load and the cross-world load. Each built ten positional arguments and ran its own subset of the resets. Four effects keyed on the save-load counter ran the steps after a load, in render order.

Two failures followed from the order.

- The menu load reset the background passes, the scene image and the opening session before it read the save. A failed load left the old game running without them.
- The cross-world load swapped the open world before it decoded the save. A failed decode left the new world under the old play.

## Decision

**Save actions** are a sixth Game Actions family. They own load, the menu save and the autosave. GameplayContext no longer holds those calls.

- **One load for every path.** The interface is a save id and an optional target world id. The action reads every world value itself.
- **Decode first.** The load reads and decodes the save against the target world before it changes anything.
- **Replace, then end, in one block.** On success, with no wait between the steps, the load builds the loaded state, replaces the store, ends the old play, and swaps the world when the target differs. The replace comes first because it drops the open draft and its queue (ADR-0023). Ending a stat re-roll first would flush that queue into the old state, and the slices a load keeps would carry it into the loaded game.
- **A cross-world decode places every entity.** The target world is not open yet, so it has no In-Play World. Every other value comes from the target world. The cast re-place after the swap applies that world's gates.
- **Steps after the load are steps of the action.** It waits until the render carrying the loaded persona has refreshed the play context, then runs the settle, the Avatar seed and the cast re-place, and rebases the change dots last. The load returns once the save is applied; these steps run after it returns, so a caller never waits on a render.
- **A load stops if the game unmounts** during its awaits. It never swaps the world of a game the player has left.
- **The port holds effects only:** toasts and log lines, the world swap, the persona wait, the dots rebase, the cast placement and the pass and scene image cancels. It also carries two reads that live outside the stores: the settings getter and the mounted check. Storage is real IndexedDB, which tests replace with fake-indexeddb.

## Consequences

- A failed load leaves the current game and world exactly as they were.
- Every load starts with no change dots.
- React 19 commits the world swap and the store writes in one render, so the block needs no `flushSync`.
- A test loads a save without mounting the game view, over real stores and a recording port.
- A fix to the load reaches all four paths.
- The cross-world load reads and migrates the target world before the decode. A failed read is a failed load.

## Alternatives rejected

**End the old play before the read.** A failed load would leave the old game idle. The read and decode are the only awaits, so ending after them costs nothing.

**End the old play, then replace the store.** It lets a dropped re-roll draft run its queued writes into the old state. Those writes then reach the loaded game through the slices a load keeps.

**Keep today's split.** Stopping the background writers first and the rest after success is the order that broke the failed load.

**Widen GameplayContext's load call.** Tests would still need a mount, and the steps after the load would stay effects.

**Add load to the turn actions.** A load ends a turn but is not one. Turn actions would grow a lifecycle job they do not share.
