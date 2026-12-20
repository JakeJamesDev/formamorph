# 05: A Drag That Comes Back Never Travels

Status: ready-for-human
Source: close review 2026-12-20: a mouse drag that leaves a location and returns to within the click threshold of its start travels there (Q15).
Blocked by: 04
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: No named risk. Q15 settles the behavior, and the e2e drag helpers from ticket 04 show how to prove it.

**What to build:** A press on the Local Map that became a pan never travels, wherever the pointer is let go. Today the click check compares only the press point with the release point. So a drag that leaves a location and comes back near its start counts as a click and travels (spec Q15: "A drag that ends on a location does not travel").

- [x] A press that passed the pan threshold at any time during the drag does not travel on release, also when the release is within the click threshold of the press. This applies to a mouse and to touch. (Mouse: e2e below. Touch: same `panPressed` flag set in `grab`, no touch test.)
- [x] A press that never passed the threshold still travels, and a keyboard press still travels. (e2e "a click right after a drag travels"; keyboard has `detail` 0 and skips the flag.)
- [x] Playwright: a mouse drag from a location out past the threshold and back to its start does not travel. Since Last Turn shows no new travel row. (e2e "a drag that leaves a location and returns to its start does not travel"; fails 1 vs 0 with the fix off.)
- [x] Two wording fixes from the close review:
  - [x] In `docs/How-to-Play.md`, "To look past the edge of the small map" becomes literal ("To see places outside the small map"), per the Writing Guide's no-metaphor rule.
  - [x] The Local Map's TSDoc has a stray line break after "Its".
- [x] Comments in the Local Map that run two lines become one tight line each.

Out of scope: the full Map uses the same click check. Whether it has the same gap is a separate question for the user.

For you: on the Local Map, drag away from a location and back to it, then let go. Judge that nothing travels.

## Landed

Review: own read of the diff (24 lines changed, effort medium); no findings. No changelog entry: the Local Map is unreleased.

**Not verified**
- Touch drag-back: no touch test covers it; it shares the mouse path's flag.

**For you**
- On the Local Map, drag away from a location and back to it, then let go. Judge that nothing travels.
- Out of scope, for the user: the full Map uses the same click check and may have the same gap.
