# 04: Sweep Scripts, Tools, Options And Openings

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The Scripts, Tools, Options and Openings tabs, and the stat, trait, item and Effect script boxes, start near the top of their panels.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all. On stat, trait, item and Effect panels this ticket touches only the script lines; tickets 05 and 06 own the rest. The shared Tool editor is out of scope.

## Acceptance criteria

- [ ] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line.
- [ ] The Scripts, Tools, Options and Openings files are gone from the pending list; a file shared with 05 or 06 leaves it only when clean.
- [ ] Each ⓘ is named for its field and its body is registered in the editor help copy test.
- [ ] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read.
- [ ] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px.
- [ ] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed.
- [ ] A changelog fragment covers the author-visible change.
- [ ] World and save `.json` shape unchanged.

For you: open Scripts and Openings in Simple and Advanced and check that nothing you rely on left the screen.
