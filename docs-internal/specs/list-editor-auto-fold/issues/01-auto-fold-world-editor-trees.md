# 01: Auto-Fold World Editor Trees

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus medium: the default for a clear-scope feature the tests check. It copies the Enter World trait nav's fit, but adds a store mode and before-paint measuring across every World Editor tab, so it is more than pattern work.

## What to build

Every World Editor tab's tree opens folded just enough to fit its list, and opens fully expanded when it already fits. The rule is the Enter World trait nav's, reused, not copied (spec: Solution, Implementation Decisions).

- Move the pure fit (`fitCutDepth`) to a place the List Editor can import, with its existing tests.
- The tree collapse store gets `auto` and `manual` modes. A key with no state starts in `auto`; any toggle, Collapse All or Expand All moves it to `manual`; `reset` returns every key to `auto`. Trees and the Collapse All button keep reading one set of closed groups.
- The List Editor measures a tree when it first shows for a key, before paint, and again on resize while that key is `auto`. Unmounted rows in a virtualized list count at the row estimate.
- The ancestors of the tab's selection are held open at fit time. A reveal from another tab adds its target's ancestors and never folds a row back.
- A typed search shows its flat list of matches with no fit and no mode change.
- Changelog: one 👤 fragment in `docs-internal/changelog.d/`, World Editor surface, written from the player's view (long lists open folded to fit).

## Acceptance criteria

- [x] A World Editor tab whose tree fits opens with every group open; a List Editor test with mocked heights covers it. (`WorldEditor.autoFold.test.tsx`: opens a tree that fits)
- [x] A tree that overflows folds its deepest parent level first, one level at a time, and stops at the top level even when it still overflows; tests cover both. (`WorldEditor.autoFold.test.tsx`: folds the deepest level; stops at the top level; Dictionary zones before books)
- [x] The selected row's groups stay open after the fit; a test covers it. (`WorldEditor.autoFold.test.tsx`: holds the selection's groups open)
- [x] A reveal from another tab opens its target's groups in `auto` mode; a test covers it. (`WorldEditor.autoFold.test.tsx`: a Find hit from Items opens Ash Wren's groups, later resizes keep them)
- [x] A resize refits before the first toggle and changes nothing after a toggle or Collapse All; tests cover both. (`WorldEditor.autoFold.test.tsx`: refits before the first toggle; leaves the fold alone after a toggle; Collapse All holds)
- [x] Collapse All's label matches the fitted tree, and a click moves the tab to `manual`; a test covers it. (`WorldEditor.autoFold.test.tsx`: labels Collapse All for the fitted tree; live preview read "Expand all traits" on Emberwatch)
- [x] A typed search shows every match, and clearing it restores the fold; a test covers it. (`WorldEditor.autoFold.test.tsx`: shows every match while a search is typed)
- [x] Each tab fits on its own on first show, and switching back keeps the fold left there; a test covers it. (`WorldEditor.autoFold.test.tsx`: fits each tab on its first show; Q2 in: fits again at another height; Q1 in `TreeFit.test.tsx`: fits again for another tree under the same key)
- [x] A tree over the virtualization threshold fits using the row estimate for unmounted rows; a test covers it. (`WorldEditor.autoFold.test.tsx`: counts unmounted rows at the row estimate)
- [x] Each guard is proven by reinstating its bug (no held set, refit after a toggle, measure after paint) and seeing the test fail. (Each mutation turned its test red, and the restore turned it green: no held set, toggles staying `auto`, a passive-effect measure (caught by `TreeFit.test.tsx`; the World Editor masks it), unmounted rows at 0, no view check, no group frames)
- [x] Nothing new is written to localStorage, the world or the save. (By reading: the fold lives in the store's React state; the diff adds no storage or world write)

## Landed

**Not verified**
- Locations: coming back from the canvas at the same height keeps the old fold. That follows Q2. The canvas is not a tree, so it never refits.
- In the dev preview, `__fmDev.editWorld` swapped a world under an editor that was already open, and Traits kept an open, unfitted tree until a resize. A fresh open fitted before paint. The app closes the editor before it opens another world, so this was not chased.

**For you**
- Open a large world's Traits or Entities tab: it should open folded to fit, with no expanded flash. Frame: `.scratch/list-editor-auto-fold-01/frames/traits-first-show-dark-1024.jpg` (Emberwatch, Traits).
- Dictionary in Advanced mode: check that zones fold before books on a long dictionary.
