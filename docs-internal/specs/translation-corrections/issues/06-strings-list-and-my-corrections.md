# 06: Strings List And My Corrections

Status: ready-for-human
Blocked by: 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It has `For you:` lines, and it owns the shared client pieces that tickets 07, 08 and 09 build on.

## What to build

A contributor works through a language on formamorph.ai or in the app, sends corrections, votes, and follows what happened (Q1, Q17, P3).

- **A correction service** holds every call to the server routes of tickets 02 and 03. The app and the site both use it, as Feedback does.
- **The strings list** in the list-and-detail layout that the prototype settled (P3): filters and search above the list; a row with the text, the English, the pending count and the state; a detail pane with a fixed layout.
- **The detail pane:** key, state, English (and the older English when it changed), the field (one input per plural form), the fixed terms, other people's corrections with a vote button each, and the send action.
- **Three gates in one flow:** a signed-out person gets the sign-in step, a person with no current acceptance gets the agreement step with a link to the full text, then the send.
- **From ticket 03's landing:**
  - The accept call sends back the `version` and the `bodyHash` that the read gave. On the "text changed" refusal, load the text again and show it before a new accept.
  - The agreement text is markdown with one relative link, `(LICENSE)`, that the client cannot open as it stands. Point it at the license file of the public repository.
  - A person who has not accepted the current Privacy Policy reads the agreement as signed out. The policy step comes first; the agreement step follows it.
  - A refused send spends none of the hourly limit.
- **From ticket 02's landing:** the send can be refused because the person already has a pending correction for the string, or because another person's pending correction has the same text. The first offers "replace" (withdraw, then send). The second offers the vote on that correction.
- **Coded refusals read as words:** a missing placeholder, a missing plural form, the limit, a block.
- **My Corrections:** each correction as pending, accepted, declined or in a release, with the reviewer's reason, and a withdraw action for a pending one.
- **Where:** a page on the account site, and an entry in the app. The screens are shared components with no game code; the site's bundle boundary test stays green.
- **With English only,** the language is English and the list still works: a person corrects English text.
- **`CLA.md` section 8:** ticket 03 wrote the second way to accept into the server's copy of the agreement and quoted it in its Landed section. Bring `CLA.md` level with that text, word for word. Write no new legal wording here.
- Each new screen gets a dev route entry. The copy follows the Writing Guide; the spec's names are working names.
- The developer guide for translations gains a section on the contributor screens.

This ticket owns the correction service, the vote button and the "other people's corrections" list. Tickets 07, 08 and 09 import them.

The prototype is the visual reference for layout only: branch `prototype/translation-corrections`. Do not copy its code.

## Acceptance criteria

- [x] The list shows the server's strings, and each filter and the search change the rows as the server answers. (`StringsList.test.tsx`: "shows the server's strings, and the filter and the search change the rows…", "offers the state filter only for a language that is not the source": the request carries `pending=true`, `q=`, `state=draft`, and the rows follow the answer.)
- [x] Selecting rows one after another never moves or resizes the rows or the filters. Measure the row positions across selections. (Browser pane at 1280 × 800, dev route with `fixture=corrections`: the boxes of all 21 rows and the filter row, read with `getBoundingClientRect` after each of five selections, equal the boxes before the first.)
- [x] The detail pane keeps one layout for a string with no corrections, with several, and with an older English line. ("keeps one layout…": the same sections in the same order with the same fixed box; in the browser the corrections box is 160 px for each of five strings.)
- [x] A plural string shows one input per form. ("shows one input per plural form": **One** and **Other**, no single field.)
- [x] Signed out, the send action leads to the sign-in step. Signed in with no acceptance, it leads to the agreement step. After acceptance, the send goes out with no second prompt. ("asks a signed-out person to sign in…", "shows the agreement to a person with no acceptance, then sends with no second prompt": one agreement read for two sends; "asks for the Privacy Policy first and the agreement after it".)
- [x] Each coded refusal shows its sentence from the catalog, with its value. (`StringsList.test.tsx` "shows its catalog sentence with its value": placeholder, form, limit, address block on screen; `responseError.test.ts` "the translation codes": every code of tickets 02 and 03, with the server's own sentence replaced so only the catalog can answer.)
- [x] A vote changes the count and the button state, and a second click takes it back. The button is off on your own correction. ("changes the count and its state, takes the vote back…": 2 → 3 pressed → 2, bodies `{voted:true}` then `{voted:false}`, own button disabled.)
- [x] My Corrections shows the four states and a declined reason, and withdraw removes a pending one. (`MyCorrections.test.tsx`: five labels per ruling 6, with the reason, the release and the closed reason; withdraw asks to confirm, then the row goes.)
- [x] The site build passes its bundle boundary test with the new page. (`site/bundleBoundary.test.ts` with the corrections route's own allow list, its reach ceiling of 46, its stylesheet scan and its lazy-import check.)
- [x] Every new string is in the catalog, and the new files are on the hardcoded-string check's list. (`i18next.config.mjs` lists the corrections folder, the dialog and the site page; a literal put back in each of the three turned the check red. Counts use `{{count, number}}`.)
- [x] Frames of the list and of My Corrections in both themes at 1280 and 390 wide: `.scratch/frames/strings-list-<theme>-<width>.png`, `.scratch/frames/my-corrections-<theme>-<width>.png`. (Playwright on the dev route; also `strings-detail-<theme>-390.png`.)
- [x] Section 8 of `CLA.md` equals the section 8 that ticket 03's Landed section quotes. (`CLA.md` now equals the server's `src/assets/policies/contributor-agreement.md` byte for byte.)

For you: open the strings list on the site and correct one English sentence from sign-in to send. Judge the flow.

## Landed

- **Code:** the service [`CorrectionService.ts`](../../../../src/services/CorrectionService.ts); the shared screens in [`src/components/corrections/`](../../../../src/components/corrections/CorrectionsScreen.tsx); the app's [`CorrectionsDialog.tsx`](../../../../src/components/menu/CorrectionsDialog.tsx), opened by **Correct Text** in the Feedback window; the site's [`TranslatePage.tsx`](../../../../site/pages/TranslatePage.tsx) at `/translate` and `/translate/mine`. Dev route `#dev?modal=corrections&tab=strings|mine&fixture=corrections`.
- **For tickets 07, 08 and 09:**
  - Import `CorrectionVoteButton`, `OtherCorrectionsList`, `CorrectionEntryText`, `stringId` and the steps (`useCorrectionAccess` with `CorrectionAccessStep`) from `@/components/corrections/…`. Use `@/` paths inside the folder: the bundle boundary walk follows `@/` imports only.
  - `useCorrectionAccess({ onSignIn, privacyPromptElsewhere })` runs an action behind sign-in, the Privacy Policy and, for `'send'`, the agreement. A step passed once is not asked again in the session. In the app pass `privacyPromptElsewhere`: a later policy refusal is left to the app's prompt and reported to the action's `onError`.
  - The test stand-in [`src/test/correctionsServer.ts`](../../../../src/test/correctionsServer.ts) serves the routes of tickets 02 to 04 and enforces the server's session, policy and agreement gates.
- **Ticket 04's changes are in:** the detail shows the accepted text of the next release; a send equal to it says so and offers no vote. `OwnCorrection.editedFrom` is typed, not drawn. `errors.json` copies the two changed server sentences.
- **The older English:** the string row has no older-English field, so the pane shows it on each correction written against it (`writtenAgainst`).
- **`responseError.ts`:** `codedResponseError` now also carries `params`. A known code whose sentence needs no value translates without `params`. `ADDRESS_BLOCKED` is in the catalog, so every surface that shows it reads the catalog sentence; in English it equals the server's.
- **Docs:** `src/i18n/README.md` › "The contributor screens"; the wiki's `docs/Feedback.md` › "Correct Formamorph's Text", tied to the new surface in the surface map.
- **Tests:** 20 in `StringsList.test.tsx`, 3 in `MyCorrections.test.tsx`, 3 in `TranslatePage.test.tsx`, 29 new in `responseError.test.ts`. Mutations: 24 bugs put back one at a time (each step skipped, the step cache dropped, the re-read skipped, the retry cap removed, Replace without withdraw, both offers, the vote body, the own-vote guard, each filter, the plural fields, the license link, the confirm, the declined reason, Try Again's page, the accepted duplicate, a value-free code): each turned its named test red, or failed the run; each restore was compared byte for byte.
- **Coverage** of the new modules and `responseError.ts`: 93% of lines, 79% of branches. Lowest: `correctionAccess.ts` 89% of lines and 63% of branches (untested: a failed policy or agreement read, Cancel, an unmount mid-step); `pluralForms.ts` 65% of lines (the zero, two, few and many labels, which only a language with those forms reaches).
- **Named, not fixed:**
  - The literal guard landed while this ticket was open. Its area list admits only Catalog Move lines and no file on two lines, so this ticket's files stay on the old hardcoded-string check. Catalog Move ticket 25 removes that check: it must move these three areas to the guard first.
  - Replace withdraws, then sends (ruling 7). When the send then fails, the old correction is gone and the line shows the refusal.
  - `CorrectionMarkdown` repeats the site's `SiteMarkdown` pipeline: the account pages may not import the corrections folder.
  - Some server sentences the catalog must copy read poorly: "Send voted as true or false.", "No correction with that id.", "…is not a string state.", and `CORRECTION_NOT_PENDING` puts the raw status word in the sentence. A server-side copy pass would fix them.
  - Picking a second language adds the state filter, which moves the checkbox and the search. It cannot happen while English is the only language.

**Not verified**

- Nothing.

**For you**

- For you: open the strings list on the site and correct one English sentence from sign-in to send. Judge the flow. The site needs a server with ticket 02 to 04 deployed; locally, `#dev?modal=corrections&fixture=corrections` shows the same screens on canned text.
- Frames: `.scratch/translation-corrections-06/frames/strings-list-light-1280.png`, `strings-list-dark-1280.png`, `strings-list-light-390.png`, `strings-list-dark-390.png`, `strings-detail-light-390.png`, `strings-detail-dark-390.png`, `my-corrections-light-1280.png`, `my-corrections-dark-1280.png`, `my-corrections-light-390.png`, `my-corrections-dark-390.png`.
