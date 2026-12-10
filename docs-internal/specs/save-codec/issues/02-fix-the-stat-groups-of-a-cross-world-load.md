# 02: Fix The Stat Groups Of A Cross-World Load

Status: wontfix
Status note: No fault on the player path (Q26). Every game view load passes played entities, so the binding refresh never reads the world's stat groups.
Base: d56a5b369
Status note: Starts after Catalog Move ticket 22 lands; that ticket owns the contexts folder.
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a bug fix with no reproduction yet. The fault is read from source: the load reads the stat groups of the render before the world changed (spec, Q17, Q25).

## What to build

A player who loads a save of another world from the game menu gets stat bindings re-read against that world's stat groups. Today the load reads the groups of the world that was open before.

- The provider's load takes the target world's stat groups as one more optional parameter, after the present ones. Without it, the load reads the groups it reads today (Q20, Q25).
- The game view's load of another world's save passes the groups of the world it just loaded.
- The fix starts with a test that reproduces the fault and is red. If the test shows no fault, stop and report it to the spec session.
- Ticket 01 edits the same load. The two tickets share no new function or type.

## Acceptance criteria

- [ ] A test loads a save across two worlds with different stat groups and reads which groups the stat bindings used. It was red before the fix and reads the target world's groups after.
- [ ] A load in the same world gives the same result as before the ticket.
- [ ] The mounted tests that call the provider's load pass unedited.
- [ ] A changelog fragment names the fix.
