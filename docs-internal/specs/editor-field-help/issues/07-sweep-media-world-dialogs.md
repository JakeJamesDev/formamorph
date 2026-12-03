# 07: Sweep Media, World Settings And Dialogs

Status: ready-for-human
Blocked by: 04, 05, 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The media, layered image, Avatar, weather, World Overview and Details, connection and Body layout panels, the editor instruments and the named shared dialogs show controls without paragraphs. This ticket takes every file the earlier sweeps left, and removes the pending list.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all.

## Acceptance criteria

- [x] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line. (the lists below)
- [x] The pending list, the pending exemption mark and their support code are gone; the cap test passes on the whole file set with exemptions only. (editorHelpCap and helpLineScan tests; the old Weather line put back failed with file, line and 13 words)
- [x] The bundled docs vectors match every page this effort changed, ticket 02's Design System and Writing Guide edits included, or the Landed section says why they were not re-embedded. (build:help-vectors: 764 sections, 5 embedded, 759 already matched)
- [x] Each ⓘ is named for its field and its body is registered in the editor help copy test. (DOM read of every `data-hint-info` name at 1440 and 390; 19 bodies added to editorHelpCopy)
- [x] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read. (Playwright read at 1440 and 390: Readme tabs, Custom Prompts kinds and checkboxes, Default Weather, Add From Library rows and Link to Library, one set of positions each; the last moved at 390 before)
- [x] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px. (14 panels, `<panel>-…` at 1440 and `<panel>-390-…` at 390)
- [x] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed. (no wiki edit needed: World-Editor-Overview, World-Editor-Media, Test-Bench and Community-Creations hold the facts, or the ⓘ does)
- [x] A changelog fragment covers the author-visible change. (fragment in World Editor Help)
- [x] World and save `.json` shape unchanged. (copy and layout only)

For you: walk the World Editor's tabs once and name any ⓘ that should go, or any line you miss.

## Landed

**Kept**

- Custom Prompts: one status line of four, at one height, under the box. It names what stops the prompt: unchecked, no text, or both. A checked prompt with no text of its own no longer says that players get it.
- Import dialog: "Adds a linked copy to each world you select", because the label doesn't say linked. The line over worlds you don't have is a call to action, with the offline refusal in its place.
- Add From Library: the line under Link to Library, for each choice, at one height. What a linked copy follows is a consequence. The longest went from 14 words to 12.
- Code Templates: "No fields to fill" is an empty state, cut to 10 words. The template description is authored text.
- Add Avatars, No Layers, Add a Layer, Add a Variant, No image, Nothing uses this, No entity uses this Avatar, Select a card, No media, No media matches, card has no image: empty states and calls to action.
- A Layer's Variant lines: status, in two fixed rows. This Avatar couldn't be loaded, Loading Avatar, no sliders or colors, reduced motion: status.
- Weather Mask's shared count, Avatar line, size and broken-sound warnings: status and warnings.
- Body layout's keyboard line: kept by 06. Connection panels: decided by 05, nothing left.
- Test Bench: every other line reports a result, a count or an empty state. The Simple mode line in Issues is a call to action.
- Dialog descriptions: a dialog's accessible description, not field help.

**Moved to ⓘ**

- Starting Persona, Weather (with what blank does), Default Weather (with what Not Set does), Readme (both tabs, from two varying lines), the shown Custom Prompt (who can decline it, and what an unedited box shows).
- A stat's Preview note, beside the stat's name.
- Code Templates: the slot rules, beside Code, one body for scripts and one for World Tools.
- Test Bench: what the token estimate adds up, Destinations, Entities Present, First Prompt.
- Publish Size, Blend Mode, the Transition fields and both descriptions had an ⓘ; each gained its field name. Blend Mode gained a lead line.

**Deleted**

- Tags on the library editors: the world's own Tags have no line, and Community-Creations says what tags do.
- The First Prompt note "what the model receives on turn one": its ⓘ says it.
- The top of the list draws on top: the picture shows it, and World-Editor-Media says it.

The Transition ⓘ names come from a label shared with the Formaquestion Mascot tab, so those gained names too.

**Not verified**

- The Opening tab's First Prompt frames use Emberwatch with its openings removed (`bench-opening-noopen-…`). The mobile layered panel keeps the same before frame; only its ⓘ names changed there.

**For you**

- Walk the World Editor's tabs once and name any ⓘ that should go, or any line you miss.
