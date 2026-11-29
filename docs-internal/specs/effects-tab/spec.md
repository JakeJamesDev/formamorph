# Spec: Effects Tab

Status: done
Status note: Closed 2026-11-29: tickets 01–02, last landing 82dc29729. Review: spec text corrected; closed with a gap: rendered drag-into-group and nest tests are helper-only (Testing Decisions, seam 1). Closed red: lint fails on 31 errors, all in worlds-wip; tests fail 9 in 6 docs files from a stale Vitest module cache, and those files pass with the cache off.
Spec session: effects-tab — spec

Follows the closed Effects spec (`docs-internal/specs/effects/`). Its rulings stand; this spec owns only the rulings below. Combat-wide rulings live in `docs-internal/designs/combat/design.md`.

## Rulings

- Q1. The Effects tab uses the list-and-detail layout of Items and Traits: a list on the left, one Effect in the detail pane. The one-page accordion goes.
- Q2. A new World Editor tab group, **Combat**. It holds Effects now; Combat and Skills join it when they are built. The group and the later Combat tab share the name.
- Q3. The Combat group sits after Content: Content, Combat, Vocabulary, Logic.
- Q4. The Effects tab shows in Simple mode.
- Q5. An Effect's detail pane has three tabs: **Profile** (Name, Description, Tags, Hidden, Tell the AI, Duration, When Applied Again, Max Copies), **Changes** (Stats, Traits), **Scripts** (Advanced only, as on the Item panel).
- Q6. The Effects list supports groups, as the Items list does.
- Q7. The Item panel's Effects tab keeps its name.
- Q8. Effect groups copy the Item group shape: a world-level `effectGroups` list of nested groups (`parentId`, `order`), and `groupId` and `order` on each Effect.
- Q9. This work is its own spec. The Effects spec stays closed.
- Q10. In the item's After Use Effects hint, "Effects" is a link that opens the Effects tab.
- Q11. The find bar gains Effect targets: Name, Description and Tags open Profile; script name and code open Scripts (Advanced only). Replace writes through the Effect update, as for items.
- Q12. No Test Bench rule or finding names an Effect yet. The Effects tab joins the bench's reveal sections so a later finding can land there; no new rule.
- Q13. The Effect element icon is the Hourglass the pinned row used.
- Q14. The After Use hint names both the tab and its section, so it reads clearly from the Item panel's own Effects tab. Final wording follows the Writing Guide.
- Q15. Changelog: no new line. The ticket writes no fragment; the spec session rewrites the three unreleased lines that place Effects in the Items tab, on main, right after the landing.
- Q16. The undo and redo reveal opens the Effects tab for an Effect change. Items stays out of this effort.
- Q17. Effect fields keep their current controls (plain name input with the rename offer, no placeholder name field); only their layout changes.
- Q18. Groups in Simple mode match Items: Add Group shows only in Advanced, and existing groups still show in the tree.
- Q19. Author-facing Effect lists (the After Use select, Test Bench, script completions) follow tree order, still flat. Play order does not change.
- Q20. The find bar gains a Group Name target for Effect groups, as for item groups.
- Q21. Effects search results show in tree order with no drag grip. Reorder and regroup happen in the tree only. The Items search drag, which moves nothing under tree order, is a separate fix.

## Problem Statement

Effects live inside the Items tab, as a pinned row next to Equipment and Currencies. Skills will apply Effects too, so an author looking for them under Items is looking in the wrong place once Skills exist. The pinned row opens one long page where every Effect is an accordion row with about eleven fields. A world with many Effects becomes a long scroll, and there is no way to sort them into folders, search them, or see one Effect on its own.

## Solution

Effects get their own **Effects** tab in a new **Combat** section of the World Editor, after Content. It works like the Items tab: a list of Effects and groups on the left, the selected Effect on the right. The detail pane splits the fields into Profile, Changes and Scripts tabs. Authors can make groups, nest them, and drag Effects between them. The Effects row leaves the Items list. An item's After Use Effects hint links straight to the new tab.

## User Stories

1. As an author, I want Effects in their own tab, so that I find them where Skills and Combat will also live.
2. As an author, I want a Combat section in the editor's section list, so that combat-related tabs sit together.
3. As an author, I want the Combat section right after Content, so that it sits with the other world-building tabs.
4. As an author in Simple mode, I want to see the Effects tab, so that I can make the Effects my items apply.
5. As an author, I want the Effects tab to list every Effect by name, so that I can scan them at a glance.
6. As an author, I want each list row to show the Effect's duration, so that I can tell a permanent blessing from a short poison without opening it.
7. As an author, I want to select an Effect and see only its fields, so that a long list does not get in my way.
8. As an author, I want to add a new Effect from the list toolbar, so that making one works as it does in Items.
9. As an author, I want a new Effect selected as soon as I add it, so that I can name it at once.
10. As an author, I want to duplicate an Effect, so that a strong and a weak variant start from the same rows.
11. As an author, I want to delete an Effect from the list, so that I can remove one I no longer use.
12. As an author, I want to search the Effects list, so that I can find "Poisoned" among fifty Effects.
13. As an author, I want to drag Effects to reorder them, so that I control their order.
14. As an author, I want to make an Effect group, so that I can keep poisons, curses and blessings apart.
15. As an author, I want to nest groups, so that "Poisons" can sit inside "Debuffs".
16. As an author, I want to drag an Effect into or out of a group, so that I can sort existing Effects.
17. As an author, I want to rename and delete a group, so that my folders stay tidy.
18. As an author, I want deleting a group to work as it does for item groups, so that I am never surprised by what happens to its Effects.
19. As an author, I want to collapse and expand groups, so that a big list stays short.
20. As an author, I want the Profile tab to hold the Effect's identity, visibility and timing fields, so that I set up who sees it and how long it lasts in one place.
21. As an author, I want the Changes tab to hold the stat and trait rows, so that what the Effect does sits apart from how it is named.
22. As an author in Advanced mode, I want a Scripts tab with the per-turn script, so that damage over time has room to write.
23. As an author in Simple mode, I want the Scripts tab hidden, so that the Effect panel matches the Item panel.
24. As an author, I want the detail tab I chose to stay open when I select another Effect, so that I can compare the Changes of several Effects in a row.
25. As an author, I want "Effects" in an item's After Use Effects hint to open the Effects tab, so that I can make a missing Effect in one click.
26. As an author, I want Find All Uses on an Effect's script to open the Effects tab, select that Effect and show its Scripts tab, so that I land on the line.
27. As an author, I want renaming an Effect to keep offering the script rename, so that renames still don't break my world.
28. As an author, I want the editor's find bar to open the right Effect and tab for a match, so that search works in the new tab as in others.
29. As an author, I want the Test Bench to keep working for Effects, so that I can still check an Effect without playing.
30. As an author, I want the Effects row gone from the Items list, so that Effects live in one place.
31. As an author, I want my Effects' groups and order saved in the world file, so that they come back the same after export and import.
32. As an author, I want a world with no Effect groups to load with every Effect at the top level, so that existing worlds open the same.
33. As an author on a narrow screen, I want the Effects tab in the mobile Sections bar under Combat, so that I can reach it on any device.
34. As an author, I want the help guide to describe Effects in their new tab, so that the guide matches the editor.

## Implementation Decisions

- **Tab registry.** The World Editor tab groups gain `combat`, between `content` and `vocabulary`. The tabs list gains `effects` in that group, not Advanced only, with the Effect element icon. The desktop rail and the mobile Sections bar render from this registry, so neither needs its own change.
- **Effects list adapter.** A new World Effects list adapter, the same kind of List Editor adapter as the Items one: the group tree, a flat sortable search over Effects, and the group or Effect panel. The host World Editor holds the selection, the tree's collapse state and the detail tab, as it does for Items.
- **Pinned entry removed.** The Items adapter drops its pinned Effects entry and the selection id that pointed to it. Equipment and Currencies stay.
- **Effect panel tabs.** A new Effect panel tab registry, like the Item one: `profile`, `changes`, `scripts` (Advanced only), with a field-to-tab map for the find bar. It is the source for the dev-router ledger and the surface labels, guarded the same way.
- **Effect panel.** The fields of today's expanded Effect row move into the panel, one group per tab, as listed in Q5. The fields keep their labels, hints and behavior. The accordion row component and its card-collapse state go.
- **Effect group panel.** A group panel for Effect groups, matching the Item group panel.
- **Group tree.** An Effect group tree helper on the shared group tree module, matching the Item group tree helper: flatten for the list, root count, duplicate a node, delete a group with the Item rule for its children.
- **Data shape.** `World` gains optional `effectGroups: EffectGroup[]` (absent = none). `EffectGroup` has `id`, `name`, `parentId` (null = top level) and optional `order`. `Effect` gains optional `groupId` (null or absent = top level) and optional `order`. GameDataContext gains `effectGroups`, its setter and an add-group action, as for items.
- **No migration code.** Effects are not in a released build, so the new fields need no compat or migration. A world without them loads with every Effect at the top level, in its current order.
- **Item hint link.** The After Use Effects hint on the Item panel's Effects tab links to the Effects tab, using the editor's existing in-editor navigation.
- **Navigation targets.** The code-use reveal and the find bar resolve an Effect to the `effects` tab, the Effect's id and the right detail tab (`scripts` for script uses). The Test Bench's reveal sections include the Effects tab, for a later Effect finding (Q12). The undo and redo reveal opens it too (Q16).
- **Dev routes and surfaces.** The `effects` World Editor tab and its three panel tabs get dev-router entries and surface labels. The authoring tour needs no new step; any step that names the Items tab for Effects changes to the new tab.
- **Docs.** The glossary entry for Effect stops saying Effects live in the Items tab. The wiki's Items page drops the Effects section, and a World Editor page for Effects takes it. The world format page documents `effectGroups`, `groupId` and `order`.
- **Changelog.** Effects are unreleased, so the tab move folds into the existing In Progress Effects lines rather than adding one (Q15). Groups are a new capability and get their own line under Effects.

## Testing Decisions

- A good test drives what an author does and asserts what the editor shows or what the world holds. It never asserts component internals or adapter internals.
- **Seam 1, the rendered World Editor** (main seam). Prior art: the World Editor Items tab tests and the panel test bench. It covers: the Combat group and Effects tab in both modes; the Items list without an Effects row; add, select, duplicate, delete, search and reorder; make, nest, rename and delete groups and drag Effects into them; the three detail tabs and Scripts hidden in Simple; the detail tab kept across selections; the item hint link opening the tab; Find All Uses landing on the Effect's Scripts tab; the find bar opening the right Effect and tab.
- **Seam 2, the Effect group tree helper.** Prior art: the Item group tree tests. Pure input-to-output cases for flatten, root count, duplicate and group delete.
- **Seam 3, the world round trip.** Prior art: the existing world load and export tests. A world with nested Effect groups keeps `effectGroups`, `groupId` and `order` through export and import. A world without them loads with all Effects at the top level.
- The dev-router and surface-label drift guards cover the new tab registries; they need entries, not new tests.
- Each guard must fail when its bug returns: reinstate the pinned Effects row, drop `effectGroups` on export, or point the reveal at the old tab, and see the test fail.

## Out of Scope

- The Combat and Skills tabs. They join the Combat group in their own efforts.
- Any change to how Effects behave in play: durations, stacking, the tick script, the narrator chip, the player panels.
- Renaming the Item panel's Effects tab (Q7).
- Effect pickers that show group paths. The item's After Use Effect select stays a flat list.
- Hiding the Combat group when a world has combat off. That belongs to the Combat effort.

## Further Notes

- ⚠️ **Export shape change:** `effectGroups` on the world, `groupId` and `order` on each Effect. Additive, and on an unreleased type.
- The Item panel keeps its Effects tab name, so "Effects" names both that panel tab and the new top-level tab. Copy that points to the top-level tab should name it in a way that reads clearly from the Item panel.
