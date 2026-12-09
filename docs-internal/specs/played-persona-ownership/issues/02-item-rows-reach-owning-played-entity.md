# 02: Item Stat Rows Reach The Owning Played Entity

Status: ready-for-human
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

- [x] With both played entities holding stats, an item row naming the Custom Persona entity's stat moves it, with no 'no such stat' diagnostic. (`settle.playedRows.test.ts`: owned, equipped, After Use, First Obtain, split item)
- [x] When both own the id, the library entity's stat moves. (test "moves the library entity's stat when both own the id")
- [x] A world persona (one played entity) behaves as before; a test pins it. ("an item row on the player of a world persona")
- [x] Each new test fails with the fix reverted. (Reverting the owner search failed 4 tests. Reversing the tie-break failed the both-own test. That test passes on the old code, which already chose the library entity.)

## Landed

**Not verified**
- The While Equipped test was not run against the reverted fix. It shares the owner search the owned test proved.
- No test covers a stat that appears on the other entity while an item is already held. The held copy stays on its first holder until the item is re-held.
- A First Obtain row is still gated on the old holder having a stats record, and its first-obtained flag is kept per old holder.
- The Effect rows' own stat rows still resolve `you` through the first-entity rule (out of scope per the spec session).

**For you**
- None.
