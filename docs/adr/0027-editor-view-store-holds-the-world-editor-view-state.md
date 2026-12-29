# ADR-0027 — The Editor View Store holds the World Editor's view state

**Date:** 2026-12-29
**Extends:** ADR-0023

## Context

The World Editor kept its view state in React state in one large component. Any change, such as a selection or a focused field, ran the whole editor and every panel again.

ADR-0023 gave play state and game UI state each a slice store with per-value hooks. The editor has the same problem.

## Decision

The **Editor View Store** is a third store on the same slice-store module. It holds what the World Editor remembers. The world never holds these values. The device keeps three of them, which one always-mounted part writes back.

- **One per mounted editor.** No module-level store. Two editors share nothing.
- **One value per thing that changes alone.** Each tab's selection and folds have their own key, so one tab's change wakes no other reader.
- **Parts read through per-value hooks.** A hook returns the new key's value in the same render when its key changes.
- **Only shared state goes in.** State that one part reads stays in that part, such as the find bar's query and matches.
- **State set during render stays React state.** The opened world's id and the exit prompt are set while the editor renders, and a store write then would reach other readers mid-render.
- **A redraw test guards it.** It counts the runs of each part's own function on both layouts, with one row for each change.

## Consequences

- A change reaches only the parts that read its value.
- A part that reads the whole world still runs on every world change. A world store comes later.
- A new editor value needs a key, a default and a reader.

## Alternatives rejected

**Split the React state into several contexts.** Each context still runs every reader on any change to its value, and the editor root would still hold the state.

**Put the values in the Game View Store.** The editor opens outside a game, and the two lifetimes differ.
