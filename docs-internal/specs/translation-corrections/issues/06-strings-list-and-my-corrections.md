# 06: Strings List And My Corrections

Status: ready-for-agent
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
- **Coded refusals read as words:** a missing placeholder, a missing plural form, the limit, a block.
- **My Corrections:** each correction as pending, accepted, declined or in a release, with the reviewer's reason, and a withdraw action for a pending one.
- **Where:** a page on the account site, and an entry in the app. The screens are shared components with no game code; the site's bundle boundary test stays green.
- **With English only,** the language is English and the list still works: a person corrects English text.
- **`CLA.md` section 8:** add the second way to accept (in the app or on the site, recorded on the Formamorph account with date and version) beside the pull request comment. Mark the edit as a proposal for counsel in the ticket's Landed section.
- Each new screen gets a dev route entry. The copy follows the Writing Guide; the spec's names are working names.
- The developer guide for translations gains a section on the contributor screens.

This ticket owns the correction service, the vote button and the "other people's corrections" list. Tickets 07, 08 and 09 import them.

The prototype is the visual reference for layout only: branch `prototype/translation-corrections`. Do not copy its code.

## Acceptance criteria

- [ ] The list shows the server's strings, and each filter and the search change the rows as the server answers.
- [ ] Selecting rows one after another never moves or resizes the rows or the filters. Measure the row positions across selections.
- [ ] The detail pane keeps one layout for a string with no corrections, with several, and with an older English line.
- [ ] A plural string shows one input per form.
- [ ] Signed out, the send action leads to the sign-in step. Signed in with no acceptance, it leads to the agreement step. After acceptance, the send goes out with no second prompt.
- [ ] Each coded refusal shows its sentence from the catalog, with its value.
- [ ] A vote changes the count and the button state, and a second click takes it back. The button is off on your own correction.
- [ ] My Corrections shows the four states and a declined reason, and withdraw removes a pending one.
- [ ] The site build passes its bundle boundary test with the new page.
- [ ] Every new string is in the catalog, and the new files are on the hardcoded-string check's list.
- [ ] Frames of the list and of My Corrections in both themes at 1280 and 390 wide: `.scratch/frames/strings-list-<theme>-<width>.png`, `.scratch/frames/my-corrections-<theme>-<width>.png`.

For you: open the strings list on the site and correct one English sentence from sign-in to send. Judge the flow.
For you: read the `CLA.md` section 8 proposal before counsel sees it.
