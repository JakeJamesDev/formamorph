# ADR-0027 — Two stores hold the World Editor's view state and the authored world

**Date:** 2026-12-29
**Extends:** ADR-0023

## Context

The World Editor kept its view state in React state in one large component. Any change, such as a selection or a focused field, ran the whole editor and every panel again.

ADR-0023 gave play state and game UI state each a slice store with per-value hooks. The editor has the same problem.

The authored world had it too. One context value held every world list, so a letter typed in one entity ran every reader of any list.

## Decision

The **Editor View Store** is a third store on the same slice-store module. It holds what the World Editor remembers. The world never holds these values. The device keeps three of them, which one always-mounted part writes back.

- **One per mounted editor.** No module-level store. Two editors share nothing.
- **One value per thing that changes alone.** Each tab's selection and folds have their own key, so one tab's change wakes no other reader.
- **Parts read through per-value hooks.** A hook returns the new key's value in the same render when its key changes.
- **Only shared state goes in.** State that one part reads stays in that part, such as the find bar's query and matches.
- **State set during render stays React state.** The opened world's id and the exit prompt are set while the editor renders, and a store write then would reach other readers mid-render.
- **The authored world is the fourth store.** See the next section.
- **A redraw test guards both.** It counts the runs of each part's own function on both layouts, with one row for each change.

### The Authored World Store

The **Authored World Store** holds the overview and each world list, one value each. The world's provider makes it and stays its owner.

- **The store is the only copy.** Its setters replace the React state setters. A write applies at once and schedules its readers in the same batch, so one edit is one commit.
- **The provider reads it as one snapshot.** The whole-world hook keeps its shape, and the game still uses it.
- **Undo, save, load and the dirty check read the last commit.** The recorder compares committed values. A call that pairs the lists with the world's id, its load or its saved copy never reads one world's lists with the other's id.
- **An editor action reads the lists from the store when it runs.** It sees a write from the same event.
- **The provider derives shared values once.** Examples are the full placeholder list and the play stats. Each has its own context and keeps its identity while it is equal. No effect publishes one.
- **A library editor hides it.** The per-value hooks find no world there, as the whole-world hook does.

## Consequences

- A change reaches only the parts that read its value.
- A part that reads the whole world still runs on every world change. It moves to the per-value hooks as a whole.
- A shared hook moves for all its callers at once. A part that has not moved can thus read both ways, and both give the same commit.
- A new editor value needs a key, a default and a reader. A new world list needs a key and a default in the store.

## Alternatives rejected

**Split the React state into several contexts.** Each context still runs every reader on any change to its value, and the editor root would still hold the state.

**Put the values in the Game View Store.** The editor opens outside a game, and the two lifetimes differ.

**Keep the lists in React state and publish a copy to a store after each commit.** Every edit would draw twice, and a part could show old and new values together.
