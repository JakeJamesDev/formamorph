# 06: Repair Avatars When the World Editor Opens

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: medium
Model rationale: Judgment: the notice is new copy that authors read, and the user approves it. The spec settles when the repair runs.

**What to build:** a world with an entity that still picks an Avatar from this device's library is repaired when the World Editor opens it (spec: "The repair", Q4, Q7, D1, D2, D9). The Avatar goes into the world, and a short notice says so.

- [x] The failing test comes first for the spec's Reproduce first item 7. `useLibraryLinking.repair.test.tsx` ran before the repair existed: 11 of 13 failed, with the picks still `library`.
- [x] Every library Avatar pick this device can read, and may use in this world, is placed in the world's Avatar store. Two entities with one Avatar share it. `repair.test.ts` "stores one Avatar for the two entities that pick it"; `useLibraryLinking.repair.test.tsx` "handles an Avatar saved from a Supporter Copy of %s".
- [x] A pick this device cannot read stays as it is. `repair.test.ts` "repairs beside a pick this device cannot read, which stays".
- [x] The repair runs when nothing in the world is linked, and when the library items cannot be read. `useLibraryLinking.repair.test.tsx` "places a library Avatar in a world where nothing is linked", "runs when the library items cannot be read".
- [x] It runs once for each world loaded from storage. Reload after a save in another tab runs it again. Exit Without Saving does not, and shows no second notice. `useLibraryLinking.repair.test.tsx` "runs once for each load, across openings"; `GameDataContext.savedElsewhere.test.tsx` "stays through a rollback, and a Reload or another world starts a new one"; `WorldEditor.libraryAvatars.test.tsx` for Exit Without Saving.
- [x] It keeps a change that library sync or the author makes while it reads files, and library sync keeps the repair. `useLibraryLinking.repair.test.tsx` "keeps what the author changes while it reads" and the three "beside library sync" tests, one for each order.
- [x] It does not mark a copy as a Local Replacement. `useLibraryLinking.repair.test.tsx` "runs when the library items cannot be read", "lands while sync reads".
- [x] A failed read leaves the world as it was, and the next opening tries again. `useLibraryLinking.repair.test.tsx` "leaves the world as it was when a read fails"; `repair.test.ts` "fails when the library holds an Avatar whose file it cannot read".
- [x] With nothing to repair, there is no notice and the world does not show as changed. `WorldEditor.libraryAvatars.test.tsx` "leaves a world it cannot repair unchanged, with no notice".
- [x] A repaired world shows as changed. Exit Without Saving discards a repair that is not saved. Autosave can save it, under its current rules. `WorldEditor.libraryAvatars.test.tsx` "shows the repaired world as changed", "lets autosave store the repair".
- [x] The user approved the notice wording, for one Avatar and for several, written from the Writing Guide, before the landing. All locales have it. The user picked the wording in this session's question dialog on 2026-12-27. en, de, es and ru have it.
- [x] A changelog fragment covers the repair. `docs-internal/changelog.d/world-arrival-06.md`.

Out of this ticket: embedded images and sounds, which a load already moves (D1), and Blueprint chips left by earlier updates.

## Landed

`GameDataContext` gives each load of a world a new `worldLoad` object, and Exit Without Saving keeps it. The repair runs once for each one. The review found two gaps, both fixed. A repair that ended just as a Reload arrived could write the old entities over the reloaded world. An Avatar file the library could not hash counted as a finished repair, with no message.

**Not verified**

- No run in the app. Tests cover the repair, the notice and the World Editor.
- No native speaker has read the German, Spanish and Russian notice.

**For you**

- Library sync has the same gap at a Reload: a sync that ends just as the reloaded world arrives can write the old copies over it. `isLoadPending` can guard it too.
- Add and Update do not check whether the Avatar itself was saved from another world's Supporter Copy. The repair does.
- One library Avatar whose file cannot be read stops the repair of the world's other Avatars, with the "Could not read your Avatar library." message at each load.
