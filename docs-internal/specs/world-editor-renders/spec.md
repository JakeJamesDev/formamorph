# Spec: World Editor Renders

Status: done
Status note: Closed on 2026-12-30. Tickets 01–15 landed; the last landing is 11398b76e. Review: one lost write found and fixed (World Option pins, 9cc816ded), tidied in a536df0d3; spec text corrected. 2 gaps deferred to the backlog. Gates green on 2026-12-30.
Spec session: world-editor-renders — spec
Rulings: Q1 to Q5 settled by the user on 2026-12-29. D1 to D13 are technical decisions made in this spec.

One change in the World Editor redraws only the parts that show it. This follows [Game View Renders](../game-view-renders/spec.md), which fixed the same problem in the game view. It continues the context split of [Large World Performance](../large-world-performance/spec.md), ticket 14.

## Problem Statement

Any state change in the World Editor redraws almost all of it: 1,605 of 1,624 components. A tab change, a click in a field, a folded tree group or a typed letter all cost the same. On server-pc in a test, one full redraw takes about 25 ms, and opening the editor takes about 150 ms.

| Action | Full redraws |
|---|---|
| Open the editor | about 6 |
| Change the tab | about 3 |
| Click into a field | 1 |
| Type one letter | 1, then more when the background checks finish |

Our tests pay most for it. The editor's 93 view test files take 585 s on server-pc. In the ten slow files that were profiled, full redraws take 52% of the time (90 s of 174 s).

The causes:

- **One component holds everything.** It keeps the open tab, the selections, the folds, the find bar, the tour, the dialogs and the focused field in its own state, and builds every panel inline.
- **All 14 list tabs run on every change.** Each tab's adapter builds its tree, rows and detail, and then only the open tab is drawn.
- **The world is one value.** The world data context hands every reader all lists at once, so an edit to one stat redraws the readers of entities, items and locations. 75 editor panel files read it, plus some shared hooks.
- **Two more contexts carry whole lists.** The placeholder and dictionary stores that the fields read (23 files) hand out one value each. The placeholder store's value changes on every edit to an entity, an item or a dictionary, so each field that reads it redraws then.
- **Small states sit too high.** The tour offer's anchor, the opened world's id and the focused field each redraw the whole editor, though one small part uses them.

What started each full redraw, by share of the time in six slow files (68.4 s):

| Source | Share |
|---|---|
| World data, context or props, with no state of the editor's own | 19% |
| Tree folds, the automatic fit included | 12% |
| Mount chain: world load, first tutorial, element refs | 11% |
| Tour offer anchor | 9% |
| Opened world id | 9% |
| Focused field | 6% |
| Selections | 5% |
| Open tab | 4% |
| The rest: Test Bench findings, save status, history, sub-tabs and mixed causes | 25% |

## Solution

Authors see no change (Q5). A part redraws only when what it shows changes.

- The editor's own state moves to an **Editor View Store**. The open world's lists move to an **Authored World Store**. Both use the slice store that the game view uses.
- Each part of the editor reads its own values through per-value hooks.
- Only the open tab runs. Its list and its detail are separate parts.
- A permanent test counts redraws and fails when a part redraws for a value it does not show.

## Rulings

| Q | Ruling |
|---|---|
| Q1 | The redraw test is the done bar. Each ticket reports test time and typing speed. No speed number blocks the close. |
| Q2 | Both causes are in scope: the editor's own state and the world data. |
| Q3 | The library's Entity Editor and Dictionary Editor stay out. They keep working on the shared parts. |
| Q4 | The three small redraw fixes and the shorter tour test wait land first, as one ticket. |
| Q5 | Confirmed as a whole: no visible change; the two store names; only the open tab runs, with separate list and detail; the game reads the world as it does today; the redraw test mounts the real editor on desktop and mobile; existing tests keep their steps and assertions; no change to the shape of world files or saves. |

## User Stories

1. As an author, I want a typed letter to redraw only the field, its list, the history pill and the save status, so that typing stays fast in a large world.
2. As an author, I want a tab change to draw only the new tab, so that the editor answers at once.
3. As an author, I want a click into a field to redraw no panel, so that focus never costs a wait.
4. As an author, I want a folded tree group to redraw only its tree, so that folding is quick in a long list.
5. As an author, I want Test Bench findings to update only the Test Bench and its badge, so that background checks do not interrupt typing.
6. As an author, I want the save status to update alone, so that Auto Save never slows my edit.
7. As an author, I want each tab to keep its selection, sub-tab, folds, filter and unsaved drafts when I leave it and return, as today.
8. As an author, I want the caret to stay in place while I type in any field, as today.
9. As an author, I want undo and redo to return to the tab, item, sub-tab and field of the edit, as today.
10. As an author, I want an edit that lands when I leave a field to record the field I left, as today.
11. As an author, I want an item that I delete, or that undo removes, to clear its selection on a hidden tab too, as today.
12. As an author, I want Find to reach every tab, hidden ones included, as today.
13. As an author, I want the Authoring Tour to open each step's tab and field, as today.
14. As an author, I want Take Me There and a Bench finding's Open to land on the right item and field, as today.
15. As an author, I want an open confirm dialog to stay correct while the world changes behind it, as today.
16. As an author on mobile, I want the same gains in the pushed list and detail layout.
17. As an author who edits a world over a running game, I want the game behind the editor to keep its own redraw rules.
18. As a player, I want the game to read the authored world as it does today.
19. As an author with many placeholders, I want an edit elsewhere to leave every chip field alone, so that a panel full of fields stays quick.
20. As an author, I want an import to finish when I leave the Media tab, as today.
21. As an author, I want a rename to show at once in every open part that prints the name, as today.
22. As an author, I want a change from another browser tab to raise the same prompt, as today.
23. As an author who uses the library editors, I want them to look and behave as they do today.
24. As a developer, I want a test that names the part, the layout and the change when a part redraws too often, so that I find the cause at once.
25. As a developer, I want lint to refuse a whole-world read in an editor file, so that the problem cannot return through a new panel.
26. As a developer, I want the editor's test files to run faster, so that the gates and server-pc finish sooner.

## Implementation Decisions

**First ticket: small fixes (Q4)**

- **D1. Three redraw fixes.** The opened world's id is set while the editor renders, not in an effect after it. The tour offer's anchor state moves into a small part around the offer. The focused field and the history place move into a small part of their own.
  - That last part keeps React state and a passive effect. A write on blur and the focus change then still land in one commit, and the recorder reads the old place first. The trial used a delay instead; do not copy it. With this form, the later split replaces nothing.
- **D2. The tour test wait.** The two tour test files hold the clock instead of waiting out the real tip delay. The Translation Notice test is the pattern: it fakes the timers and the date, shows that nothing appears one millisecond early, then lets the tip appear. The product's delay does not change.

**Editor View Store**

- **D3. Contents.** One store exists for each mounted editor; tests make their own. It holds what the editor remembers but never saves:
  - the open tab, the selection per tab, each tab's sub-tab, the open trait, stat and placeholder rows, and the Locations view;
  - tree folds, one value per tree, so one tree's fit redraws only that tree;
  - the list filter, the field a jump asks for, and the find bar's state that another part reads. The query, its options and the replace text stay in the find bar;
  - the Test Bench and tour values that a part shows, the save status, and which dialog is open;
  - a tab's own state that lasts through a tab change today: Tool drafts, the Media filter and its empty frame, search folds, a refused script edit, and the script to focus. Each tab ticket lists every state in its adapter and says where it goes.
  - The Media grouping, Largest First and the Scripts view are store values too, although the device keeps them between visits. The store starts from the saved values, and one place writes each change back. The saved keys and forms stay the same.
  - Each tab's selection, sub-tab and folds are separate values. A part that follows the open tab gets the new tab's value in the same render.
  - State that a component sets while it renders stays React state in that component. The opened world's id and the exit prompt are the two cases.
  - The save status, and whether a tour runs, move with ticket 04. The Test Bench values and the other tour values move with ticket 05. The library links hand out single values from ticket 11 on. The image optimize progress moves with ticket 09, and its run outlives the Media tab as Import Media does. An adapter's own state moves when its tab is split.
  - Refs stay refs. State that one small part alone uses stays in that part.
- **D4. Actions.** The editor's calls (show a tab, select, navigate to a finding or a hit, open Find, leave) read both stores when they run. One context gives them out as one object that is stable for the editor's life. **Game Actions** is the pattern.
  - Save, Auto Save, discard, export, image optimize and the library links are not actions. Each moves with the part that runs it.
  - Until the Authored World Store lands, a call reads the world lists, the dirty flag and the save queue from the last commit.
  - A call that pairs the lists with the world's id, load or saved copy reads all of them from the last commit.

**Authored World Store**

- **D5. The lists live in the store.** Each world list and the overview become one slice each, and the slice's setter replaces the state setter. The dictionaries' state hook takes its state from outside, so the library Dictionary Editor keeps its own. A write applies at once and schedules its readers' redraw in the same batch, so one edit is still one commit. A copy that is published after each commit was rejected: it draws every edit twice and can show old and new values together.
- **D6. The provider stays the owner.** Load, save, the recorder, the dirty check and the per-record writes keep their code and order. The recorder still compares committed values. "Read off the last commit" calls keep that meaning unless a test shows that nothing depends on it.
- **D7. Derived values.** The combined placeholders, their letters and owners, the play lists, the dirty flag and the marker are derived once in the provider. Each reaches its readers from the provider's own render, in its own context, and keeps its identity while it is equal. No effect publishes one.
  - The world's id, its load, its stored flag, the change from another browser tab and the world metadata get per-value reads the same way.
  - Ticket 10 adds the derived values that Effects reads. Ticket 11 adds the rest.
- **D8. Two ways to read.** Editor files use per-value hooks. The game keeps the whole-world hook, which keeps its shape. A component moves over completely in one step and never mixes the two. A lint rule refuses the whole-world hook in editor files once the last one has moved.
  - A file that only writes uses the stable actions context from Large World Performance, and never redraws for the world.
  - Three readers scan the whole world, so they may follow all of it through one live hook: the Test Bench run, the tour run while a tour runs, and the In Game pane, which shows only during a tour. No other editor file uses that hook.
  - A hook that the game and the editor share takes per-value reads too. The game's result stays the same.
  - Ticket 10 moves every shared hook and part that the Effects list or detail runs. Ticket 11 moves the other shared ones.
  - A list that the open tab reads for a name or a picker counts as shown, so a write to it may redraw that tab.
  - A script box counts as a reader of every name that it completes. A write to one of those lists may redraw it.
- **D9. The placeholder and dictionary stores.** Each splits into stable calls and per-value reads. A field reads the vocabulary it shows; the placeholder tree and the dictionary tree read the lists. The library editors provide their own stores through the same interface, so their fields work as today (Q3). The ticket also updates the Placeholder Store entry in the glossary, which names only the write side.
  - Each store gives its calls and each value in a context of its own. A reader of one fact about the world's lists redraws only when that fact changes.
  - A placeholder field reads the pin rows, not the lists that hold them. A pin write reads the lists when it runs.
- Gameplay still never writes the authored world. A library editor still hides the world from everything under it.

**The editor's parts**

- **D10. The shell.** The editor's root draws the layout only: the app bar slot, the section rail, the panels and their sizes, and the mobile layout. These are parts that read their own values: the app bar, the save status, the history pill, the section rail, the find bar, the list, the detail with its palette and footer, the Test Bench, the tour bar, note and In Game pane, and the dialogs.
  - Work that has no face of its own runs in always-mounted parts that draw nothing: the Test Bench run, Import Media, the library links, Auto Save and leaving. Each hands out only the values that a part shows.
  - Import Media keeps running when the author leaves the Media tab. Its prompt still shows only on that tab.
  - The list part draws its toolbar and its footer. On mobile, one part holds the list and the detail and reads whether a detail is open; the shell does not.
  - "This world has hidden data" is a derived yes or no.
  - Until ticket 05, the Test Bench hook runs in a small provider around the shell, not in the root. A part that shows a Test Bench value reads it from that provider's context.
- **D11. The open tab only.** Each tab's adapter splits into a list half and a detail half, and only the open tab's halves are mounted. The **List Editor** keeps its composed form for the library editors (Q3).
  - Each tab supplies two pure rules: whether a selection is still valid, and what replaces it. The rules read the world lists and the tab state they need, such as the Media filter or a Tool draft.
  - Openings falls back to This World. Media falls back to the gallery's last image, or to nothing. Every other tab clears.
  - History and jumps ask about a hidden tab through the same rules.
  - One always-mounted part applies the rules to every tab, in an effect after the commit. It never runs inside a store write, because a write to several lists is half done there.
  - Until a tab is split, its rule file holds an interim check. The check asks the tab's mounted adapter, and runs after each commit of the interim host. The selection and the adapter's answer come from the same commit.
  - The composed List Editor keeps its own clearing for the library editors. In the World Editor, only the always-mounted part clears a selection.
  - An effect that reacts to a changed selection must also work when its tab mounts with that selection. Scripts keeps its last shown selection in the Editor View Store, so a jump from another tab still opens the right view.
  - A tab's confirm dialog is its own part and reads the item when it opens.
    - The dialog holds its pending item itself when only the tab's list opens it. The Editor View Store holds one only when two parts open the same dialog.
  - The Locations tab's entity pick stays React state in one small always-mounted part, which gives it to the canvas and the location panel through a context.
  - A rule may also read the editor's mode, because Simple hides some rows. A change of mode runs the rules again.
  - A tab's toolbar reads only what it draws: the search, the add menu and the folds. It does not run the list half a second time, because that repeats the list's work and gives its local state two copies.
  - All tabs share one toolbar function, which the composed List Editor also calls. It takes no selection and never reads the rows or the tree.
    - Openings is the exception. Its Collapse All needs the parents of a search result, so its toolbar reads the tree. It still does not run the list half.
- **D12. Memo.** The parts in D10 are wrapped in `memo`. Their children get no blanket memo; a child gets one only when a measurement shows it is slow.

**Order and records**

- **D13. Order.** Small fixes; the Editor View Store with the redraw test; the shell and its parts; the tabs, in small groups; the Authored World Store with one tab moved to prove it, which can start once the first tabs are split; the other readers, in batches; the placeholder and dictionary stores; then the lint rule. Each step lands alone with the editor's tests green. The redraw test starts with the parts that are done and grows with each ticket.
  - Until a tab is split, one host for the open tab calls its unsplit adapter and draws its list and detail. Hidden tabs keep running until their own ticket. The redraw test adds a tab's list and detail rows when that tab is split.
- The ticket that adds a store also adds its glossary entry. A new ADR that extends ADR-0023 records both stores and D5's rejected copy.

## Testing Decisions

A good test does what an author does and asserts on what the author sees, or counts redraws. It never asserts on a store's internals.

**The redraw test.** It mounts the real editor in the existing World Editor Bench setup, over real providers. It counts runs of each part's own function, inside its memo, as the game view's panel redraw test does. A child's own redraw does not count. The editor's root counts as the shell, from the first row on. A part that must not redraw has zero runs; a listed part commits exactly once, because React can run a part and discard that run. It runs on desktop and on mobile.

| Change | Parts that redraw, once each |
|---|---|
| Click into another field | none |
| Fold a tree group | the list |
| Select another item | the list, the detail, and on mobile the part that holds them when the detail opens or closes |
| Change a sub-tab | the detail |
| Change to a tab already visited | the section rail, the list, the detail, and the shell when the layout differs |
| Change to a tab for the first time | the same; the list may draw once more to fit its tree |
| Type one letter in a field | the detail, the list that shows the item, the history pill, and the save status when its state changes. Also the open Test Bench, the find bar while a search runs, and the app bar for the world's name |
| Type in Find, before the search runs | the find bar |
| Find moves to a hit | the find bar, and the parts that the new tab, selection or field changes |
| New Test Bench findings | the Test Bench and its badge |
| Change between Simple and Advanced | every part that differs between the modes |
| Type an entity's name while a placeholder field shows | that field does not redraw, unless its vocabulary changes |
| A write to a world list the open tab does not show | the history pill, and the save status when its state changes |

- A part that reads a derived value, such as the combined placeholders, may redraw when that value changes. The ticket that moves the part adds its row.
- The table lists the parts that an author sees. An always-mounted part that draws nothing, such as the Test Bench run or the selection check, may run once when the change writes a value it reads. The row names it with that reason.
  - Apart from the full scans that D8 allows, it reads single values only, and a value it does not read gives zero runs. What it hands out keeps its identity while it is equal, so it redraws no visible part without a change.
- During a tour, any write may also redraw the In Game pane, because it shows prompts built from the whole world.
- A failure names the part, the layout and the change.
- Each row must bite: put one whole-world read or one inline prop back, and the row fails.

**Existing tests are the parity net.** The editor's 93 view test files (1,199 tests) and the panels' own tests keep their steps and assertions. A test helper may change behind the same member names, and a mock may change its target; 36 test files mock the world data module. Each ticket lists what it touched. A test that breaks is a regression, not a test to adjust.

**Risky spots that need their own test before the code moves,** where none exists:

- the caret in a field in the middle of its text
- a write on blur with the history place
- undo across several lists at once
- a deleted item on a hidden tab
- an import that finishes after the author leaves Media
- an unsaved Tool draft kept through a tab change and an edit elsewhere
- a placeholder moved between owners while it is selected
- a jump from another tab to a script in another Scripts view

**Reports (Q1).** Each ticket reports the ten profiled test files on server-pc, before and after, run at the same time.

- The ten are the `WorldEditor.<name>.test.tsx` files named `fieldIdentity`, `authoringTour`, `scriptsTab`, `openingsTab`, `autoSave`, `tourStart`, `scriptSurfaces`, `historyFieldPulse`, `history` and `findFocus`.
- Put the base and the branch in two folders on server-pc with `git archive`. Link `node_modules` from the formamorph clone that the test timing uses there.
- Start both runs together, with two workers each, while no gate run or test timing works. Then move both folders to the server's trash folder.
- A ticket that changes typing also reports the `typing` step of the editor-speed harness. The last recorded typing result there was 264 to 288 ms (p95) at 6x CPU slowdown. Ticket 11 repairs the harness, so its later results do not compare with that one. Each ticket compares its base with its branch. The step types in Entities only, so tickets 12 and 15 report it, and tickets 13 and 14 do not.

## Out of Scope

- The library's Entity Editor and Dictionary Editor (Q3).
- The game's reads of the authored world, and the game view.
- The inside of the Locations canvas and of the tree rows, which Large World Performance covered.
- A state library or a compiler that adds memo by itself. React Compiler was not tested here; the store pattern is already in the app and needs no dependency.
- Translation calls, about 11% of the time in the profiled files. That is a separate cause.
- Any change to world files, saves, defaults or the app version.

## Further Notes

- **What the trial showed.** The three fixes ran on a server copy only. Five test files went from 133.7 s to 118.9 s (11%). Two of the five were slightly slower. All 204 tests passed in both versions. The other editor test files did not run with the fixes.
- **What the tour wait costs.** With the delay at zero, the two tour files went from 29.0 s to 21.6 s and from 12.0 s to 6.1 s. A held clock should give a similar gain; that is not measured.
- **The ten profiled files' share is a ceiling, not a promise.** Some redraws are real work that stays: a new tab must draw once.
- **A false lead.** React's debug stacks looked expensive in one profile. The cost came from the measurement, so there is nothing to fix.
- **What building learned.**
  - A large world also froze the editor for about 20 seconds, when it opened and after each pause in typing. The World Index build for Formaquestion caused it, not a redraw. Two separate commits fixed it (`11fde3fda`, `bbe29936c`).
  - Four tabs had no back arrow on mobile, so an open item hid its list. Ticket 08's tests showed it. A separate commit fixed it (`b26c13788`).
  - The ten profiled test files went from 178 s before ticket 01 to 93 to 95 s after ticket 12, as sums of file times. Test fixes from other work landed in the same days, so not all of the gain is from this effort.
  - The typing step showed no clear change in tickets 11, 12 and 15. The runs of one build differ more than the two builds do. Nobody compared the editor before ticket 01 with the editor after ticket 15.
