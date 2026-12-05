# 09: Flags, Blocks And Credits Screens

Status: ready-for-agent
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

- [ ] The flag action calls the flag route, and the staff list shows the flag with the person's corrections.
- [ ] A reviewer sees no block action. Staff sees block and unblock, and each calls its route.
- [ ] The block refusal shows its sentence from the catalog in the list's detail pane and in the correction dialog.
- [ ] The credit control does not show before the first accepted correction, shows off after it, and stores the choice.
- [ ] The Credits dialog and the site list show a name only from the server's list, and no list for a language with no name.
- [ ] The public privacy page holds the same paragraph as the policy source, word for word.
- [ ] Every new string is in the catalog. Every file of this effort's screens is on the literal guard's line and on no other line, and none is left on the old check's list.
- [ ] A literal put back in one file of each of tickets 06, 07, 08 and this ticket fails the lint and names the file.
- [ ] Across a language change, the "has corrections" checkbox and the search keep their position and size.
- [ ] After a Replace whose send fails, the field still holds the person's text, and the line says that the earlier correction was withdrawn.
- [ ] Frames of the flagged-people tab and of the credits list in both themes at 1280 wide: `.scratch/frames/flags-<theme>.png`, `.scratch/frames/credits-<theme>.png`.

For you: read the credits list and the credit control in the app. Judge whether the choice is clear before a name goes public.
