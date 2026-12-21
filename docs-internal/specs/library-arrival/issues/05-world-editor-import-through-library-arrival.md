# 05: World Editor Import Through Library Arrival

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: 02 settles the concurrency, 03 builds the question, and the text below is approved. The spec fixes the order of the steps.

**What to build:** a World Editor import with the link on uses Library Arrival (spec: Q5, Q6, Q11, and the World Editor lines under Callers). The world's copy links to the item the library holds, or to a new item that follows the listing the file names.

- [ ] The failing test comes first for spec problem 3 (a second, unlinked item).
- [ ] A file that names a listing the library does not hold becomes an item that follows that listing. It is not shown as the player's own work.
- [ ] A file with the same content links to the held item and asks nothing. This includes a card whose portrait is generated art.
- [ ] A file that differs asks first, also when the held copy has no edits. Yes replaces the library item and links the world's copy to it.
- [ ] When the item is the player's own and this world already holds a linked copy, the question adds the extra line.
- [ ] The library is written only after Connect World References is confirmed. Cancel at the question or at that step leaves the library, the Avatar library and the world as they were.
- [ ] If the library item changes while a dialog is open, the app asks again.
- [ ] The world's copy holds the content as stored, with the fields a card cannot carry.
- [ ] The import dialog shows the existing explanation for another author's item when the file names a listing that is not the player's own. Its size does not change between choices.
- [ ] An import with the link off works as before.
- [ ] A frame of the question with the extra line: `.scratch/frames/editor-replace-question.png`, dark theme, 1280 wide.
- [ ] A changelog fragment covers the duplicate.

**Approved text** (use it exactly; the title, the edited body and the buttons come from 03):

| Where | Text |
|---|---|
| Held copy without changes | “{{name}}” is already in your library with different content. This file replaces it there. |
| Extra line, the player's own item | The linked copy in this world changes too, and its unsaved edits are lost. |
