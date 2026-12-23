# 06: The Opening Fold Reads Setup Gates

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Behavior does not change, and the stored recordings of the new-game table check every result.

**What to build:** the Opening fold takes its starting facts from Setup Gates, so a new gate input reaches the game and its previews together. Nothing the player sees changes (Q1, D7; spec, The readers).

- [ ] The fold gets its owners, items, Options, time and weather from the module. It lists none of them by hand.
- [ ] The fold still makes and seats its own starting Item Instances and passes them in. A page-one redraw after a persona change keeps each persona's items where they were. An answer for passed-in items is not kept.
- [ ] The second settle for a Drawn Opening replaces only the time, the weather and the Drawn Opening.
- [ ] The equip check, the item effects and the player's early switches stay in the fold, in the same order.
- [ ] The fold still reads absent picks as none. Script test runs give the same result as before.
- [ ] No recording and no row of the new-game table changes.
- [ ] A test adds a gate input to one place in the module's world and shows that Enter World and a new game both read it, or the Landed section explains which typecheck error enforces this.
- [ ] No changelog fragment, because nothing a user sees changes.
