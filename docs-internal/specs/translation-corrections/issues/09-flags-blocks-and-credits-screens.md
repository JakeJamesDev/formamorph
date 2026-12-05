# 09: Flags, Blocks And Credits Screens

Status: ready-for-agent
Blocked by: 05, 07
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
- New screens and tabs get dev route entries with canned data.

Nothing tracked names a real account. Fixture names come from the repo's neutral set.

## Acceptance criteria

- [ ] The flag action calls the flag route, and the staff list shows the flag with the person's corrections.
- [ ] A reviewer sees no block action. Staff sees block and unblock, and each calls its route.
- [ ] The block refusal shows its sentence from the catalog in the list's detail pane and in the correction dialog.
- [ ] The credit control does not show before the first accepted correction, shows off after it, and stores the choice.
- [ ] The Credits dialog and the site list show a name only from the server's list, and no list for a language with no name.
- [ ] The public privacy page holds the same paragraph as the policy source, word for word.
- [ ] Every new string is in the catalog, and the new files are on the hardcoded-string check's list.
- [ ] Frames of the flagged-people tab and of the credits list in both themes at 1280 wide: `.scratch/frames/flags-<theme>.png`, `.scratch/frames/credits-<theme>.png`.

For you: read the credits list and the credit control in the app. Judge whether the choice is clear before a name goes public.
