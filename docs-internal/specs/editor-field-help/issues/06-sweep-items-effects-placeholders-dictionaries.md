# 06: Sweep Items, Effects, Placeholders And Dictionaries

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The item, Effect, equipment, Body, currency, placeholder and dictionary panels, their groups and the library's dictionary editor show controls without paragraphs. Blank and 0 behavior moves to the box's placeholder text or the ⓘ.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all. Script lines belong to ticket 04.

## Acceptance criteria

- [ ] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line.
- [ ] The ticket's files are gone from the cap test's pending list.
- [ ] Each ⓘ is named for its field and its body is registered in the editor help copy test.
- [ ] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read.
- [ ] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px.
- [ ] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed.
- [ ] A changelog fragment covers the author-visible change.
- [ ] World and save `.json` shape unchanged.

For you: open a shared placeholder row and a dictionary entry and check that they read clearly without the notes.
