# Editor Field Help

Status: done
Status note: 2026-12-03, tickets 01-07, last landing 70646e0d9. Review: spec text corrected. 2 gaps deferred to the backlog. Gates green on 2026-12-03.
Spec session: editor-field-help — spec

## Problem Statement

World Editor panels explain themselves. A location's Presence tab puts a wrapped paragraph under Enabled, Unlocked and Locked Text, so the help takes more room than the controls. The same thing happens across the editor: source scans on 2026-12-02 found about 170 help lines, 46 to 68 of them (by how conditionals count) over the Writing Guide's 12-word cap. No test enforces that cap outside Settings, and the Design System asks for a help line under every label.

## Solution

Fields have no help line by default. A short line stays only where the label and control would mislead an author. Detail an author may need moves behind the ⓘ beside the label, and lines that restate the label are deleted. Requirement fields state what an empty list means beside their add control. A test keeps the editor within the cap.

## Rulings

- **Q1. Locked Text** stays in place, disabled while neither the location nor any location above it has an Unlocked requirement. It stays editable if it already has text. An inner location's own text shows while an outer location is locked.
- **Q2. Empty state.** A requirement field with no rows states the result ("Always on", "Never locked") on the same line as "Add a requirement…".
- **Q3. Help rule.** No help line by default. At most one line of 12 words, only where the label and control would mislead an author. Everything else goes behind an ⓘ or is deleted.
- **Q4. Test seam.** One source scan of the World Editor enforces the cap. Help copy does not move to a central table.
- **Q5. Scope.** The whole World Editor in one effort, not only locations.
- **Q6. Nested label.** A location with no rows under a location that has rows for the same gate shows "Follows" and the name of the nearest such location. Otherwise it shows Q2's words. The text is "Follows Harbor", the same for both gates, with the name resolved like other location names. It wraps and is not a link.
- **Q7. Routine label.** A routine with no starts shows its "never applies" warning without "Always applies". The label and the warning share one condition, so they swap exactly.
- **Q8. Script headings** keep their "?" and gain no ⓘ. A fact that help lacks moves into the help topic or the wiki, the Scripts tab's views and each timing included. This replaces the ⓘ in stories 10 and 11 for scripts.

## User Stories

1. As a world author, I want the location Presence tab to show controls without paragraphs, so that I can see the whole tab at a glance.
2. As a world author, I want an ⓘ beside a location's Enabled and Unlocked and an entity's Enabled, so that I can read the full rule when I need it.
3. As a world author, I want an empty requirement list to say "Always on" or "Never locked", so that I know the default without help text.
4. As a world author, I want the empty-state words to fit each field, so that an image says that it always shows and an item says that it can always be equipped.
5. As a world author, I want Locked Text disabled while nothing locks the location, so that I don't write text that never shows.
6. As a world author, I want existing Locked Text to stay editable after I remove the last requirement, so that I can read, change or clear it.
7. As a world author, I want adding the first requirement to move only what sits below it, so that Locked Text and the lists below don't appear and disappear.
8. As a world author, I want entity, location, stat, image, routine, trait and item requirement fields to behave the same way, so that I learn them once.
9. As a world author, I want warnings about self-locking requirements to stay visible, so that I don't build an entity or stat that can't turn back on.
10. As a world author, I want the Scripts, Tools, Options and Openings intros behind the heading's ⓘ, so that the list starts near the top of the panel.
11. As a world author, I want stat, trait and item script explanations behind an ⓘ, so that the code box gets the space.
12. As a world author, I want group and blueprint panels to keep one short line, so that I still know what a blueprint group is for.
13. As a world author, I want the placeholder owner, shared row and copy notes shortened, so that the values are the first thing I see.
14. As a world author, I want dictionary and item fields to show what blank and 0 do in the box or the ⓘ, so that the label stays one line.
15. As a world author, I want lines that only repeat the label gone, so that I don't read the same thing twice.
16. As a world author, I want a safety-relevant consequence to stay visible, so that I never have to open help to avoid breaking my world.
17. As a library author, I want the same changes in the library's entity and dictionary editors where they use the same fields, so that shared fields match.
18. As a touch author, I want help to open with a tap, so that I get it without hover.
19. As a keyboard or screen reader author, I want each ⓘ reachable and the Locked Text state announced, so that I get the same information. Each ⓘ is named for its field.
20. As a new author in Simple mode, I want labels and choice hints to carry the panel, so that fewer lines don't leave me lost.
21. As a maintainer, I want a failing test when a help line passes 12 words, so that the clutter can't return.
22. As a maintainer, I want exemptions in a named list with a reason each, so that a status line isn't mistaken for help.
23. As a maintainer, I want the Design System to state the rule, so that new fields follow it.

## Implementation Decisions

- **Scope of surfaces:** every World Editor panel, its instruments and dialogs, and the fields they share with the library editors. Settings, game panels and Community are outside.
- **What stays visible:** warnings, refusals, errors, status and count lines, true empty states, empty-list calls to action, and choice hints inside menus and segmented options.
- **Deciding a line's fate,** in order:
  1. It restates the label or the visible controls: delete.
  2. An author who reads only the label would build something that breaks: keep one line within 12 words.
  3. It holds a mechanism, a condition or blank behavior: ⓘ. Blank behavior may instead be the box's placeholder text.
  4. Otherwise delete. An ⓘ that only restates its label is not added, so text clutter does not become icon clutter.
- **A line that varies by choice** (such as the slot rule, On Map, Known In and Body lines) stays in every arm or leaves from all. If it stays, it keeps its height across every choice.
- **The ⓘ** is the existing `HintInfo`, beside the label. No new visual pattern for help. It gains an optional field name for its accessible name ("More about Unlocked"); it keeps its `data-hint-info` marker. Tests that query "More info" are updated where a panel gains a second one.
- **ⓘ bodies** are named constants registered in the existing editor help copy test, so its period and em-dash checks apply. Each opens with a lead line, then bullets or short paragraphs.
- **Requirement fields:** the shared requirement rows component takes an ⓘ slot and an empty-state label. The ⓘ renders outside the label element that names the group, before any label-side control such as a link's Reset. The shared gate's hint becomes optional. The shared gate and image-rule fields pass both, and the routine, trait and item callers follow. The empty-state label renders muted after the add control, which keeps its horizontal position when the label leaves. The label describes the add control to a screen reader. It shows only when the list is empty.
- **Empty-state words:** entity "Always on", stat "Always active", image "Always shows", routine "Always applies", item "Always equippable", trait "Always available", and "Always on" for an Automatic or Hidden trait. An ⓘ does not repeat a fact already shown beside the field. That does not remove an empty-state label, so a routine's field shows it even though the list row reads the same. A trait's Requires has no ⓘ; its Mode sentence covers it.
- **Existing ⓘ text is reused:** a stat's Availability ⓘ already defines Enabled, so the stat gate does not add a second one that repeats it.
- **Draft location copy,** to pass the help-line test.

| Field | Empty state | ⓘ |
| --- | --- | --- |
| Enabled | Always on, or Follows *name* | Keeps this location and those inside it on while any requirement is met. A location above can still turn it off. |
| Unlocked | Never locked, or Follows *name* | Lets the player travel here and to the locations inside while any requirement is met. A location above can still lock it. / A player already inside can move around and leave, except into a location with its own lock. A script can still move the player in. |
| Locked Text | | Shows on the player's **List** and **Map** while this location is locked / Leave it blank to show the nearest lock's text, or what unlocks it / The nearest lock is on this location, or on the closest location above whose own requirements lock it |

- **Locked Text disabled:** the shared text field has a read-only mode and no disabled one, and it exposes no accessible state for it. One ticket adds muted styling, `aria-readonly` and a description of why to the shared field. It does not use the existing read-only notice above the field, which would shift the layout. The label row and its buttons keep their space. Whitespace-only text counts as none. The field never becomes read-only while it has focus; the state settles on blur. Focus covers the box, its toolbar, its chip options and its full screen window. The reason shows as the box's placeholder while disabled. The box stays in the tab order. Its Edit full screen button is disabled; Undo and Redo stay usable while they have a step, so an author can take back a clear. The value is never cleared by the change.
- **Order and owners:** the shared requirement rows, the ⓘ and the text field change first, under one owner each, before the panel sweeps.
- **Help text that disappears from the panel** but is the only record of a fact moves to the ⓘ or the matching wiki page first.
- **Design System:** replace the Field help order rule with Q3, and keep the placement rules for a line that stays, the checkbox row included. Show the requirement rows' empty state and ⓘ in the showcase. **Writing Guide:** its help-line test stays the source for wording and the cap. Add one sentence to its two-layer rule for an ⓘ that stands without a line.
- **Wiki:** a wiki edit leaves the bundled docs vectors stale. The ticket that edits a page re-embeds, or says so in its Landed section.
- **No export-shape change.** No stored field is added, renamed or removed.

## Testing Decisions

- A good test reads what an author sees: the control, its state and its accessible name. It does not assert class names.
- **The cap:** one test beside the existing editor help copy test parses a fixed file set: the managers and editor component folders, plus a named list of shared dialogs and fields. An import walk from the editor is not used; it reaches the whole app.
  - It checks `Hint` children and JSX `hint=` and `emptyHint=` props. It does not check object `hint:` keys, which are choice hints.
  - It resolves imported constants, constant record lookups and both arms of a conditional, and skips a component's pass-through of its own `hint` parameter. It counts 12 words, ignoring markup, with each interpolation as one word unless it resolves to a constant, which counts its real words. A slot whose only text is unreadable fails.
  - What it can't resolve fails unless a named exemption covers it, with a reason. Expect 20 to 30 at the start. An exemption that no longer matches fails.
  - Help written as raw text in a helper-styled element is not covered. Review covers it.
  - Prove that it bites by restoring one of the old paragraphs.
- A pending file excuses only its over-cap lines. An unreadable slot needs an exemption even there. An exemption for help text that a sweep must still decide is marked pending, and the close needs none of those either.
- A hint drawn beside every option is a choice hint and exempt. A hint drawn under a control for the selected option only is a varying help line, and its text counts.
- The test runs with every affected-test selection, because the import graph never reaches it.
- The test is added with the rule, carrying the panels not yet swept in a shrinking pending list. The effort closes with that list empty.
- **Requirement fields:** existing component tests gain the empty-state label, its removal at the first row, the ⓘ content, the nested location's "Follows" label, and the routine with no starts.
- **Locked Text:** disabled with no rows and no text, editable with a row, editable with text and no rows, editable with no rows inside a location that has one, and still editable when an author clears the box and types again.
- **Prior art:** the Settings copy test, the source-scan tests such as the Radix single-copy test, and the requirement rows and entity gate tests. Update tests that assert deleted copy, such as the history field pulse, location lock gate and stat enabled gate tests; do not drop their purpose.
- **Visual check** per panel, realistic viewport, through the dev router.

## Out of Scope

- Settings, game, menu and Community copy.
- Renaming labels or rearranging panels beyond the removed lines.
- A show or hide help preference.
- Changing what any gate or Locked Text does in play.
- The Tool editor and its Try It, which Settings and Formaquestion share. The World Editor's own Tools intro is in scope.

## Further Notes

- The sweep's count is from source only and misses some constants, such as the routine Requires, avatar and persona hints. Each panel's ticket re-reads its own files.
- Largest offenders: Scripts (five lines), the shared placeholder row note, the Openings intro, placeholder groups, the placeholder owner note, dictionary scan depth, script boxes.

## Learned While Building

- A varying line kept at one height uses one cell that holds every arm, as the Persona, trait Mode, Slot Mode, Custom Prompt status and link lines do.
- A dropped or shortened line may not state something false for another owner: both Blueprints lines lost what the player never has, which is false for a persona that links one.
- A status line reads the condition play reads. A checked Custom Prompt with no text is not used, so its row says Default.
- Follow-up commits outside the tickets: `99cae871c` (two load races in the gate tests) and `019669d80` (the Custom Prompt row and the import dialog's link line).
- Accepted: Known In sits below Placement and Can Also Go, so it moves when either adds or drops a whole list. Neither control moves its own choices.
- The pending list and the pending mark were scaffolding. Ticket 07 removed both with their support code.
