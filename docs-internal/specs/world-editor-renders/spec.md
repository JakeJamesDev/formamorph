# Spec: World Editor Renders

Status: ready-for-agent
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

1. As an author, I want a typed letter to redraw only the field, its list row and the save status, so that typing stays fast in a large world.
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
20. As an author, I want a rename to show at once in every open part that prints the name, as today.
21. As an author, I want a change from another browser tab to raise the same prompt, as today.
22. As an author who uses the library editors, I want them to look and behave as they do today.
23. As a developer, I want a test that names the part, the layout and the change when a part redraws too often, so that I find the cause at once.
24. As a developer, I want lint to refuse a whole-world read in an editor file, so that the problem cannot return through a new panel.
25. As a developer, I want the editor's test files to run faster, so that the gates and server-pc finish sooner.

## Implementation Decisions

**First ticket: small fixes (Q4)**

- **D1. Three redraw fixes.** The opened world's id is set while the editor renders, not in an effect after it. The tour offer's anchor state moves into a small part around the offer. The focused field and the history place move into a small part of their own.
  - That last part keeps React state and a passive effect. A write on blur and the focus change then still land in one commit, and the recorder reads the old place first. The trial used a delay instead; do not copy it. With this form, the later split replaces nothing.
- **D2. The tour test wait.** The two tour test files hold the clock instead of waiting out the real tip delay. The Translation Notice test is the pattern: it fakes the timers and the date, shows that nothing appears one millisecond early, then lets the tip appear. The product's delay does not change.

**Editor View Store**

- **D3. Contents.** One store exists for each mounted editor; tests make their own. It holds what the editor remembers but never saves:
  - the open tab, the selection per tab, each tab's sub-tab, and the Locations view;
  - tree folds, one value per tree, so one tree's fit redraws only that tree;
  - the list filter, the find bar's state and the field a jump asks for;
  - the Test Bench and tour values that a part shows, the save status, and which dialog is open;
  - a tab's own state that lasts through a tab change today: tool and option drafts, the media filter, search folds, a refused script edit.
  - Refs stay refs. State that one small part alone uses stays in that part.
- **D4. Actions.** The editor's calls (show a tab, select, navigate to a finding or a hit, open Find, leave) read both stores when they run. One context gives them out as one object that is stable for the editor's life. **Game Actions** is the pattern.

**Authored World Store**

- **D5. The lists live in the store.** Each world list the data provider holds as React state becomes one slice, and the slice's setter replaces the state setter. A write applies at once and schedules its readers' redraw in the same batch, so one edit is still one commit. A copy that is published after each commit was rejected: it draws every edit twice and can show old and new values together.
- **D6. The provider stays the owner.** Load, save, the recorder, the dirty check and the per-record writes keep their code and order. The recorder still compares committed values. "Read off the last commit" calls keep that meaning unless a test shows that nothing depends on it.
- **D7. Derived values.** The combined placeholders, their letters and owners, the play lists, the dirty flag and the marker are derived once in the provider. Each gets its own per-value read and keeps its identity while it is equal, as today.
- **D8. Two ways to read.** Editor files use per-value hooks. The game keeps the whole-world hook, which keeps its shape. A component moves over completely in one step and never mixes the two. A lint rule refuses the whole-world hook in editor files once the last one has moved.
  - A file that only writes uses the stable actions context from Large World Performance, and never redraws for the world.
  - A hook that the game and the editor share takes per-value reads too. The game's result stays the same.
- **D9. The placeholder and dictionary stores.** Each splits into stable calls and per-value reads. A field reads the vocabulary it shows; the placeholder tree and the dictionary tree read the lists. The library editors provide their own stores through the same interface, so their fields work as today (Q3).
- Gameplay still never writes the authored world. A library editor still hides the world from everything under it.

**The editor's parts**

- **D10. The shell.** The editor's root draws the layout only: the app bar slot, the section rail, the panels and their sizes, and the mobile layout. These are parts that read their own values: the app bar, the save status, the history pill, the section rail, the find bar, the list, the detail with its palette and footer, the Test Bench, the tour bar, note and In Game pane, and the dialogs.
- **D11. The open tab only.** Each tab's adapter splits into a list half and a detail half, and only the open tab's halves are mounted. The **List Editor** keeps its composed form for the library editors (Q3).
  - "Does this list hold this item" becomes a pure read of the world lists, so history and jumps can ask about a hidden tab.
  - A store watch clears a selection whose item is gone, on hidden tabs too.
  - A tab's confirm dialog is its own part and reads the item when it opens.
- **D12. Memo.** The parts in D10 are wrapped in `memo`. Their children get no blanket memo; a child gets one only when a measurement shows it is slow.

**Order and records**

- **D13. Order.** Small fixes; the Editor View Store with the redraw test; the shell and its parts; the tabs, in small groups; the Authored World Store with one tab moved to prove it; the other readers, in batches; the placeholder and dictionary stores; then the lint rule. Each step lands alone with the editor's tests green. The redraw test starts with the parts that are done and grows with each ticket.
- The ticket that adds a store also adds its glossary entry. A new ADR that extends ADR-0023 records both stores and D5's rejected copy.

## Testing Decisions

A good test does what an author does and asserts on what the author sees, or counts redraws. It never asserts on a store's internals.

**The redraw test.** It mounts the real editor in the existing World Editor Bench setup, over real providers. It counts runs of each part's own function, inside its memo, as the game view's panel redraw test does. A child's own redraw does not count. It runs on desktop and on mobile.

| Change | Parts that redraw, once each |
|---|---|
| Click into another field | none |
| Fold a tree group | the list |
| Select another item | the list, the detail |
| Change a sub-tab | the detail |
| Change the tab | the section rail, the list, the detail, and the shell when the layout differs |
| Type one letter in a field | the detail, the list that shows the item, and the save status and history pill when their state changes |
| Type in Find | the find bar |
| New Test Bench findings | the Test Bench and its badge |
| Change between Simple and Advanced | every part that differs between the modes |
| Type an entity's name while a placeholder field shows | that field does not redraw, unless its vocabulary changes |
| A write to a world list the open tab does not show | none |

- A part that reads a derived value, such as the combined placeholders, may redraw when that value changes. The ticket that moves the part adds its row.
- A failure names the part, the layout and the change.
- Each row must bite: put one whole-world read or one inline prop back, and the row fails.

**Existing tests are the parity net.** The editor's 93 view test files (1,199 tests) and the panels' own tests keep their steps and assertions. A test helper may change behind the same member names, and a mock may change its target; 36 test files mock the world data module. Each ticket lists what it touched. A test that breaks is a regression, not a test to adjust.

**Risky spots that need their own test before the code moves,** where none exists: the caret in a field in the middle of its text, a write on blur with the history place, undo across several lists at once, and a deleted item on a hidden tab.

**Reports (Q1).** Each ticket reports the ten profiled test files on server-pc, before and after, run at the same time. A ticket that changes typing also reports the `typing` step of the editor-speed harness. The last recorded typing result there was 264 to 288 ms (p95) at 6x CPU slowdown.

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
