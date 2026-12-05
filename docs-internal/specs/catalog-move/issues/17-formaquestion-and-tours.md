# 17: Formaquestion And Tours

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: The move copies the Catalog Pilot's pattern. The unedited tests check the English and the guard checks for misses.

## What to build

Move every player-facing string of this ticket's files to the catalog. A player sees no change.

**Owns:** the Formaquestion and authoring tour component folders, and the Formaquestion, authoring tour and docs library folders.

The bundled guide and help topics stay English (Q15), and so does text that search matches against them. The window chrome, the buttons and the tour controls move. Report where the line between chrome and content was not clear.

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
- [ ] The Landed section reports: strings moved, tests edited, guard exemptions added, default names moved, copy faults (key, sentence, fault), and text that stayed English with its owner.
- [ ] The guide gains each pattern this area needed and did not find there.

For you: open Formaquestion, search once, and start the authoring tour. The window and the tour controls must read as before.
