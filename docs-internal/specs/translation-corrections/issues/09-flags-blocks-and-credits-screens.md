# 09: Flags, Blocks And Credits Screens

Status: ready-for-human
Blocked by: 05, 07, 08
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has a `For you:` line, and it puts account names on public screens, where a wrong default is a privacy fault that tests of the happy path do not show.

## What to build

Reviewers flag, staff blocks, and contributors appear in the credits when they choose to (Q7, Q22).

- **Flag action** in the review queue's detail pane, on a correction's author, with an optional note.
- **Flagged people** in the staff tab of ticket 07: each flagged person with their corrections and the flags, and block and unblock actions.
- **A blocked person** who tries to send sees the block refusal in words.
- **Credit choice:** a control in My Corrections, off by default, shown when the person has an accepted correction.
- **Credits lists:** the Credits dialog in the app and a place on the site show the names per language. With no name, the language's list does not show.
- **Public privacy page:** bring the site's privacy page level with the policy paragraph of ticket 05.
- **Guide line from ticket 10:** the translation guide's release steps say that a correction the export skipped for "English changed" stays accepted until the server returns it to the reviewers. Ticket 05 built that return. Bring the line up to date: the next snapshot upload returns it to the queue.
- **Move this effort's files to the literal guard** (agreed with the Catalog Move spec session, 2026-12-05). This ticket is the last one that adds screens, so it owns the move:
  - In `eslint.literal-guard.js`, add one line named for this effort, on from the start, with the globs of every file that tickets 06, 07, 08 and this ticket put on the old check's list in `i18next.config.mjs`.
  - Change the row in `eslint.literal-guard.test.ts` that admits only Catalog Move lines, so that it admits this line by name.
  - Add these files as ignores to the Catalog Move lines that would cover them (the menu components folder and `site/**`), so no file sits in two lines.
  - Remove this effort's areas from the old check's list once the new line is on.
  - The guard is stricter than the old check (expressions, props, handlers, all-caps constants, default values). Fix every finding in this effort's files. Use the shared exemption lists as they are; a new rule is narrow and has a test row.
- **Two open items from ticket 06** (the spec's "Open Items From Landings"):
  - The strings list reserves the state filter's space, so that choosing a language moves no control. Measure the checkbox and the search across a language change, with a second language in the test stand-in.
  - Replace withdraws, then sends. When the send fails, keep the person's text in the field and say in words that the earlier correction was withdrawn.
- New screens and tabs get dev route entries with canned data.

Nothing tracked names a real account. Fixture names come from the repo's neutral set.

## Acceptance criteria

- [x] The flag action calls the flag route, and the staff list shows the flag with the person's corrections. `ReviewQueue.test.tsx` › "flags a correction's author with a note…" (body `{ userId, note }`); `ReviewersTab.test.tsx` › "shows each flag with the person's corrections".
- [x] A reviewer sees no block action. Staff sees block and unblock, and each calls its route. `ReviewQueue.test.tsx` › "shows a reviewer no block action"; `ReviewersTab.test.tsx` › "blocks after a confirm…, then unblocks" (`PUT` and `DELETE /blocks/u3`).
- [x] The block refusal shows its sentence from the catalog in the list's detail pane and in the correction dialog. `StringsList.test.tsx` and `CorrectionPickHost.test.tsx` › "shows a blocked person the block refusal in words"; the stand-in sends other words, so only the catalog gives the sentence (mutation: the code's map entry removed → red).
- [x] The credit control does not show before the first accepted correction, shows off after it, and stores the choice. `MyCorrections.test.tsx` › "the credit choice" (pending, declined, closed: absent; accepted, shipped: off, then `PUT { show: true }` and back).
- [x] The Credits dialog and the site list show a name only from the server's list, and no list for a language with no name. `CreditsDialog.test.tsx` › "the Text Corrections tab"; `TranslateCreditsPage.test.tsx` (a row with no username is left out).
- [x] The public privacy page holds the same paragraph as the policy source, word for word. A node comparison of the server's `privacy-policy.md` paragraph and the page's, whitespace folded: `MATCH`; both dated 5 December 2026.
- [x] Every new string is in the catalog. Every file of this effort's screens is on the literal guard's line and on no other line, and none is left on the old check's list. `eslint.literal-guard.test.ts` › "gives no file to two lines" and the new coverage rows; `hardcodedStringAreas` is empty; ESLint on the effort's files: 0 errors.
- [x] A literal put back in one file of each of tickets 06, 07, 08 and this ticket fails the lint and names the file. `eslint.literal-guard.test.ts` › "fails a sentence put back…" (five rows); the ESLint CLI on the four files with a sentence appended named each file.
- [x] Across a language change, the "has corrections" checkbox and the search keep their position and size. Playwright at 1280 on `fixture=correctionsLanguages`: both boxes equal before and after choosing `qaa`; `StringsList.test.tsx` › "keeps the state filter's box…".
- [x] After a Replace whose send fails, the field still holds the person's text, and the line says that the earlier correction was withdrawn. `StringsList.test.tsx` › "keeps the person's text and says the earlier correction was withdrawn…".
- [x] Frames of the flagged-people tab and of the credits list in both themes at 1280 wide: `.scratch/frames/flags-<theme>.png`, `.scratch/frames/credits-<theme>.png`. Stored by Playwright from the dev route.

For you: read the credits list and the credit control in the app. Judge whether the choice is clear before a name goes public.

## Landed

- **Code:** the flag dialog [`FlagDialog.tsx`](../../../../src/components/corrections/FlagDialog.tsx), opened by **Flag** on each correction in [`ReviewDetail.tsx`](../../../../src/components/corrections/ReviewDetail.tsx); **Flagged People** in [`FlaggedPeople.tsx`](../../../../src/components/menu/FlaggedPeople.tsx), at the end of the Admin Panel's Reviewers tab; the credit choice in [`MyCorrections.tsx`](../../../../src/components/corrections/MyCorrections.tsx); the shared list [`CorrectionCredits.tsx`](../../../../src/components/corrections/CorrectionCredits.tsx), drawn by the Credits dialog's **Text Corrections** tab and by [`TranslateCreditsPage.tsx`](../../../../site/pages/TranslateCreditsPage.tsx) at `/translate/credits`. The routes are in [`CorrectionService.ts`](../../../../src/services/CorrectionService.ts); the test stand-in and the dev stub serve them.
- **Rulings applied** (spec session, 2026-12-05): a fourth Credits tab, gated like Supporters; `/translate/credits` by address; Flagged People in the Reviewers tab with confirms on Block and Clear Flags; Flag hidden on the reviewer's own correction and on one with no author; the `.ts` helpers of the corrections folder join the guard line.
- **Choices of mine:**
  - The Credits tab strip draws once the credits read settles, so the tab never joins it under the reader. A read slower than 2 s (`CORRECTION_CREDITS_WAIT_MS`) draws the strip without the tab for that visit. A gate accepted with the dialog open adds Supporters but not Text Corrections until the next open.
  - Flagged People also lists blocked people with no flag left (`GET /blocks`), so Unblock stays in reach after Clear Flags (found by the review).
  - After a Replace, a duplicate refusal keeps **Vote for It** and says the earlier correction was withdrawn; a step that stops the Replace reloads the list and is forgotten at the next plain send.
  - The tab and the site page are named **Text Corrections**, since the English list names people who corrected English.
  - The state filter keeps its box, hidden and disabled, on the source language whenever the language picker shows. With English only, nothing changes.
  - Dev routes: `#dev?modal=credits&tab=corrections&fixture=corrections`, `modal=adminPanel&tab=reviewers&fixture=corrections`, `modal=corrections&tab=mine&fixture=corrections`, `tab=review&subtab=flag`, and `fixture=correctionsLanguages` for a second language.
- **Literal guard:** line `translation-corrections`, on: `src/components/corrections/**`, the four menu files and the two site pages; lines 10 and 23 ignore them; `hardcodedStringAreas` is empty. Findings fixed in `CorrectionMarkdown`, `CorrectionPickDialog`, `MyCorrections`, `ReviewDetail`, `StringsList`, `pluralForms`, `CorrectionPickHost`, `CorrectionsDialog` (two reasoned disables: a radio value and the dev route's canned picks; link attributes). Left off the line: `CorrectionService.ts` (Catalog Move 22) and `src/lib/correctionPick/**` (Catalog Move 19); neither holds text a person reads.
- **Also changed:** `site/bundleBoundary.test.ts` counts `/translate/credits` as a lazy corrections route; its ceiling rose from 53 to 56 (the flag dialog, the checkbox, the credits list). The Credits dialog's supporters tests aim their one-time answers at the wall's URL, since the first fetch is now the languages read. Surface label, docs tie and shell route reference (`src/test/surfaceRouteReference.json`, a copy of the Supporters entry, which prepare's full test gate asked for) for `credits.corrections`; `docs/How-to-Play.md` and `docs/Feedback.md` each gain a paragraph.
- **Tests:** 5 in `ReviewQueue.test.tsx`, 5 in `ReviewersTab.test.tsx`, 7 cases in `MyCorrections.test.tsx`, 5 in `StringsList.test.tsx`, 1 in `CorrectionPickHost.test.tsx`, 6 in `CreditsDialog.test.tsx`, 4 in `TranslateCreditsPage.test.tsx`, 6 code rows in `responseError.test.ts`, 10 rows in `eslint.literal-guard.test.ts`. Mutations: 15 bugs put back one at a time by a script (blocked-only dropped, Block without confirm, a stopped Replace remembered, both withdraw lines, the filter box, Flag on own correction, the note, the credit gate, the stored choice, empty lists kept, the early strip, a nameless row, the guard line off, the catalog entry); each turned its named test red, and each file was restored byte for byte.
- **Named, not fixed:**
  - `CREDIT_CHOICE_INVALID` ("Send show as true or false."), `FLAG_ACCOUNT_UNKNOWN` and `BLOCK_ACCOUNT_UNKNOWN` copy the server's sentences, like the other poor ones in the spec's open items. The client never sends a value that draws them.
  - Staff screens show language codes (`en`), as the Reviewers tab already does; the credits list uses the language's name.
  - Flagged People's load and actions are not ordered against each other, and the credits read cannot abort; both only guard their writes with the mounted check. The service's calls take no signal.

**Not verified**

- Nothing.

**For you**

- For you: read the credits list and the credit control in the app. Judge whether the choice is clear before a name goes public. Locally: `#dev?modal=corrections&tab=mine&fixture=corrections`, then `#dev?modal=credits&tab=corrections&fixture=corrections` (the age gate accepted).
- For you: the Credits tab strip waits for the credits read, up to 2 s, before it draws. Judge whether that wait reads well on a slow connection.
- Frames: `.scratch/translation-corrections-09/frames/flags-light.png`, `flags-dark.png`, `credits-light.png`, `credits-dark.png`, `credit-choice-light.png`, `credit-choice-dark.png`, `flag-action-light.png`, `flag-action-dark.png`, `strings-filters-en-light.png`, `strings-filters-qaa-light.png`.
