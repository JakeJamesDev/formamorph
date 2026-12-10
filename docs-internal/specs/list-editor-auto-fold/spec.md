# Spec: List Editor Auto-Fold

Status: done
Status note: Closed 2026-12-10. Tickets 01 to 03, last landing d5294b8fc. Review: spec text corrected; ticket 03 opened and landed for a rigged startup test; 2 gaps and 3 mutant survivors deferred to the backlog. Gates green on 2026-12-10.
Spec session: list-editor-auto-fold — spec

## Problem Statement

Every List Editor tree opens fully expanded: the World Editor tabs, and the trees in the Entity Editor and Dictionary Editor modals. In a large world, a tab like Entities or Traits opens as a long scroll of every group's rows. Authors click Collapse All on every visit before they can find anything. A player reported doing this each time and asked for a setting to open the tabs collapsed.

The tree's collapse state is kept only while its host stays mounted. That is correct: a remembered fold would hide rows the author added since. But the start state ignores how much room the list has.

## Solution

A tree that would scroll opens folded just enough to fit. A tree that fits opens fully expanded, as today. This is the rule the Enter World trait nav already uses:

- The fit folds the deepest parent level first, one level at a time, until the visible rows fit the list's height. It stops at the top level even when the list still scrolls.
- The selected row's parents stay open.
- Until the author toggles a group or clicks Collapse All, a resize fits the tree again. After that, the author's fold is theirs for the rest of the visit.

No setting is added. The fit decides the start state.

## User Stories

1. As an author with a large world, I want a World Editor tab to open folded when its tree would scroll, so that I see the top of the tree without clicking Collapse All.
2. As an author with a small world, I want a tab whose tree fits to open fully expanded, so that nothing I could see is hidden.
3. As an author, I want the deepest groups folded first, so that the top-level groups stay open when only a few rows overflow.
4. As an author with a very large world, I want the fit to stop at the top level, so that I still see every top-level group even when they alone overflow.
5. As an author, I want the group that holds my selected row to stay open, so that the row I was working on is visible when I come back to the tab.
6. As an author who follows a link to a row in another tab, I want that row's groups opened, so that the reveal still lands on the row.
7. As an author, I want a resize of the window or of the list panel to refit the tree before I touch it, so that the start state matches the room I end up with.
8. As an author who has toggled a group, I want later resizes to leave my fold alone, so that the tree never moves rows under my cursor.
9. As an author who has clicked Collapse All or Expand All, I want that choice to hold for the visit, so that the fit never undoes it.
10. As an author, I want each tab to fit on its own the first time I open it in a visit, so that a long tab and a short tab each start right.
11. As an author who comes back to a tab in the same visit, I want the fold I left, so that switching tabs does not reset my work.
12. As an author who reopens the World Editor, I want a fresh fit, so that the tree reflects the world as it is now.
13. As an author typing a search, I want the flat list of matches unaffected by the fold, so that every match shows.
14. As an author who clears a search, I want the tree back in the fold it had, so that searching does not change it.
15. As an author editing an entity's traits, stats or placeholders in the Entity Editor modal, I want the same fit, so that every tree behaves one way.
16. As an author editing a dictionary in the Dictionary Editor modal, I want the same fit for its entries and placeholders, so that a long dictionary opens readable.
17. As an author who switches the modal to another entity or dictionary, I want its trees fitted fresh, so that the new record starts right.
18. As an author who adds a row while the tree is still in its fitted state, I want the new row visible and selected, so that adding never hides what I just made.
19. As an author, I want no flash of a fully expanded tree before it folds, so that the list does not jump on open.
20. As an author on a narrow window where the list panel shows below the detail, I want the fit measured against the room the list really has, so that the result matches what I see.
21. As an author with a tree of more than 200 rows, I want the fit to work even though only the rows near the view are mounted, so that the largest worlds get the benefit most.
22. As an author, I want the Collapse All button's label to match the fitted tree, so that one click does what the label says.

## Implementation Decisions

- **One rule, from Enter World.** The fit reuses the pure `fitCutDepth`: rows with depth, parent flag, ancestor ids and height; a fixed height; the available height; a held set. It is not copied. It lives in a shared tree-fit module with its tests, and Enter World imports it from there.
- **One measuring component.** A `TreeFit` component in the List Editor does the measure and the fit for every tree, World Editor tab and modal alike.
- **The collapse store owns the mode.** The tree collapse state gains the same two modes Enter World uses: `auto` (a cut depth plus the held ancestors) and `manual` (an explicit set of closed groups, as today). A key with no state starts in `auto`. Any toggle, Collapse All or Expand All moves the key to `manual`. The store's `reset` returns every key to `auto`.
- **The closed set stays the tree's one input.** Trees and the Collapse All button keep reading a set of closed parent ids. In `auto` mode the store derives it from the cut and the held set. Tree components do not learn about the modes.
- **Held rows.** The fit holds open the ancestors of the tab's selection at fit time. A reveal from outside adds the target's ancestors to the held set in `auto` mode, as Enter World does for a page change. A later refit holds only the selection's ancestors at that time, as Enter World's does (close ruling). Reveals go through a `reveal()` on the tree collapse handle, so a reveal does not move the key to `manual`.
- **Measuring is the List Editor's job.** The List Editor host measures once when a tree first shows for a key, before paint, and again on resize while the key is in `auto`. The available height is the list's scroll viewport. The fixed height is everything in that viewport that is not a tree row.
- **Unmounted rows.** Above the virtualization threshold, rows off screen are not in the DOM. The fit uses each mounted row's measured height and the virtual list's row estimate (row height plus gap) for the rest.
- **One key, several trees (Q1).** Some keys show more than one tree (the Scripts tab's views, the Locations tab's tree and canvas). While the key is `auto`, a view switch that shows a different tree refits it. In `manual`, a view switch changes nothing.
- **Returning to a tab (Q2).** A key still in `auto` refits when its tab shows again if its list viewport height differs from its last fit. The same height keeps the fold. A `manual` key never refits.
- **Dictionary nesting (Q3).** Books are depth 0 and zones (Before/After) depth 1, so the fit folds zones first, then books. The Book panel fits the same way under the same key. A group's frame (its header and border) is measured as a body row that folds with its group.
- **Modal record switch.** Each modal resets its collapse store in the same batch that seeds the new record. A reset on the id change alone would fit the old record's tree before a stored record's async load lands.
- **Search.** While a search is typed, the List Editor shows a flat list, so no fit runs and the mode does not change.
- **Surfaces.** Every List Editor tree that has a Collapse All button: the World Editor tabs and the Entity Editor and Dictionary Editor modals. The separate Collapse All lists that are not trees (bodies, connections, openings, placeholder values) are unchanged.
- **One changelog entry.** Ticket 02 lands no changelog change. After it lands, the spec session widens ticket 01's lead to name the Entity and Dictionary editors.
- **No stored setting, no export change.** Nothing is written to localStorage, the world or the save.

## Testing Decisions

- A good test drives the editor the way an author does and reads which groups are open. It never reads the store's mode or the cut depth.
- **Seam: the List Editor in a World Editor tab**, rendered with a fixture world, with row and viewport heights mocked through `offsetHeight` and `clientHeight` spies. Prior art: the "fitted to the sidebar" block in the Enter World workspace tests, which folds deepest levels until the nav fits, refits on every resize before a toggle, and leaves the nav alone after one.
- Cases: a tree that fits stays open; a tree that overflows folds the deepest level first; it stops at the top level; the selection's groups stay open; a reveal from another tab opens its target; a resize refits before a toggle and does nothing after; Collapse All moves to manual and holds; a search shows every match; a second tab fits on its own; switching back keeps the fold.
- One case each for the Entity Editor and Dictionary Editor modals: the tree fits on open and fits fresh after switching to another record.
- The App-shell startup test runs with the main menu's tutorial notes on. It allows a dialog only when it carries a main-menu tutorial title, and the surface registry's dialog must stay null (ticket 03 ruling; test-only, no production marker).
- `fitCutDepth` keeps its existing unit tests. A virtualized-list case covers estimated heights for unmounted rows.
- Each guard is proven by reinstating the bug: removing the held set, refitting after a toggle, measuring after paint.

## Out of Scope

- Remembering any fold across visits or restarts.
- A setting to choose the start state.
- The game's side panels, the World Editor nav rail, and Collapse All lists that are not trees.
- Changing the Enter World trait nav.

## Further Notes

- Source: a player report that the World Editor always opens with every group expanded. The reporter clicks Collapse All on each visit.
- Enter World's rulings Q4, Q5, Q13 and Q24 settled the same behavior there; this spec follows them.
