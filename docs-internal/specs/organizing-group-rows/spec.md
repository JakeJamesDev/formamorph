# Spec: Organizing Group Rows

Status: done
Status note: Closed 2026-11-29: tickets 01 to 02 plus the Q27 to Q32 fold-ins, last landing 07ddbec2e. Review: spec text corrected; three trivial fixes in fe7a0d0ed. Tests green on 2026-11-29; lint red only on gitignored worlds-wip/ files.

An **organizing group** holds only a name and a place in the tree. It has no effect on play or on the AI. A **purpose group** carries authored fields that do. This spec gives organizing groups their own row look so authors can tell the two kinds apart.

## Rulings

- Q1. A group gets the organizing row when it holds only a name and a position: Entity groups, Item groups, Effect groups, and Placeholder groups other than Blueprints. Stat and Trait groups keep the current group row. Locations, dictionaries and currencies have no authored groups and are untouched.
- Q3. An unselected organizing row reads as a section header: muted text color at full opacity. It never uses opacity, so it never reads as disabled.
- Q4. The row shows a right-aligned count of its direct children, items and groups together.
- Q5. The Effect group panel landed with Effects Tab ticket 02 and stays.
- Q10. Copy, X, drag and delete behave as they do today. Delete still promotes the children with no prompt.
- Q11. The Blueprints placeholder group keeps its current row and panel.
- Q12. History reveal gains entries for `items` and `itemGroups`, so an undo or redo Step on either opens the Items tab and selects the record.
- Q13. A click on the row selects the group and opens its panel. The chevron folds. New group, the find bar's Group Name target, and undo reveal select the group as they do today. (Replaces Q2, Q7, Q8 and Q9.)
- Q14. Rename stays in the panel's Group Name field only. (Replaces Q6.)
- Q15. A selected organizing row shows the normal selected highlight.
- Q16. Muted covers the chevron, group icon, label and count. Grip, Copy and X stay as they are. A selected row uses the normal selected styles.
- Q17. The organizing label keeps font-medium. Only the color changes.
- Q18. A folder nested inside the Blueprints group gets the organizing row. Only the Blueprints group itself keeps the current row, and its contents still count as blueprints.
- Q19. An organizing row is one slim line, like the Openings context rows: small text and no 56px floor. Copy and X stay, shrink to fit and drop their outline. Leaf rows and purpose rows keep their height. (User, from the approval frames.)
- Q20. From the prototype: an organizing row is a divider header. A folder icon opens and closes with the group, followed by a small uppercase muted label, a rule running to the count, and the count. The row is short (no 56px floor). (Replaces Q3, Q17 and Q19 for the look.)
- Q21. Organizing rows carry no Copy or X. A selected organizing group's panel puts Delete Group and Duplicate on the left of its frozen footer row. Delete Group still promotes the children with no prompt. (Replaces Q10, Q16 and Q19 for the actions.)
- Q22. A group kind with no duplicate today (Placeholder groups) shows Delete Group alone. The Blueprints group stays as it is.
- Q23. Owner header rows get the divider look too: entity owner rows in the Stats and Traits trees (so the Library tabs too), owner rows in the Placeholders list, and the Openings context rows. Dictionary zone headers stay as they are, because they set prompt position.
- Q24. An owner divider row leads with the owner's own icon (entity, dictionary, location or group), not the folder.
- Q25. The right end keeps what the row shows today: the Stats and Traits entity rows keep Entity, Playable or Custom Persona after the rule. Rows with no meta today show none.
- Q26. Owner divider rows use the same short height as organizing rows. Selection and fold behave as today: Stats and Traits owner rows open the entity panel, Placeholders owner rows open where the owner is edited, and Openings context rows only fold.
- Q27. From the prototype: every divider row puts the grip slot first and the chevron second, so its grip lines up with the grips of the rows at its depth. Openings context rows fold on a click anywhere on the row. Prototype branch `prototype/divider-grip-order` at `244c90e46`.
- Q28. Every `EditorRow` with a chevron puts the grip first too: Stat, Trait, Blueprints and linked groups, dictionary books, and expandable records such as Bodies and Morphie layers. (Extends Q27 beyond divider rows.)
- Q29. A row with no chevron reserves no chevron slot: grip, then its label. The `spacer` lead is gone, in Locations, Placeholders, Openings and Scripts.
- Q30. From the prototype (variant G): every `SortableTree` row draws a group gutter. A one-pixel guide runs down the left under each ancestor group's grip, beside every row in that group, and ends in a short corner on the group's last row. A nested row's selection and hover fill start at its own indent, so the guides beside it stay unbroken. The Dictionary is not covered. Prototype branch `prototype/group-gutter` at `088514514`.
- Q31. The Openings tab joins the other lists: its owner rows draw the group guides and the inset selection, and its context rows are `EditorRow` divider headers that fold on click. No Openings row drags, so none keeps a blank grip slot; the chevron or icon leads (replaces Q27 for this tab).
- Q32. From the prototype (variant A): row action buttons drop their outline and keep the hover fill; Delete still turns into the red chip. Every row with a chevron that is not a divider header, such as a nested Location, Blueprints, a Stat or Trait group, or a dictionary book, draws the divider rule after its name. Prototype branch `prototype/row-buttons` at `3a5be2767`.

## Problem Statement

In the World Editor, a group that only sorts records looks exactly like a group that changes play. A Trait group sets pick counts and sends a heading to the AI. An Item group does nothing but hold items. An author scanning a tree cannot tell which folders matter without opening each one.

## Solution

Organizing groups in the Entities, Items, Effects and Placeholders lists get a quieter row: a short divider header with a folder icon and a count of what is directly inside. They still select, open their panel, fold and drag as before; copy and delete move into the panel's footer. Stat and Trait groups, and the Blueprints placeholder group, keep the current group row, so the stronger look now means "this group does something". Separately, undo and redo on an item or item group now open the Items tab, as they already do for every other list.

## User Stories

1. As an author, I want organizing groups to look quieter than purpose groups, so that I can see at a glance which folders change play.
2. As an author, I want an Item group row to show muted text, so that I read it as a folder heading.
3. As an author, I want an Entity group row to show muted text, so that the Entities list reads the same way as Items.
4. As an author, I want an Effect group row to show muted text, so that the Effects list matches Items.
5. As an author, I want a Placeholder group row to show muted text, so that the Placeholders list matches the others.
6. As an author, I want the Blueprints placeholder group to keep its current row, so that I see that it behaves differently from my own groups.
7. As an author, I want Stat group rows to keep their current look, so that I know they send a heading to the AI.
8. As an author, I want Trait group rows to keep their current look, so that I know they set pick counts and AI headings.
9. As an author, I want an organizing row to show how many records and groups sit directly inside it, so that I know what a folded group holds.
10. As an author, I want the count to cover only direct children, so that it matches what unfolding shows next.
11. As an author, I want a muted row to stay at full opacity, so that it never looks disabled.
12. As an author, I want a click on an organizing row to select it and open its panel, so that I can rename it and read its hint.
13. As an author, I want a selected organizing row to show the same highlight as any other row, so that selection always looks the same.
14. As an author, I want the chevron to fold an organizing group without selecting it, so that I can tidy the tree without changing the pane.
15. As an author, I want to rename an organizing group in its panel's Group Name field, so that there is one place to rename.
16. As an author, I want a new group to select itself and open its panel as it does today, so that I can name it at once.
17. As an author, I want a find bar match on a group name to select the group as it does today, so that Find keeps working.
18. As an author, I want to drag records into, out of and between organizing groups as before, so that the new look costs me nothing.
19. As an author, I want Delete Group and Duplicate in a selected organizing group's panel footer, so that I can still delete and duplicate groups without cluttering the rows.
20. As an author, I want deleting an organizing group to still move its contents up one level, so that I never lose records.
21. As an author, I want an undo or redo of an item change to open the Items tab and select the item, so that I see what changed.
22. As an author, I want an undo or redo of an item group change to open the Items tab and select the group, so that I see what changed.
23. As an author working in Simple mode, I want existing organizing groups to show the new row, so that both modes look alike.
24. As an author in the dark theme, I want the muted row to stay readable, so that headers do not fade into the background.
25. As an author on a narrow pane, I want the count to stay visible when a long group name truncates, so that I can still see what is inside.

## Implementation Decisions

- **One organizing group row.** One shared row-spec helper gives every organizing group the same lead chevron, folder icon by fold state, divider label, rule and count meta, with no row actions (Q20, Q21), so the four trees do not repeat it. Stat and Trait trees and the Blueprints placeholder group do not use it.
- **Shared row stays the renderer.** The helper builds on the existing editor row and SortableTree row spec. No new row component.
- **Count.** The meta slot shows the number of direct children, records and groups together. It hides at zero.
- **Selection unchanged.** The row selects on click, shows the normal selected highlight, and opens the existing group panel. The add-group handlers, the find bar targets and the reveal flow do not change.
- **History reveal.** The slice-to-tab map gains `items` and `itemGroups`, both to the Items tab. `slots`, `bodies`, `placements` and `currencies` stay out.
- **Styling.** Muted text color at full opacity, through the existing text tokens, on a short row (Q20). A selected row uses the standard selected styles, not a muted variant.
- **Footer actions.** Each organizing group panel puts Delete Group and Duplicate in the lead of its frozen detail footer; Placeholder groups show Delete Group alone (Q21, Q22).
- **Design System.** The organizing row is a variant of the group row. The Design System doc and its dev-router showcase gain an entry for it. The user approves light and dark frames before it lands.
- **No data change.** No world, save or export shape change.

## Testing Decisions

- Good tests check what the author sees and can do: row text style, count text, selection and fold. They never check class lists alone or helper internals.
- **Seam 1, SortableTree.** Prior art: the SortableTree tests. An organizing row renders muted with its direct-child count. A click selects it and gives it the selected state. The chevron folds it without selecting.
- **Seam 1, per tree.** Prior art: the TraitTree, PlaceholderList and WorldStatTree tests. One render each for Entities, Items, Effects and Placeholders shows the organizing row. Trait, Stat and the Blueprints group show the purpose row.
- **Seam 2, history reveal.** Prior art: the history reveal tests. An `items` Step and an `itemGroups` Step each reveal the Items tab.
- **Seam 3, the group panel footer.** Prior art: the list adapter tests. On each of the four tabs, a selected organizing group's footer shows its buttons; Delete Group promotes the children and clears the selection; Duplicate opens the copy.
- Each guard fails when its bug returns: remove the helper from one tree, or drop the `itemGroups` entry, and a test goes red.

## Out of Scope

- Inline rename, a pencil button or double-click rename.
- Selection changes, or removing any group panel.
- A delete confirmation.
- History reveal for `slots`, `bodies`, `placements` and `currencies`.
- Stat and Trait group rows.
- Dictionary zone headers (Q23).
- Groups in search results.

## Further Notes

- **Prototype.** Question: what should an organizing row look like, since the landed slim row felt cramped and its bare Copy and X looked off? Verdict: variant F, the divider header with the folder icon on a short row, with the actions in the panel footer (Q20 to Q22). Branch `prototype/organizing-group-rows` at `3dfb8fad1`. Run it with `npx vite --port 5361 --strictPort --force` in its worktree, then open `/?variant=F#dev?modal=worldEditor&tab=items`. The world is `.scratch/ogr/emberwatch-groups.json` in that worktree, loaded through `__fmDev.editWorld`. The footer is wired for Items only.
- The glossary's **Group** is the Locations Canvas frame. "Organizing group" and "purpose group" are working terms in this spec. Adding them to the glossary is the user's call.
- Effects Tab Q16 kept Items out of history reveal. Q12 here closes that gap.
- Frames for approval: `.scratch/frames/organizing-groups-light.png` and `.scratch/frames/organizing-groups-dark.png` at 1280 wide, with an Items tree showing nested organizing groups and one selected.

## Landed

The user approved the final light and dark frames: `.scratch/organizing-group-rows/frames/organizing-groups-light.png` and `.scratch/organizing-group-rows/frames/organizing-groups-dark.png`.

**Not verified**

- Entity, Effect and Placeholder trees in a real browser. Their render tests pass; only the Items tree and the showcase card were viewed.
- Mobile width. The slim row's 24px actions were not tried on a touch screen.
- A real drag over slim rows in a browser.

**For you**

- Drag items into, out of and between groups on the Items tab, and check that the slim rows take the drop well.
- On a phone, check that Copy and X on a group row are easy to tap.

### Second round (Q23 to Q32)

Ticket 02 landed Q23 to Q26 in `3e091a2d8`. The spec session folded Q27 to Q32 in on main, each from an approved prototype: `87ab4421d` and `04f72704b` (grip first, no spacer), `5aba794ed` (group guides), `05efb78b9` (Openings), `07ddbec2e` (row buttons and parent-row rule). Frames: `.scratch/group-gutter/frames/main-sheet.png`, `.scratch/group-gutter/frames/openings-nogrip-sheet.png` and `.scratch/row-buttons/main-sheet.png`.

**Not verified**

- The Library tabs in a browser. They reuse the same trees.
- Long parent names: the rule after the name takes width, so they truncate sooner.
