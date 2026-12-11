# 03: Runtime Item Edit

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Opus at high: it adds an Action List kind to the save shape and changes the undo snapshots.

## What to build

The player can fix a runtime item from its popup (spec Q4–Q11, Q16, C3, C4, and Modules "Item popup" and "Action List").

- A runtime item's popup gets an edit pencil wherever it opens: carried, equipped, on the ground, and on another owner. Authored items get no pencil.
- The form edits the description and the slot. The slot picker has a None choice. There is no name field.
- The slot field is locked while any instance is equipped. The tip names who wears it.
- An edit changes the whole item, so every instance shows it.
- The pencil follows the panel's disabled gate: it is disabled, not hidden, while a turn runs or a past page shows.
- The equipped popup on another owner (`EntityEquipped`) shows a runtime item's real name and description. Its edits reach the same Action List channel as the Inventory tab's popup.
- A new never-told Action List kind, edit. Its snapshot is the state before the entry. It collapses only into the newest entry when that entry is an edit of the same item. An edit back to the original values removes its entry.
- A `saveTypeDecisions` entry (additive) and an updated save-type snapshot.
- The describer never overwrites an edited description. A description cleared to empty can be filled again.

## Acceptance criteria

- [ ] GamePanels harness tests: the pencil shows only for runtime items, and has no name field; description and slot edits change every instance; the lock and its tip show while equipped; the pencil is disabled while a turn runs.
- [ ] The popup on another owner shows a runtime item's name, description and pencil.
- [ ] Action List tests: the edit kind is never told. Edit X, equip Y, edit X gives two entries, and Undo of the second keeps the first edit. A no-op edit leaves no entry. The entry survives a save round trip.
- [ ] Changelog fragment. The copy follows the Writing Guide.

For you: open a runtime item's popup in play, edit it, undo it in the tray, and check that it reads well.
