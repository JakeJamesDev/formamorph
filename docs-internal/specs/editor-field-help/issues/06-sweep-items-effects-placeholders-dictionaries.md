# 06: Sweep Items, Effects, Placeholders And Dictionaries

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The item, Effect, equipment, Body, currency, placeholder and dictionary panels, their groups and the library's dictionary editor show controls without paragraphs. Blank and 0 behavior moves to the box's placeholder text or the ⓘ.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all. Script lines belong to ticket 04.

## Acceptance criteria

- [x] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line. (the list below)
- [x] The ticket's files are gone from the cap test's pending list. (15 lines removed; ItemScripts stays for 04; cap test green)
- [x] Each ⓘ is named for its field and its body is registered in the editor help copy test. (DOM read of every `data-hint-info` name; editorHelpCopy test)
- [x] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read. (Playwright read at 1440 and 390: slot modes, Stackable lines, Kind, Require All and Exclude, stack modes. At 390 the stack-mode picker scrolled the whole panel 12px; nothing moved against anything else)
- [x] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px. (19 panels, `<panel>-before/-after.png` at 1440 and `<panel>-390-…` at 390)
- [x] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed. (World-Editor-Items, named below)
- [x] A changelog fragment covers the author-visible change. (fragment in World Editor Help)
- [x] World and save `.json` shape unchanged. (copy and layout only)

For you: open a shared placeholder row and a dictionary entry and check that they read clearly without the notes.

## Landed

**Kept**

- Stackable, both lines at a fixed height: one is the condition that turns it on, and a varying line stays in every arm.
- Slot Mode, both lines at a fixed height: the choice label does not say how slots are taken.
- Effect Hidden: the label alone reads as off. Stack-mode lines: one line per choice at a fixed height. Both texts, and the tab that is now Modifiers, belong to one-modifier-row-shape 01, which landed first as e0d4f94e74. As agreed with its session, this ticket names that tab's ⓘ for Modifiers.
- Persona Items: the label reads as one persona's, and the line says whoever the player is.
- Dictionary Description: an author would write text for the AI there.
- Item, Effect and placeholder group lines, and the blueprint group line: user story 12.
- An owner's Placeholders tab: a bare name elsewhere breaks, and no heading can hold an ⓘ.
- Body layout keyboard line: the only cue for moving a box by keyboard.
- Copy notice and Shared Row notice, one line each: why fields are locked.
- Missing blueprint notice, by exemption: a status that says why values do not show.
- Warnings, empty states and calls to action: No modifiers yet, isn't Stackable, the worth refusal (shortened), the worth-1 line, Without a Body, Add a slot first, Nothing pins this placeholder, the add and select lines.

**Moved to ⓘ**

- Item State (starting word, who sees it, stacking), Bound (what it stops), Icon (Auto and None).
- Effect Tags (script use), Tell the AI (what it sends, and to which AI), Duration (the fallback), Max Copies (which copy goes; the box reads No limit), Separate by Source (with an example).
- Bodies (the Default rule), Currencies (new items take the first).
- Shared Row (what is locked and why), the owner panel (names and drags).
- Dictionary Name (the prefix; the box reads First Trigger Keyword), Scan Depth (0; the box reads All history), Secondary Keywords (the two switches, from five varying lines), Cover Image (the default cover).
- Trigger Keywords, Activation and Kind already had an ⓘ; each gained its field name.

**Deleted**

- Equipment Settings intro, Equipment Slots, When Empty, the book's Enabled, the Trigger Keywords and Activation lines: the label, the choices or the ⓘ carry them.
- Uses: the box reads Unlimited.
- Item Value and Slots: now a call to action only while the world has no Currency or no slot.
- The Items and Effects definitions on an empty pane: now a line that says to select or add one.
- The Backdrop image shape: added to World-Editor-Items first.
- The template Variable and Draw Weight raw lines are shortened; their ⓘ and the wiki hold the rest. Draw Weight shows only for a Wildcard with two or more values, where its sentence is true.

Trait and stat group lines (GroupManager, StatGroupManager, GroupAiHeadingField) are left to 05, and so are EntityBodyField and the Starting Items lines that entities and locations pass to PlacementsSection. TagsField, shared with the world Overview, is left to 07. The Kind state lines and counts are status. ItemScripts and EffectScripts are left to 04.

**Not verified**

- World-Editor-Items is not re-embedded, so its bundled docs vectors are stale.

**For you**

- Open a shared placeholder row and a dictionary entry and check that they read clearly without the notes.
