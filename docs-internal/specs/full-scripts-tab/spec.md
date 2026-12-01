# Spec: Full Scripts Tab

Status: done
Status note: Closed 2026-11-30, tickets 01–05, last landing ba6928f3c. Review: spec text corrected (Q10 run order, story 27, T05-1). Closed red: electron/llmEngine.test.mjs, src/components/whatsNew/WhatsNewHost.test.tsx, src/views/GameViewer.optionStatRows.test.tsx, src/views/GameViewer.panelRails.test.tsx; none is an effort file.
Spec session: full-scripts-tab — spec

Follows the Script Run Order and Script Surface efforts. Their run rules hold. This effort makes the Scripts tab list every Script home, and makes `order` real for item events and Each Turn.

## Prototype

- **Question:** what should a Scripts tab look like when it lists every Script home?
- **Verdict:** variant C. One animated segmented control with icons, filling the list panel's width, switches the list between four views: Turn, Each Turn, Items and Owners. Group rows are the compact folder rows of the Entities and Items tabs, and they leave no grip slot. Tool rows sit pinned at the top of their timing.
- **Rejected:** A (Turn, Each Turn and Item Events as nested folder groups, with an icon toggle for Owners), B (the three sections under small captions, with a By Timing | By Owner segmented control).
- **Branch:** `prototype/scripts-tab`, last commit `2be3385b0`. Worktree `.claude/worktrees/prototype-scripts-tab`. Launch: `prototype-scripts-tab` (port 5234). Load Emberwatch into the editor, then open `?variant=C#dev?view=mainMenu&modal=worldEditor&tab=scripts`. Each Turn shows demo Effects there, because Emberwatch has none.

## Problem Statement

The Scripts tab promises every script in the world in run order, but it lists only world, stat and trait Scripts (global, entity-owned and Blueprint). Item Scripts, Effect Scripts and World Tool Scripts are missing, so an author has no single place to see what runs and when. An author who wants to change which of an item's scripts runs first at one event, or which Effect ticks first, has no way to do it: the runner ignores `order` for those timings.

The tab's timing groups are plain chevron rows with a reserved grip slot, so they read as indented and draggable. They don't match the compact group rows of the Entities and Items tabs.

## Solution

The Scripts tab lists every Script home: world, stats, traits, entities, Blueprints, items, Effects and World Tools. A segmented control at the top of the list switches between four views:

- **Turn:** the five turn Timings as compact groups, in run order. World Tool Scripts sit pinned at the top of Before the AI, During AI Output or After the AI. A drag reorders inside one Timing.
- **Each Turn:** every Effect's Each Turn scripts, in run order. A drag reorders them.
- **Items:** the five item Timings as compact groups, each with one subgroup per item. A drag reorders inside one item.
- **Owners:** every Script grouped by kind, then by owner. This view never reorders.

The + menu drills in like the Openings tab: kind, then owner, then Timing. The runner reads `order` for an item's Scripts at one event, and for Each Turn across the Effects one entity holds.

## User Stories

1. As an author, I want every Script in my world listed in one tab, so that I can see everything that runs without opening each owner.
2. As an author, I want my items' Scripts in the Scripts tab, so that I can find a When Used script without opening the item.
3. As an author, I want my Effects' Each Turn scripts in the Scripts tab, so that I can see every per-turn script together.
4. As an author, I want my World Tools' Script handlers in the Scripts tab, so that I can see where a Tool's script runs in the turn.
5. As an author, I want a segmented control that switches between Turn, Each Turn, Items and Owners, so that each view stays short.
6. As an author, I want the segmented control to fill the list panel's width, so that it reads as the list's own header.
7. As an author, I want the segments to show icons, so that I can tell them apart when the panel is narrow.
8. As an author, I want the selected view remembered on this device, so that the tab opens where I left it.
9. As an author, I want the Turn view to show the five turn Timings in run order, so that I read the turn top to bottom.
10. As an author, I want Tool rows pinned at the top of their Timing, so that I see that a called Tool runs before the other Scripts.
11. As an author, I want Tool rows to have no grip, so that I don't try to move something the AI's call order decides.
12. As an author, I want to drag a Script inside one turn Timing to change its order, as today.
13. As an author, I want the Each Turn view to list every Effect's Each Turn scripts in run order, so that I can decide which Effect ticks first.
14. As an author, I want to drag an Each Turn script above another, so that poison ticks before regeneration on the same entity.
15. As an author, I want the Items view to group each item Timing by item, so that I see which items react to each event.
16. As an author, I want to drag an item's Script inside its own item and Timing, so that I control which of its scripts runs first.
17. As an author, I want a drag of an item's Script onto another item refused with a short notice, so that I learn that order only holds inside one item.
18. As an author, I want the Owners view to group Scripts by World, Stats, Traits, Entities, Blueprints, Items, Effects and Tools, so that I can find the Scripts of one owner.
19. As an author, I want an entity's own stats' and traits' Scripts under that entity in the Owners view, so that I see everything one entity runs.
20. As an author, I want the Owners view rows to show their Timing, so that I know when each runs.
21. As an author, I want no grips in the Owners view, so that I don't expect to reorder there.
22. As an author, I want group rows that look like the Entities and Items tabs' group rows, so that the editor reads as one tool.
23. As an author, I want group rows with no empty grip slot, so that their chevrons line up with the left edge.
24. As an author, I want a group's count on its row, so that I see how many Scripts it holds while it is collapsed.
25. As an author, I want to select any Script and edit its code in the tab's detail pane, so that I don't need to leave the tab.
26. As an author, I want the detail pane's footer to open the Script's owner, so that I can reach the rest of the owner's fields.
27. As an author, I want a stat's Scripts listed whatever its Enabled rows say, so that I can edit a stat that is off at the moment. (The Off marker left with the Modifier Sentences effort, which moved stat availability onto Enabled rows.)
28. As an author, I want the + menu to let me pick World, Stat, Trait, Item or Effect, then the owner, then the Timing, so that I can add a Script to any home from this tab.
29. As an author, I want only the Timings that home has in the last level of the + menu, so that I can't add a When Equipped script to a stat.
30. As an author, I want an entity's own stats and traits one level down in the Stat and Trait drill-ins, so that I can add to them too.
31. As an author, I want a new Script selected and its box focused, as today.
32. As an author, I want search to find Scripts of every home, so that typing a name finds an item's script too.
33. As an author, I want Collapse All to collapse every group of the current view.
34. As an author, I want a world made before this change to run exactly as before, so that nothing in a shipped world changes.
35. As a player, I want an Effect's Each Turn scripts to run in the order the author set, so that the world plays as written.
36. As a player, I want an item's Scripts at one event to run in the order the author set, so that the world plays as written.
37. As a Formaquestion user, I want Insert to keep writing world Scripts while the Scripts tab is open, as today.

## Implementation Decisions

**Rulings (grill, 2026-11-30):**

- **Q1:** The tab lists items, Effects and World Tools besides today's homes.
- **Q2:** The tab groups by Timing (run order, drags reorder) or by owner (never reorders). Superseded in form by the prototype: four views in one segmented control.
- **Q3:** `order` becomes real for item events (inside one item) and for Each Turn.
- **Q4:** Group rows use the compact folder group rows of the Entities and Items tabs.
- **Q5:** World Tool Scripts sit pinned at the top of their Timing with no grip. The AI's call order decides their order at runtime.
- **Q6:** Item events are grouped by Timing, then by item. A drag stays inside one item.
- **Q7:** Each entity ticks its Effects in their Each Turn scripts' `order`. Copies of one Effect stay together. With no `order`, the current tick order stays.
- **Q8/Q9:** The + menu follows the Openings + menu: kind (World, Stat, Trait, Item, Effect), owner, Timing. Tools stay out. An entity's own stats and traits sit one level down under Stat and Trait.
- **Q10:** The Owners view groups by kind in the editor's tab order, then by owner, with Scripts in run order (corrected at the close: run order, not stored order, so Owners matches the Items and Each Turn views).
- **Q11:** The view choice persists per device the same way the Media tab's grouping does (a persistent local key, never in the world).
- **Q12:** A selected Tool row edits the handler's code in place like any Script, with an Open Tool footer to the Tools tab.

**Rulings (ticket 01):**

- **T01-1:** In Owners, a Blueprint Script's owner level is its Blueprint, the same way Entities groups by entity. Rows keep the stat or trait name in their label.
- **T01-2:** A link override's Script sits under its entity in Owners. Rows under an entity are flat.
- **T01-3:** World Scripts sit directly under the World kind row, with no owner level.
- **T01-4:** A view with no rows shows one Hint line. Ticket 02 keeps it for a world with no item or Effect Scripts.
- **T01-5:** The segment labels may change in the copy pass; the ticket names any change and the rule behind it.
- **T01-6:** A selected kind or owner group row shows the tab's empty-selection hint.
- **T01-7:** In Owners, a row shows its Timing as meta only when its label does not carry it (a named script). An unnamed script's label already ends in its Timing.
- **T01-8:** Turn's group rows show a count of 0 for an empty Timing.
- **T01-9:** A Blueprint Script's owner level is its direct Blueprint group, not the top group.
- **T01-10:** The Each Turn and Items hints from T01-4 stay until ticket 02 fills those views.

**Rulings (ticket 02):**

- **T02-1:** Each Turn lists Effects in Effects-tab order, each Effect's scripts sorted by the run-order sort, so an `order` from ticket 04 already sorts the list.
- **T02-2:** Items lists item subgroups in Items-tab order under each Timing, each item's scripts by the run-order sort. An item shows only under Timings where it has a script. An empty Timing shows 0.
- **T02-3:** Find All Uses of an item, Effect or Tool script goes to its owner's tab, as a stat's does. A selection that lands on the Scripts tab opens Items for an item key, Each Turn for an Effect key and Turn for a Tool or turn key; Owners keeps any key. Insert writes world scripts and opens Turn.
- **T02-4:** In Owners, Tool rows sit directly under the Tools kind row; items and Effects get an owner level each.
- **T02-5:** A Script-handler Tool with blank code is listed. Its row label is the Tool's name, it counts in its Timing, and several Tools in one Timing sit in Tools-tab order.
- **T02-6:** A Tool row's detail edits the handler's code only. Name, timing and Remove stay on the Tools tab. Footer: "Open <Tool>".
- **T02-7:** An item or Effect row's detail is the full script row (name, Timing menu limited to the home's Timings, Remove), with an "Open <owner>" footer.
- **T02-8:** Item and Effect rows have no grip until tickets 03 and 04. A turn script dropped on a Tool row goes to the top of the non-Tool rows; a turn script never sits above a Tool.
- **T02-9:** A Tool row's meta reads "Tool", and its pin icon sits in the lead slot.

**Rulings (ticket 03):**

- **T03-1:** A drop onto another item is refused with "<script> stays with <item>." A drop into another Timing of the same item keeps the Timing notice, which names the Timing menu. A drop on its own Timing's group row reads as a drop onto another item; a drop on another Timing's group row gets the Timing notice.
- **T03-2:** A drop on the script's own item row in the same Timing moves it to the top of that item. A drop on a Timing row or another item's row is refused.
- **T03-3:** The empty-selection hint gains a sentence for item order; ticket 04 adds one for Each Turn.
- **T03-4:** The item run sorts by `order`; the Test Bench's single-script Test Code does not.

**Rulings (ticket 04):**

- **T04-1:** An Effect's tick sorts by the lowest `order` among its Each Turn scripts, blank ones included, in the list and the runner alike. An Effect with none sorts after every ordered one.
- **T04-2:** A drag of one Effect's script between another Effect's scripts moves the dragged Effect's whole block, so the list never splits an Effect and always reads in run order. A drag inside one Effect reorders its own scripts.
- **T04-3:** Inside one tick, an Effect's scripts run by the run-order sort.
- **T04-4:** Copies stay together only through the sort by Effect key. A world with no `order` keeps ledger order exactly.
- **T04-5:** Unordered Effects keep ledger order among themselves, after the ordered ones.
- **T04-6:** A drag writes `order` on every Each Turn script in list order, as one Step.

**Rulings (ticket 05):**

- **T05-1:** The + menu lists global stats and traits (none from Blueprints), only the stat kinds the stat panel gives scripts, whatever their Enabled rows say, each entity's own stats and traits (no link rows or overrides), and every item and Effect.
- **T05-2:** Stat and Trait levels list global records in their group levels, then a separator, then the entities with eligible own records in Entities-tab order. Items and Effects keep their group levels. An owner with nothing is left out; a kind with nothing is disabled; World is never disabled.
- **T05-3:** The Timing level offers the Timings the home's own panel offers. Effect shows its one Timing level, Each Turn.
- **T05-4:** A world, stat or trait script is added last in its whole Timing, as today. An item or Effect script is added last in its own home at that Timing with no `order`, and no other script's `order` is written.
- **T05-5:** The search text names the new script and never filters the drill-in lists.
- **T05-6:** After an add, the view follows T02-3.

**Modules:**

- **The Scripts tab adapter** builds four tree views from one entry list. Today's entry builder (world, stat, trait, entity, Blueprint) gains item, Effect and World Tool entries. Item and Effect entries use the existing item and Effect Script home refs. A Tool entry maps its handler timing through the existing Tool-to-Script timing map.
- **Script writes** extend to item and Effect homes, so the detail pane, drags and the + menu write them through the same edit path as stats and traits. Each write stays one undo Step.
- **The tree scaffold** gets an adapter option that leaves no grip slot: for chevron rows only, or for every row. Tree guides then sit under the group chevrons. The prototype added this as `gripless: 'groups' | 'all'` on the tree adapter and `guidesGripless` on the row.
- **The animated segmented toggle group** gets a `fill` option that stretches its segments to the parent's width, the same as the animated tabs list already does.
- **The + menu** is a drill-in menu built from the Openings + menu's parts (drill rows, owner list, menu levels).
- **The runner:** an item's Scripts at one event run in `order` (the run-order sort used for turn Timings). Effect ticks for one holder sort by their Effect's Each Turn scripts' `order`, stable, with the current order as the tiebreak.
- **Drag refusal** reuses the existing drop refusal notice, with item wording ("stays with <item>").
- **The tab's empty-selection hint** is rewritten for four views; copy follows the Writing Guide. The segment labels Turn, Each Turn, Items and Owners came from the prototype and need a copy pass.

**Save and world shape:** none of the shapes change. `order` already exists on every Script. Item and Effect Scripts start to carry it once an author drags one, which is an additive change to what an exported world holds. No shipped world has `order` on an item or Effect Script, so shipped worlds run as before.

## Testing Decisions

A good test drives the tab or the runner from the outside and asserts what an author or a player sees: rows, their order, the stored `order`, the run order of Scripts. No test reads a row builder's internals.

- **The Scripts tab, through the World Editor bench** (prior art: the existing Scripts tab and script-surface World Editor tests). Each view lists the right rows; Tool rows have no grip; group rows leave no grip slot; a drag inside one item writes `order`; a drag across items is refused; a drag in Owners does nothing; the + menu adds to each kind; the view choice survives a remount.
- **Item event order, through the item Script runner** (prior art: the item Scripts runner tests). Two Scripts of one item at one event run in `order`; with no `order`, stored order.
- **Each Turn order, through the turn commit's Effect ticks** (prior art: the turn commit and Each Turn runner tests). One holder's ticks sort by `order`; copies of one Effect stay together; with no `order`, the current order.
- Each guard is proven by reverting its rule and watching the test fail.

## Out of Scope

- Reordering across items, or across holders for Each Turn.
- Reordering World Tool Scripts, or changing how called Tools run.
- Adding a World Tool or a Blueprint Script from the Scripts tab.
- The owner panels' own Scripts sections (stat, trait, item, Effect panels). They stay as they are.
- Narrow-width folding of the segmented control beyond what the component already does.

## Further Notes

- The prototype's grip and fill changes to shared components live on the prototype branch only. The build rewrites them under tests.

**Learned while building:**

- Ticket 01: the view choice is stored per device under its own key. A selection the shown view cannot list opens Turn; T02-3 refines this per key.
- Ticket 02: the Tool row's code box is the Tools tab's own code box, shared by both tabs. Insert while Owners shows keeps Owners, because Owners lists world scripts.
- Ticket 03: an item run inherits the turn's Scripts tab row order, which lists no item row, so item scripts fell to the unsorted tail in stored order. The item run now sorts its own units by `order` first.
- Ticket 04: a drag writes `order` on each Each Turn script whose place changes, which leaves every row with its list position (T04-6).
- Ticket 05: the + menu places records in tree order before it leaves out ineligible ones, so a record with no stored order never jumps above a sibling group.
