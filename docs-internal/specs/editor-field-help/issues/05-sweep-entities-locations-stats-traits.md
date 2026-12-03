# 05: Sweep Entities, Locations, Stats And Traits

Status: ready-for-human
Blocked by: 01, 02, 03
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium

## What to build

The entity, location, stat and trait panels, their groups, routines, relationships, mirrors and the library's entity editor show controls without paragraphs. Blueprint groups keep one short line.


Read every help line in these panels, constants and conditional arms included, and decide its fate by the spec's order: delete, keep one line within 12 words, or ⓘ. Keep warnings, refusals, status lines, empty states, calls to action and choice hints. Move a fact that has no other record to the ⓘ or its wiki page before you delete its line. An ⓘ uses the existing `HintInfo` and section heading, with a field name, and its body is a registered constant. A line that varies by choice stays in every arm at a fixed height, or leaves from all. Script lines belong to ticket 04.

## Acceptance criteria

- [x] Every help line in scope has a decided fate, listed in the Landed section as kept, moved to ⓘ, or deleted, with the reason for each kept line. (the lists below)
- [x] The ticket's files are gone from the cap test's pending list, and its four pending exemptions (StatManager, TraitManager, TraitLinkPanel, TraitAvailabilityRule) are decided. (StatManager and TraitManager kept as status lines, the other two removed; StatManager's pending line stays for 04's script lines, as the spec session ruled, if 04 lands second; cap test green, and red with the old Blueprints paragraph back)
- [x] Each ⓘ is named for its field and its body is registered in the editor help copy test. (DOM read of every `data-hint-info` name at 390; Distance by the ConnectionInspector test, Body by the EntityBodyField test, Sheltered by source; editorHelpCopy test)
- [x] No choice moves when a selection changes a varying line: positions measured across every selection, by DOM read. (Playwright read at 1440 and 390: Persona, Placement, On Map, Can Also Go, Known In, the canvas card and the location's editor, trait Mode, Starts and In Game. Only Known In below moved, when Placement or Can Also Go adds or drops a whole list)
- [x] Before and after frames per panel, `.scratch/frames/<panel>-before.png` and `-after.png`, dark theme, one desktop width and 390px. (25 panels, `<panel>-…` at 1440 and `<panel>-390-…` at 390; the library entity editor at 1440 only)
- [x] Wiki pages a moved fact touches are updated, and re-embedded or named in Landed. (World-Editor-Entities, World-Editor-Traits, named below)
- [x] A changelog fragment covers the author-visible change. (fragment in World Editor Help)
- [x] World and save `.json` shape unchanged. (copy and layout only)

For you: edit one entity, one stat and one blueprint group and check that they read clearly without the lines.

## Landed

**Kept**

- Persona, four lines at one height: the choices do not say who plays the entity.
- "Lets the player start at any start location as this entity": Placement's random pick would mislead there.
- "Pick the location it starts at": empty state. "Plays as the player…": why Placement and Known In are gone. "Only one entity can be the Custom Persona": refusal.
- On Map, one constant line: Once Met needs a Stranger Name to work.
- Relationships: the label does not say whose role the box takes.
- Entity group line, and the trait and stat Blueprints lines: user story 12. Both Blueprints lines dropped what the player never picks or has, which is false for a persona that links one.
- Show Heading to AI: the label reads as if clearing it hides the group's traits or stats. Moved inline after the caption, by the checkbox-row rule.
- Trait Mode, one line per Mode at one height: it stands in for an ⓘ on Requires.
- Canvas card lines: a gesture with no other cue. The Routine lines share one cell and Edit Full Screen's row keeps its space.
- Select lines (an entity, a trait), the empty stat and trait lists, No entity can be here, Busy all day, Add items first, Add a Body: instructions and empty states. The entity's empty trait list is shortened.
- Avatar, only while there are no Avatars: call to action.
- previewHint on stats and traits, a permanent exemption: a status that says why there is no preview.

**Moved to ⓘ**

- Placement (with what several starts mean), On Map, Known In, Can Also Go: one ⓘ each, every choice in it.
- Start Locations (with what blank does), Known Here, Body, AI-Facing Summary (with what blank does), Automatic Links, Pick Count, a trait's Owned by, stat Sliders and Colors.
- Starting Location, Sheltered, Distance and Availability had an ⓘ; each gained its field name. Sheltered and Distance joined the copy test.

**Deleted**

- Pronouns, Starting Items on entities and locations, Follows the Player, Entities Here, the Connections intro, Prevent AI Changes, the trait group's Player-Facing Description, a link's Enabled by Default: the label, the choices or the wiki carry them.
- Quote Color: added to World-Editor-Entities first.
- The stat Availability line: its ⓘ defines both words.
- The Starts and In Game halves of the trait sentence: the rows above say them.

Script lines on stat and trait panels, and Openings, are 04's.

**Not verified**

- World-Editor-Entities and World-Editor-Traits are not re-embedded, so their bundled docs vectors are stale.

**For you**

- Edit one entity, one stat and one blueprint group and check that they read clearly without the lines.
