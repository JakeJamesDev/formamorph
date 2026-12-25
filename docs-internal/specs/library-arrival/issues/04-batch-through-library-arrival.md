# 04: Batch Through Library Arrival

Status: done
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk, and the player text below is approved. The existing import summary and its tests are the example.

**What to build:** importing several files on the Main Menu uses Library Arrival, and the summary tells the truth (spec: Q2, Q7, Q8, Q11, Q12, D1, D3, D7). The batch decision moves out of the main menu view into a function that tests can call. This ticket deletes the old store function.

- [x] The failing test comes first for spec problems 1 (a kept file counts as imported) and 4 (an own unpublished item is duplicated). *Red first in `batchArrival.test.ts` against the old store calls.*
- [x] The imported count holds only files that were stored. Files with the same content have their own count and are not a warning. *`importFiles.test.ts`; preview read "2 already in your library." as a success.*
- [x] A copy with changes, and the player's own item, stay. The summary names the file and gives the reason. The batch checks `owned` before `fromFile`, because an own item can also read as from a file. *Table rows for edited, own unpublished and own published copies.*
- [x] An unedited copy is replaced and keeps the fields a card cannot carry, and Check for Updates offers the change to linked worlds. *Tests for the new revision and the card fields.*
- [x] Version 2 of a file pack replaces version 1 when nothing was edited in between. After an editor save, that copy is kept. *Test `replaces a pack with its next version`.*
- [x] Two files for one listing in one batch: the first is stored, the second is kept back and named. When their content is the same, the second counts as already in the library. *Repeat tests; preview showed both outcomes.*
- [x] A credits-only difference updates an unedited copy's credits. It leaves an edited copy alone and counts the file as already in the library. *The `counts a credits change` cases.*
- [x] The batch reads whether a portrait is generated art before it resizes any picture, as the single-file path does since 01. A test covers a card without a portrait that is imported again with a smaller picture size. *Test `reads a card without a portrait as the same`; it fails when the art is read after the resize.*
- [x] One file that fails does not stop the others. A kept or skipped file leaves no Avatar behind. *Preview: one bad file among two cards. Test `adds no Avatar for a copy it keeps`.*
- [x] A SillyTavern card and its lorebook import as before. *Preview: two cards imported with their two lorebooks.*
- [x] The old store function is gone, and nothing outside the module stores an arriving entity or dictionary that names a listing. *Checked on main after 05 landed: the other library writes are editor saves, copies, SillyTavern personas and content embedded in a world. None names a listing.*
- [x] A changelog fragment covers the summary and the pack update. *`library-arrival-04.md`.*

**Approved text** (use it exactly, in the shared import strings):

| Where | Text |
|---|---|
| Copy with changes, or the player's own item | Your library copy has changes. Import this file alone to replace it. |
| Second file for one listing | This import already added another version of it. |
| Copy this app cannot read | Your library copy needs a newer version of Formamorph. |
| Same content | {{count}} already in your library. |

## Landed

- The batch decision is `startBatchArrival` in `src/lib/batchArrival.ts`. `saveDownloadToLibrary` and the hook's `storeFile` are gone.
- A batch now judges every file, with or without a listing, so a library id match follows the same rules.
- A credits write counts as this run's write: a later file for that item changes no credits.
- With two or more skips and nothing stored, "Imported 0 entities (2 skipped)." stays before the "already" line. (Spec session ruling.)
- `docs/LinkedContent.md` now describes the batch.
- Two review agents ran (standards and spec).

**Not verified**

- Nothing.

**For you**

- Nothing.
