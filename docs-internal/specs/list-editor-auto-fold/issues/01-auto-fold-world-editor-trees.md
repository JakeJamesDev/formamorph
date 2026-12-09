# 01: Auto-Fold World Editor Trees

Status: ready-for-agent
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

- [ ] A World Editor tab whose tree fits opens with every group open; a List Editor test with mocked heights covers it.
- [ ] A tree that overflows folds its deepest parent level first, one level at a time, and stops at the top level even when it still overflows; tests cover both.
- [ ] The selected row's groups stay open after the fit; a test covers it.
- [ ] A reveal from another tab opens its target's groups in `auto` mode; a test covers it.
- [ ] A resize refits before the first toggle and changes nothing after a toggle or Collapse All; tests cover both.
- [ ] Collapse All's label matches the fitted tree, and a click moves the tab to `manual`; a test covers it.
- [ ] A typed search shows every match, and clearing it restores the fold; a test covers it.
- [ ] Each tab fits on its own on first show, and switching back keeps the fold left there; a test covers it.
- [ ] A tree over the virtualization threshold fits using the row estimate for unmounted rows; a test covers it.
- [ ] Each guard is proven by reinstating its bug (no held set, refit after a toggle, measure after paint) and seeing the test fail.
- [ ] Nothing new is written to localStorage, the world or the save.
