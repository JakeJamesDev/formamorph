# 07: Review Queue

Status: ready-for-agent
Blocked by: 04, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has a `For you:` line, and a reviewer's repeated clicks depend on a layout that must not move.

## What to build

A reviewer settles the strings of their language, and staff appoints reviewers (Q3, Q21, P4).

- **The review queue** in the queue-and-detail layout that the prototype settled (P4), on the site and in the app, from one shared component.
- **The queue pane:** strings ordered by votes, each with its vote total and its pending count, and the strings whose English changed.
- **The detail pane:** the English (and the older English when it changed), the text shown now, the corrections as one choice with the changed words marked, the author and votes of each, a note when a correction was written against older English, an editable text to accept, a decline reason, and three actions: decline all, shown text is right, accept.
- **A handled row stays in its place,** marked as handled, until the reviewer leaves the queue. After an action the next row is selected.
- **Undo** on a handled row, until it is in a release.
- **From ticket 04's rulings:**
  - A decline needs a reason. Offer a short set of ready reasons that fill the field with one click, so a reviewer who declines junk does not type each time.
  - A correction that an accept declined has a reason only when the reviewer gave one. With none, My Corrections says in words that another text was accepted.
  - My Corrections shows when the reviewer edited the accepted text, from the `editedFrom` field.
  - The strings list's detail pane and the correction dialog's data show the accepted text that waits for the next release, from the `accepted` field, so a person does not send it again.
  - A second accept on a string with an accepted text is refused; the screen offers the undo.
- **Entry points:** the queue opens only for a reviewer of that language or for staff. A reviewer of several languages chooses the language.
- **Staff tab:** the existing staff panel gains a tab that lists reviewers per language and gives or removes the role.
- Each new screen gets a dev route entry, with a canned queue for a reviewer and for staff.
- The developer guide for translations gains a section on review.

Ticket 09 adds the flag action and the flagged-people list to these screens.

The prototype is the visual reference for layout only: branch `prototype/translation-corrections`. Do not copy its code.

## Acceptance criteria

- [ ] The queue shows the server's order and counts.
- [ ] Choosing a correction puts its text in the text to accept. An edit there is what the accept call sends.
- [ ] Accept, decline all and "shown text is right" each call the right route, mark the row as handled and select the next row.
- [ ] Across ten actions in a row, the three action buttons and every queue row keep their position and size. Measure them.
- [ ] A refusal from the server (a dropped placeholder in the edited text) shows in words and leaves the row not handled.
- [ ] Undo restores a handled row.
- [ ] An account with no role does not see the entry point, and the screen shows no data if it is opened by a dev route without a role.
- [ ] The staff tab gives and removes a reviewer role, and the list shows the change.
- [ ] The site build passes its bundle boundary test.
- [ ] Every new string is in the catalog, and the new files are on the hardcoded-string check's list.
- [ ] Frames of the queue in both themes at 1280 and 390 wide: `.scratch/frames/review-queue-<theme>-<width>.png`.

For you: as staff, settle five English strings in a row from the canned queue. Judge the pace of accept, then next.
