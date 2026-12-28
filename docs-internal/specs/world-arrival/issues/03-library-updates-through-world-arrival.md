# 03: Library Updates Through World Arrival

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: Named risk, concurrency: library sync and Check for Updates write to an open world after file reads, from a world they read before. The new chip notice also needs wording the user approves.

**What to build:** library sync, Check for Updates and World Doctor's Replace give a copy the same placement and cleaning as Add from Library (spec: the Update arrival, "Order inside an Add or Update", and those three callers). Replace now places the Avatar. All three remove Blueprint chips that do not belong in the text, and say so.

**Shared pieces this ticket owns:** the Update arrival, and the chip notice text that fits every path.

- [x] The failing tests come first for the spec's Reproduce first items 3 and 4, and for one synced copy that clears another entity's unreadable Avatar pick. If one does not reproduce, the ticket records it and drops that fix. All three reproduced on the old code: the Replace and Check for Updates probes failed, and 7 of the first 11 library sync tests.
- [x] Replace places the picked item's Avatar, images and sound. The world keeps the copy's folder, places, Skill list and Body pick. `useTestBench.replace.test.tsx`, "places the item's files and keeps what the world owns on the copy".
- [x] All three paths remove chips that name one of the world's Blueprints from the entity's own text. Chips in copy values and in the entity's own trait text stay. Chip tests in `useLibraryLinking.sync.test.tsx` (sync and Check for Updates) and `useTestBench.replace.test.tsx`; the chip kinds in the `update.test.ts` table.
- [x] The count includes chips lost in binding. One action or one sync pass shows at most one chip notice. `update.test.ts`, "counts a chip that binding drops with the chips it scrubs"; one notice asserted for each of the three paths.
- [x] When the author owns the library item, the next world save writes the cleaned text back once, and the save after it writes nothing (D6). `useLibraryLinking.sync.test.tsx`, "lets the next world save clean the owned library item once".
- [x] An Update changes only its own copy. Another entity's unreadable Avatar pick stays. `useLibraryLinking.sync.test.tsx`, "changes no Avatar pick on an entity it does not update".
- [x] Library sync and the open-world branch of Check for Updates read the world again after Load. An edit made while files load stays. Edit-during-Load tests in `useLibraryLinking.sync.test.tsx` and `componentUpdateRun.test.ts`. Later passes keep the edit too.
- [x] Two copies of one item in the open world both keep their update and share one new placeholder. `useLibraryLinking.sync.test.tsx`, one test for sync and one for Check for Updates.
- [x] Library sync does not mark a copy as a Local Replacement. Same file, asserted on both copies in the two-copies test.
- [x] A failed read leaves the world as it was and shows the current error message. Read-failure tests for sync, Check for Updates and Replace.
- [x] Supporter content checks still run first in each caller. Read in the diff: no check changed. `componentUpdateRun.ts` filters rows before Load, and the pickers block before a pick.
- [x] The placement steps these callers held are gone, and the table covers every content kind for the Update arrival. `applyLibraryUpdate`, `syncWorldContent`, `embedLibraryPicks` and the Replace branch are deleted. `update.test.ts` runs over `CONTENT_KINDS`.
- [x] The user approved the notice wording, written from the Writing Guide, before the landing. All locales have it. Approved 2026-12-27, all four locales.
- [x] Help pages that describe Blueprint chips or library updates match the new behavior. `docs/LinkedContent.md`, `docs/World-Editor-Placeholders.md` and the Linked Content help topic.
- [x] A changelog fragment covers Replace, the chips and the Avatar picks. `docs-internal/changelog.d/world-arrival-03.md`.

Out of this ticket: chips that an earlier sync or Replace already left in a world, and leftover library Avatar picks (06).

## Landed

Library sync compares a copy with how it looked when a pass first wanted to update it from its current revision. The review found that a second pass overwrote an edit the first pass had skipped. The baseline ends when an update or a world save moves the copy's revision.

**Not verified**

- No run in the app. Tests cover the three callers; no screen changed.
- No native speaker has read the German, Spanish and Russian notice.

**For you**

- Replace with an item from another world can leave an entity with no Start. An Update takes the item's Routine, and places with no connection here are left out (Q30, Q33). The code before this ticket did the same.
- An edit made before the pass starts is still overwritten when the library item is newer. The code before this ticket did the same.
