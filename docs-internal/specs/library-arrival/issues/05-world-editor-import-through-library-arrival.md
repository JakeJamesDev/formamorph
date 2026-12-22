# 05: World Editor Import Through Library Arrival

Status: ready-for-human
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: 02 settles the concurrency, 03 builds the question, and the text below is approved. The spec fixes the order of the steps.

**What to build:** a World Editor import with the link on uses Library Arrival (spec: Q5, Q6, Q11, and the World Editor lines under Callers). The world's copy links to the item the library holds, or to a new item that follows the listing the file names.

- [x] The failing test comes first for spec problem 3 (a second, unlinked item). *Red first: `links to the item the library holds instead of making a second one` (`useLibraryLinking.arrival.test.tsx`).*
- [x] A file that names a listing the library does not hold becomes an item that follows that listing. It is not shown as the player's own work. *Test `follows the listing a new file names`.*
- [x] A file with the same content links to the held item and asks nothing. This includes a card whose portrait is generated art. *Tests for held content and for a generated-art card.*
- [x] A file that differs asks first, also when the held copy has no edits. Yes replaces the library item and links the world's copy to it. *Tests for the unedited item, Yes and Cancel.*
- [x] When the item is the player's own and this world already holds a linked copy, the question adds the extra line. *Own item shows the line and updates the copy; another author's does neither.*
- [x] The library is written only after Connect World References is confirmed. Cancel at the question or at that step leaves the library, the Avatar library and the world as they were. *Connection step tests (link on and off) and the Avatar test.*
- [x] If the library item changes while a dialog is open, the app asks again. *Tests with a change at the question and at the step.*
- [x] The world's copy holds the content as stored, with the fields a card cannot carry. *Test `keeps the fields a card cannot carry`.*
- [x] The import dialog shows the existing explanation for another author's item when the file names a listing that is not the player's own. Its size does not change between choices. *Test for the explanation; `LinkExplanation` holds the longest text's space.*
- [x] An import with the link off works as before. *Test `leaves the library alone with the link off`.*
- [x] A frame of the question with the extra line: `.scratch/frames/editor-replace-question.png`, dark theme, 1280 wide. *Taken through a temporary Playwright spec.*
- [x] A changelog fragment covers the duplicate. *`library-arrival-05.md`.*

**Approved text** (use it exactly; the title, the edited body and the buttons come from 03):

| Where | Text |
|---|---|
| Held copy without changes | “{{name}}” is already in your library with different content. This file replaces it there. |
| Extra line, the player's own item | The linked copy in this world changes too, and its unsaved edits are lost. |

## Landed

The import judges through Library Arrival in `useLibraryLinking`. Order: question, Connect World References, store.

- Every file import hides Back. The import always adds its own copy (spec session rulings).
- The question waits `NEXT_ASK_MS`, because Replace opens partly over the Add button.
- Two review agents ran (standards and spec).

**Not verified**

- Nothing.

**For you**

- The question in the editor: `.scratch/library-arrival-05/frames/editor-replace-question.png`.
