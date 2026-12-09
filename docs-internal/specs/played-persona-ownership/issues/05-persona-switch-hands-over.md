# 05: Persona Switch Hands Over Possessions And Starts

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: save-shape change (the set of seeded owners) and a state transition across items, equipment and trait picks.

## What to build

Changing persona mid-game swaps possessions and gives a newly played owner its start (Q2, Q3, Q8):

- Everything in the player slot moves to the outgoing persona's entity; everything the incoming persona's entity holds moves to the player slot. Stat-backed money follows its stats, which already stay per entity.
- Each item keeps its equipped state with its new holder; an item the incoming body has no slot for is unequipped into the inventory.
- The first time a persona-only entity is played, its authored starting items and coins are created as a new game would (inventory Q54, Q82).
- The first time an owner with no saved picks is played, its default trait picks are seeded as a new game seeds them; a later switch back keeps its picks.
- One new pure function over the game state does this; the existing switch handler keeps re-settling traits, effects and Body and calls it for the rest.
- The save records which owners have been seeded, so nothing seeds twice. **Save-shape change** (additive): name it in the landing notes.
- Item effects follow the new holders: hidden items never apply effects.
- Changelog: 👤 Fixed fragment(s), In Game surface.

## Acceptance criteria

- [x] Switching A → B: B's items are the player's, A's former player-slot items are on A; switching back reverses it. `personaHandOver.test.ts` "moves the player slot…", and `GameViewer.personaHandOver.test.tsx` through the real persona picker.
- [x] Equipped items stay equipped; one with no slot on the new body lands unequipped in the inventory. The "equipped state" tests: hand-over, then the real inventory settle (When Unequipped event included).
- [x] A persona-only entity's starting items and coins appear the first time it is played, and never a second time. "seeds a persona-only entity's starting items…" (coins as item placements; stat-backed money stays with its stats).
- [x] An owner absent at the start gets its default picks the first time it is played; switching away and back keeps its picks. "gives an owner absent at the start its default picks once…".
- [x] Item stat effects apply only from items the player or an entity actually holds after the switch. "applies item stat effects only from where the items are held…" via `heldWants`.
- [x] A save made after a switch reloads with the seeded owners kept. `GameplayContext.seededOwners.test.tsx`, plus a save without the field loading as unrecorded and the fallback chain test.
- [x] Each new test fails with the fix reverted. Eight mutations of `personaHandOver.ts` each turn the expected test red; the save line, the load default and the view's settle wiring were each reverted once and their tests went red.

## Landed

**Save-shape change (additive):** `GameState.seededOwnerIds`, the owners whose start has been given. Recorded in `saveTypeDecisions.ts`. A save without it (every shipped save) reads as the owners played on load, the cast under that persona, and every owner with saved picks; the cast part is wider than Q-e named and only prevents double seeds.

**Not verified:**
- No live-preview check of a switch in a real world.
- A departed library persona's items drop on reload with the orphan log line, as its picks and stats do today (spec session ruling; ticket 07 adds the record).
- Default picks settle against the pre-switch item holders, so a default gated on held items can differ from a new game's.

**For you:**
- Switch persona mid-game in a world where both personas carry items: Inventory, Money and Equipped should show the new persona's things, and switching back should return yours.
- Pick a persona-only character mid-game: its starting items, coins and default traits should appear once.
