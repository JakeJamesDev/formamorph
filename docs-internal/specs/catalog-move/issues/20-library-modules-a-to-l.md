# 20: Library Modules, A To L

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Library modules build text for the player and for prompts in the same file, for example weather names and rule lines. A wrong split changes model input, which only the byte-equal test shows.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the files directly in the library folder whose names start with A to L, in either case, except the files ticket 04 owns.

Most text here is not for the player. Sort each flagged string: player-facing (move), prompt copy (fixed English, marked), developer or protocol text (exempt by rule). A module outside React reads the shared catalog instance. A hand-joined list becomes a list format call.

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
- [ ] The report gives the count of strings by sort: moved, prompt copy, exempt by rule.
- [ ] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [ ] The guide gains each pattern this area needed and did not find there.

For you: nothing to open. The guard and the tests cover this ticket.
