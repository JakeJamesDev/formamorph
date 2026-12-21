# 04: Batch Through Library Arrival

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk, and the player text below is approved. The existing import summary and its tests are the example.

**What to build:** importing several files on the Main Menu uses Library Arrival, and the summary tells the truth (spec: Q2, Q7, Q8, Q11, Q12, D1, D3, D7). The batch decision moves out of the main menu view into a function that tests can call. This ticket deletes the old store function.

- [ ] The failing test comes first for spec problems 1 (a kept file counts as imported) and 4 (an own unpublished item is duplicated).
- [ ] The imported count holds only files that were stored. Files with the same content have their own count and are not a warning.
- [ ] A copy with changes, and the player's own item, stay. The summary names the file and gives the reason.
- [ ] An unedited copy is replaced and keeps the fields a card cannot carry, and Check for Updates offers the change to linked worlds.
- [ ] Version 2 of a file pack replaces version 1 when nothing was edited in between. After an editor save, that copy is kept.
- [ ] Two files for one listing in one batch: the first is stored, the second is kept back and named. When their content is the same, the second counts as already in the library.
- [ ] A credits-only difference updates an unedited copy's credits. It leaves an edited copy alone and counts the file as already in the library.
- [ ] The batch reads whether a portrait is generated art before it resizes any picture, as the single-file path does since 01. A test covers a card without a portrait that is imported again with a smaller picture size.
- [ ] One file that fails does not stop the others. A kept or skipped file leaves no Avatar behind.
- [ ] A SillyTavern card and its lorebook import as before.
- [ ] The old store function is gone, and nothing outside the module stores an arriving entity or dictionary that names a listing.
- [ ] A changelog fragment covers the summary and the pack update.

**Approved text** (use it exactly, in the shared import strings):

| Where | Text |
|---|---|
| Copy with changes, or the player's own item | Your library copy has changes. Import this file alone to replace it. |
| Second file for one listing | This import already added another version of it. |
| Copy this app cannot read | Your library copy needs a newer version of Formamorph. |
| Same content | {{count}} already in your library. |
