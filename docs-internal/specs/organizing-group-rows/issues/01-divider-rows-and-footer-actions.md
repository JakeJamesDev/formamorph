# 01: Divider Rows and Footer Actions

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Spec: the spec's Q20 to Q22, and the prototype note under Further Notes.

Model rationale: the prototype already settles the look and the slot; this ticket rewrites it properly across four trees and four panels.

## What to build

Organizing group rows change from the slim muted row to the prototype's variant F. Their Copy and X move into each organizing group panel's frozen footer. The prototype branch `prototype/organizing-group-rows` is the reference, not code to copy: its variant switch lives inside EditorRow and only Items has the footer.

- **Row.** The organizing row draws:
  - a folder icon that is open while the group is unfolded and closed while it is folded;
  - a small, semibold, uppercase, letter-spaced, muted label that does not grow;
  - a one-pixel rule that fills the space up to the count;
  - the count.

  The row is short (`px-2 py-1`, no 56px floor). A selected row uses the normal selected styles, and its rule follows the selected foreground.
- **No row actions.** Organizing rows pass no Copy or X. Leaf rows and purpose rows keep theirs.
- **Footer.** Each organizing group panel (Entity, Item, Effect, Placeholder) renders its actions through `DetailFooterLead`: Delete Group (destructive, small, trash icon) first, then Duplicate (outline, small, copy icon). The Placeholder group panel shows Delete Group alone. Delete Group calls the same remove the row's X called and then clears the selection. Duplicate calls the same duplicate and selects the copy.
- **Retire the slim style.** Remove the heading padding and the bare 24px action sizing that Q19 added, and anything else only the slim row used.
- **Docs.** Update the Design System doc's organizing row entry and the dev-router showcase to the new row, and show the footer.

## Acceptance criteria

- [x] Entity, Item, Effect and Placeholder (not Blueprints) group rows draw the divider header with the folder icon, the rule and the count on a short row. (DOM reads and screenshots on all four tabs, 24px rows.)
- [x] The folder icon is open while the group is unfolded and closed while it is folded. (`SortableTree.test.tsx`, "shows an open folder while unfolded".)
- [x] Organizing rows have no Copy or X. Leaf rows and Stat, Trait and Blueprints rows are unchanged. (`SortableTree`, `PlaceholderList`, Items and Effects tab tests; Blueprints checked in the preview. Stat and Trait rows: their tree tests pass in the gates.)
- [x] Selecting an organizing group shows Delete Group and Duplicate on the left of the frozen footer. Placeholder groups show Delete Group only. (Footer tests on all four tabs, and the preview.)
- [x] Delete Group promotes the children, with no prompt, and clears the selection. Duplicate selects the copy. (Footer tests read the selection. The List Editor clears a selection whose record is gone, so no handler clears it.)
- [x] Tests at the spec's seams cover the new row (icon by fold state, no actions) and each footer's buttons. Each guard fails when its bug returns. (Eleven reinstated bugs turned a test red.)
- [x] The Design System entry and the showcase show the new row. (Showcase card viewed with its footer.)
- [x] Frames: `.scratch/frames/organizing-rows-f-light.png` and `.scratch/frames/organizing-rows-f-dark.png` at 1280 wide, on Items with nested groups and one group selected so the footer shows. (Both saved.)

For you: select a group on each of the four tabs and check that the footer buttons feel right.

## Landed

Frames: `.scratch/organizing-group-rows-01/frames/organizing-rows-f-light.png` and `.scratch/organizing-group-rows-01/frames/organizing-rows-f-dark.png`.

**Not verified**

- A real drag over the short rows in a browser.
- The footer and the short rows on a phone.

**For you**

- Select a group on each of the four tabs and check that the footer buttons feel right.
