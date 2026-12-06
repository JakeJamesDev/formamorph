# 05: Give Save Copies The Save Form

Status: ready-for-agent
Blocked by: 03, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save shape and a migration on every snapshot of every load. A rebuilt snapshot or a made-up routine passes the gates when no fixture holds the old copy.

## What to build

A character copy inside a save loads in the current form (Q16). A save function in the migration module runs the entity entry without the routine step on each copy.

- The copies are bound to a world: a runtime character, a Library character picked at Enter World, or a follower taken from a world entity. The lone routine step would invent a kind for one, so it does not run.
- The function keeps the reference when nothing changes. A snapshot that needs no migration is returned as it is, so a load does not rebuild every stored turn.
- The save load runs the dictionary entry from ticket 06 on the Library books inside a save (Q26). It keeps the reference when nothing changes.

Ticket 01 found the fault this fixes. A save from 2.2.2 to 2.15.2 can hold a Library character copy and a Library book whose carried placeholders are in the old string form. Play reads them as empty text. The entry's placeholder conversion repairs the copy; the dictionary entry repairs the book. Ticket 01's Landed section has the probes.

> ⚠️ **Export-shape reminder.** An old save that is loaded and saved again now writes its character copies in the current form. The save's stamped format is computed from the entities inside it, so it can rise on that write. Say so in the landing message and in the Landed section.

## Acceptance criteria

- [ ] The save load calls the save function and imports no single entity step.
- [ ] A snapshot whose copies are current comes back as the same object; the test fails when a step spreads without need.
- [ ] A follower copy with several locations and no kind keeps its locations and gets no routine.
- [ ] A copy with old trait rows and old stat toggles migrates as it does today; the existing save migration tests pass unedited.
- [ ] A test loads an old-shape save, takes the format the save stamp would get on the next write, and records it. The Landed section states the before and after values.
- [ ] The Landed section carries the export-shape reminder.
- [ ] A 2.15-shaped save with a Library character copy and a Library book, each with string-form carried placeholders, loads with both converted; text that uses the placeholder resolves to a value in a sandbox or prompt read. The test fails when either conversion is removed.
- [ ] A save whose books are current returns the same book objects.
- [ ] A changelog fragment under Fixed states the fix for a player with an old save.

For you: load a save from 3.4 to 3.6 that has a follower, and check the follower is where it was and the save still loads after you save it again.
