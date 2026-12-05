# 10: Main Menu And Account

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the main menu view, and every file in the menu components folder except the files whose names start with `Publish`, `Podium`, `Feedback`, `EventsTab`, `MessagesTab` or `MentionsTab` (ticket 11).

**Staff screens stay English (Q9).** This ticket names each staff-only file of the folder, exempts it from the guard by path, and lists the paths in the report. A file that both staff and players see moves; its staff-only parts stay inline with a named exemption.

The main menu view is a shared file on the main checkout. The ticket runs in its own worktree, so the usual rebase applies.

Follow the translation guide and the Catalog Pilot's report. The rules of the spec apply:

- English is equal, character for character. A sentence that reads wrong moves as it is and is reported.
- A ticket moves the text of the files it owns and no other file. Text shown through another ticket's file stays for that ticket; name it in the report.
- Whole sentences with named placeholders. Plural keys for counts. Numbers, dates and lists through the format rule.
- A default name that the app writes into stored data comes from the catalog at creation (Q8).
- Text that an AI prompt also uses is split: the prompt keeps a fixed English copy, exempt by the marked helper (Q7).
- Content that stays English by ruling does not move: the bundled guide and help topics, the changelog and What's New, bundled worlds, AI prompts, staff-written text.

## Acceptance criteria

- [ ] Every player-facing string of the owned files reads the catalog, in the namespace the guide names for this area.
- [ ] The guard's line for this ticket is on, and the lint passes with no disable comment that lacks a reason.
- [ ] The guard bites: one string of each form present in the area goes back inline, the lint fails and names it, the file is restored.
- [ ] The existing tests pass. Each edited test is listed with its reason; no assertion is weaker.
- [ ] The prompt request test stays green.
- [ ] The report lists every staff-only path that was exempted, and how the ticket decided that only staff can open it.
- [ ] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [ ] The guide gains each pattern this area needed and did not find there.

For you: open the main menu, sign in, and open Storage and Usage. Each must read as before.
