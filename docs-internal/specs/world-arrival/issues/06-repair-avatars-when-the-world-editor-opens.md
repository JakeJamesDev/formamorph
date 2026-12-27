# 06: Repair Avatars When the World Editor Opens

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: the notice is new copy that authors read, and the user approves it. The spec settles when the repair runs.

**What to build:** a world with an entity that still picks an Avatar from this device's library is repaired when the World Editor opens it (spec: "The repair", Q4, Q7, D1, D2, D9). The Avatar goes into the world, and a short notice says so.

- [ ] The failing test comes first for the spec's Reproduce first item 7.
- [ ] Every library Avatar pick this device can read, and may use in this world, is placed in the world's Avatar store. Two entities with one Avatar share it.
- [ ] A pick this device cannot read stays as it is.
- [ ] The repair runs when nothing in the world is linked, and when the library items cannot be read.
- [ ] It runs once for each world loaded from storage. Reload after a save in another tab runs it again. Exit Without Saving does not, and shows no second notice.
- [ ] It keeps a change that library sync or the author makes while it reads files, and library sync keeps the repair.
- [ ] It does not mark a copy as a Local Replacement.
- [ ] A failed read leaves the world as it was, and the next opening tries again.
- [ ] With nothing to repair, there is no notice and the world does not show as changed.
- [ ] A repaired world shows as changed. Exit Without Saving discards a repair that is not saved. Autosave can save it, under its current rules.
- [ ] The user approved the notice wording, for one Avatar and for several, written from the Writing Guide, before the landing. All locales have it.
- [ ] A changelog fragment covers the repair.

Out of this ticket: embedded images and sounds, which a load already moves (D1), and Blueprint chips left by earlier updates.
