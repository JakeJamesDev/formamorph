# 02: Item Stat Rows Reach The Owning Played Entity

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Sonnet: copies the per-trait owner search trait grants already use; modifier settle tests check the result.

## What to build

Under a library persona, the library entity and the Custom Persona entity are both the player (blueprints Q40). An item's stat row on the player moves the played entity that owns a stat with that id; when both own one, the library entity's moves (Q4). Today only the first played entity holding any stats is tried, and a row naming the other entity's stat moves nothing.

- The holder resolves per row, not per item.
- Trait grants and payments already search every played entity; leave them alone.
- Changelog: one 👤 Fixed fragment, In Game surface.

## Acceptance criteria

- [ ] With both played entities holding stats, an item row naming the Custom Persona entity's stat moves it, with no 'no such stat' diagnostic.
- [ ] When both own the id, the library entity's stat moves.
- [ ] A world persona (one played entity) behaves as before; a test pins it.
- [ ] Each new test fails with the fix reverted.
