# 04: Sweep Scripts, Tools, Options And Openings

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The Scripts, Tools, Options and Openings tabs, and the stat, trait, item and Effect script boxes, start near the top of their panels.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all. On stat, trait, item and Effect panels this ticket touches only the script lines; tickets 05 and 06 own the rest. The shared Tool editor is out of scope.

## Acceptance criteria

- [x] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line. (Landed, Fates)
- [x] The Scripts, Tools, Options and Openings files are gone from the pending list; a file shared with 05 or 06 leaves it only when clean. (editorHelpCap test; StatManager too, after 05; StatCodeTemplateDialog stays for 07)
- [x] Each ⓘ is named for its field and its body is registered in the editor help copy test. (editorHelpCopy test, 7 bodies; names read from the DOM)
- [x] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read. (Other Choices tiles and the box below: same rects for both choices at 1280)
- [x] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px. (12 panels, Emberwatch, 1280 and 390; the library entity Openings tab has no frame, it shares EntityOpenings)
- [x] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed. (World-Editor-Effects; not re-embedded, see Landed)
- [x] A changelog fragment covers the author-visible change. (changelog.d/editor-field-help-04.md)
- [x] World and save `.json` shape unchanged. (no type or stored field changed)

For you: open Scripts and Openings in Simple and Advanced and check that nothing you rely on left the screen.

## Landed

Script headings keep "?" only (Q8). The Scripts help topic gained a Scripts Tab section, the item timings, Each Turn and `args.minutes`.

**Fates**

| Panel | Line | Fate | Reason |
| --- | --- | --- | --- |
| Scripts tab | Five intro lines | Deleted; the help topic holds them | Q8 |
| Scripts tab | A timing's description | Deleted; the help topic's Timings hold it | Q8 |
| Scripts tab | "No Effects have Each Turn scripts", "No items have scripts" | Kept | Empty states |
| Stat, trait, item, Effect | Script lines | Deleted; the help topic holds them | Q8 |
| Tools | Intro | ⓘ | |
| Tools | Clash, Tool description | Kept | Warning; authored text |
| Tools | Empty list | Kept, cut from 13 to 9 words | Call to action |
| Options | Intro, Other Choices | ⓘ | |
| Options | Under Player-Facing Description, Shown to Player, Changeable During Play | Deleted | Restate the label; World-Editor-Options holds the detail |
| Options | Empty Sets list, same minimum and maximum, empty list | Kept | Action condition; warning; call to action |
| Openings | World, location and entity draw rules, Default Time | ⓘ | |
| Openings | No authored openings | Deleted; the world ⓘ says where to write one | The Default Opening note says the rest |
| Openings | Default Opening note | Kept, reworded to pass the cap | Status |
| Openings | No openings yet, no match, name clash, no Starting Location | Kept | Empty states; refusal; warning |

**Not verified**

- The help topic and wiki edits leave the bundled docs vectors stale; not re-embedded (ticket 07's criterion).

**For you**

- Open Scripts and Openings in Simple and Advanced and check that nothing you rely on left the screen. (Both tabs show in Advanced only; Options shows in both.)
- The frames are in `.scratch/editor-field-help-04/frames/`.
