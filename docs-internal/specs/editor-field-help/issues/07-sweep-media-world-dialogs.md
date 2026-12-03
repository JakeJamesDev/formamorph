# 07: Sweep Media, World Settings And Dialogs

Status: ready-for-agent
Blocked by: 04, 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The media, layered image, Avatar, weather, World Overview and Details, connection and Body layout panels, the editor instruments and the named shared dialogs show controls without paragraphs. This ticket takes every file the earlier sweeps left, and removes the pending list.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all.

## Acceptance criteria

- [ ] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line.
- [ ] The pending list, the pending exemption mark and their support code are gone; the cap test passes on the whole file set with exemptions only.
- [ ] The bundled docs vectors match every page this effort changed, ticket 02's Design System and Writing Guide edits included, or the Landed section says why they were not re-embedded.
- [ ] Each ⓘ is named for its field and its body is registered in the editor help copy test.
- [ ] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read.
- [ ] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px.
- [ ] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed.
- [ ] A changelog fragment covers the author-visible change.
- [ ] World and save `.json` shape unchanged.

For you: walk the World Editor's tabs once and name any ⓘ that should go, or any line you miss.
