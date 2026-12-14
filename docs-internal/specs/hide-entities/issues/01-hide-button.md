# 01: Hide Button

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: named risk, the save shape gains a field, and a missed reader of Position leaks a hidden entity to the AI or to scripts.

## What to build

A player clicks the eye on an Also Here row. The entity is treated as Away until the player clicks the eye again or leaves.

- Runtime state holds the hides: entity id to the location id where it is hidden. The record travels with the position book, so 02 and 03 read it there. The field is optional in the save and omitted when empty.
- The Entity Places module masks the Position answer. Script input, which reads the position book directly, applies the same mask. Check every other direct reader of a stored position. Only the engine, the save and the hide read the true place.
- This ticket owns the one function that drops ended hides. It runs after each engine step and each player move. It drops a hide when the player is not at its location or the entity has no body there. 02 and 03 call it or add their own endings beside it.
- Also Here lists hidden rows with muted text, in cast order, so a toggle never moves a row. A hidden entity is never In Scene.
- The eye sits beside Remove on a runtime character's row, and Remove keeps its place. Clicking the eye does not select the row or open the popup.
- Rows for In Scene entities, followers and the persona have no eye. The eye is disabled while a turn runs and absent on an earlier page.
- A hide belongs to the turn's saved state: reload keeps it, and a rewind, a reroll or a failed turn restores the hides of that point.
- Copy by the Writing Guide. Update the Also Here help topic, the Entities wiki page, the Scripts reference, and add the glossary term with its difference from **Away**.
- Changelog fragment. ⚠️ Additive save-shape change: say so in the report.

A hidden entity does not move by its Routine yet. 02 adds that.

Spec: Q1 (player leaves), Q3–Q7, D1 (a late copy is hidden), D4, D5; "The stored hide", "Masking the Position", "The panel".

## Acceptance criteria

- [ ] A hidden entity is missing from the here roster, nearby, the AI's scene values, the map's cast and script input. One shared case list covers a Unique, a Generic, a runtime and a no-kind entity
- [ ] A hidden entity is still met, known, and listed where a context needs no location
- [ ] Hiding a Generic entity hides every copy at that location, a later arrival included, and no copy elsewhere
- [ ] The eye hides and shows, its label and pressed state change, and the row keeps its index
- [ ] No eye on In Scene, follower and persona rows; disabled during a turn; absent on an earlier page; a click opens no popup
- [ ] The hide ends when the player leaves, and the entity is visible on return
- [ ] A save round trip keeps hides, an old save loads with none, and a rewind and a reroll restore the earlier ones
- [ ] In the preview, two clicks at the same point hide and then show the entity
- [ ] Frames of a hidden row, unselected and selected: `.scratch/frames/hidden-row-dark.png` and `.scratch/frames/hidden-row-light.png` at 1440 wide, `.scratch/frames/hidden-row-mobile.png` at 390 wide

For you: whether the muted row and the eye read clearly at a glance, in the Entities tab.
