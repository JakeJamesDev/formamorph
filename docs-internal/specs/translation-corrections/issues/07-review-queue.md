# 07: Review Queue

Status: ready-for-human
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

- [x] The queue shows the server's order and counts. (`ReviewQueue.test.tsx` "shows the server's order and counts": row order, vote totals and pending counts as served.)
- [x] Choosing a correction puts its text in the text to accept. An edit there is what the accept call sends. ("puts a chosen correction's text in the field…": body `{ correctionId, text }` with the edit; "accepts a correction as written with its id alone…": `{ correctionId }` as written, `{ text }` for Your Own Text.)
- [x] Accept, decline all and "shown text is right" each call the right route, mark the row as handled and select the next row. ("runs accept and decline all on their routes…" and "confirms a draft as right on its route…": paths, bodies, `data-handled`, selection.)
- [x] Across ten actions in a row, the three action buttons and every queue row keep their position and size. Measure them. (`e2e/review-queue.spec.ts` at 1280 × 800 on `fixture=corrections`: the boxes of the three buttons and all 13 rows, read after each of ten accepts and declines, equal the boxes before the first. A handled row 8 px shorter turned it red.)
- [x] A refusal from the server (a dropped placeholder in the edited text) shows in words and leaves the row not handled. ("shows a refusal in words…": the catalog sentence, no `data-handled`, selection and Accept unchanged.)
- [x] Undo restores a handled row. ("undoes a handled row…": the undo route, the mark gone, Accept on again.)
- [x] An account with no role does not see the entry point, and the screen shows no data if it is opened by a dev route without a role. ("shows no Review tab and no queue to an account with no role", "asks a guest nothing…"; in the browser, `#dev?modal=corrections&tab=review&fixture=correctionsNoRole` shows no Review tab, no rows and the no-role line.)
- [x] The staff tab gives and removes a reviewer role, and the list shows the change. (`ReviewersTab.test.tsx`: `PUT` then `DELETE` on the reviewer route, the list after each.)
- [x] The site build passes its bundle boundary test. (`site/bundleBoundary.test.ts` green with the ceiling raised from 48 (after ticket 08) to 53 for the review modules; the build gate runs in prepare.)
- [x] Every new string is in the catalog, and the new files are on the hardcoded-string check's list. (`node scripts/hardcodedStrings.mjs`: no issues; a literal put back in `ReviewersTab.tsx` was caught.)
- [x] Frames of the queue in both themes at 1280 and 390 wide: `.scratch/frames/review-queue-<theme>-<width>.png`. (Playwright, `REVIEW_FRAMES=1`; also `review-detail-<theme>-390.png`.)

For you: as staff, settle five English strings in a row from the canned queue. Judge the pace of accept, then next.

## Landed

- **Code:** the queue [`ReviewQueue.tsx`](../../../../src/components/corrections/ReviewQueue.tsx) and its pane [`ReviewDetail.tsx`](../../../../src/components/corrections/ReviewDetail.tsx), the word marks [`wordDiff.ts`](../../../../src/components/corrections/wordDiff.ts), who sees the tab [`reviewerRole.ts`](../../../../src/components/corrections/reviewerRole.ts), a third **Review** tab in [`CorrectionsScreen.tsx`](../../../../src/components/corrections/CorrectionsScreen.tsx) (app dialog and `/translate/review`), and the Admin Panel's **Reviewers** tab [`ReviewersTab.tsx`](../../../../src/components/menu/ReviewersTab.tsx). The review routes are in [`CorrectionService.ts`](../../../../src/services/CorrectionService.ts); the test stand-in serves them.
- **Hardcoded-string check:** `src/components/menu/ReviewersTab.tsx` was added to its list. The new files in `src/components/corrections/` were already covered by that folder's glob.
- **Dev routes:** `#dev?modal=corrections&tab=review` with `fixture=corrections` (staff), `fixture=correctionsReviewer` (an English reviewer) or `fixture=correctionsNoRole`; `#dev?modal=adminPanel&tab=reviewers&fixture=corrections`.
- **Fixed on the way:** `CorrectionsDialog` ignored a requested tab when it opened fresh. Its two effects ran in the wrong order, and Radix focused the first tab on open, which selected it. This hit `tab=mine` too. The effects swap order, and the Review tab is drawn while the role loads when it is the requested tab (`CorrectionsDialog.test.tsx`).
- **Review fold-ins:** a decision that lands after the reviewer picked another row now marks its row (it was lost); the next row comes from the latest list; a correction marked older with no older text gets a note; tooltip and hint copy follow the Writing Guide. Prepare's shell parity test found a crash: a role answer of another shape (the server is not deployed yet) broke the screen. The service now reads it as no role, and the parity reference gains the `corrections.review` route.
- **Copy:** "Shown Text Is Right" stays in place on English with a tip saying why (spec ruling 6). Its enabled form is tested in jsdom on a draft language; the ten-action measurement runs on English, so it measures the disabled form only.
- **Changelog:** review queues are a staff tool, so the fragment covers only the player-facing My Corrections lines.
- **Tests:** 14 in `ReviewQueue.test.tsx`, 3 in `ReviewersTab.test.tsx`, 2 in `CorrectionsDialog.test.tsx`, 5 in `wordDiff.test.ts`, 1 new in `MyCorrections.test.tsx`, 11 new codes in `responseError.test.ts`, one in `AdminPanelDialog.test.tsx`, and the e2e spec. Mutations: 15 bugs put back one at a time by a script (body shapes, the agreement purpose, the reason gate, next row, handled on refusal, undo, confirm on English, role gating, a reviewer's languages, the accepted undo, the My Corrections lines, the account sent), plus the in-flight decision, both dialog fixes and two layout mutations in Playwright. Each turned its named test red; each restore was compared byte for byte.
- **Coverage** of the new and changed screens: 88.5% of statements, 76.5% of branches. Untested: a failed queue or language read with Try Again, Show More paging, a language change mid-queue, plural fields in the pane, a failed role read.
- **Named, not fixed:**
  - The gate's node test run took 366 s while Vitest reported 104 s, about 250 s held after the report; the run before held about 24 s. The node project holds none of this ticket's runtime code, and the other sessions' gates were queued at the time.
  - Removing a reviewer moves the rows below it, and the last reviewer of a language takes its group heading with it. It is a list edit, not a choice the reviewer steps through.
  - `DecidedCorrection` is typed in full from the Contract though the screens read only `decisionId`.

**Not verified**

- Nothing.

**For you**

- For you: as staff, settle five English strings in a row from the canned queue. Judge the pace of accept, then next. Locally: `#dev?modal=corrections&tab=review&fixture=corrections`.
- Frames: `.scratch/translation-corrections-07/frames/review-queue-light-1280.png`, `review-queue-dark-1280.png`, `review-queue-light-390.png`, `review-queue-dark-390.png`, `review-detail-light-390.png`, `review-detail-dark-390.png`.
- The four ready decline reasons and the tab name **Reviewers** are my copy; read them in the frames.
