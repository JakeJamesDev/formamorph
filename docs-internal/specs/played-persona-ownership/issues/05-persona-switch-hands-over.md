# 05: Persona Switch Hands Over Possessions And Starts

Status: ready-for-agent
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

- [ ] Switching A → B: B's items are the player's, A's former player-slot items are on A; switching back reverses it.
- [ ] Equipped items stay equipped; one with no slot on the new body lands unequipped in the inventory.
- [ ] A persona-only entity's starting items and coins appear the first time it is played, and never a second time.
- [ ] An owner absent at the start gets its default picks the first time it is played; switching away and back keeps its picks.
- [ ] Item stat effects apply only from items the player or an entity actually holds after the switch.
- [ ] A save made after a switch reloads with the seeded owners kept.
- [ ] Each new test fails with the fix reverted.
