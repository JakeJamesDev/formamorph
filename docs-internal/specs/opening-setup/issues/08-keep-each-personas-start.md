# 08: Keep Each Persona's Start on a Regenerate

Status: ready-for-agent
Source: close review 2026-12-22: after a persona switch, a page-one regenerate loses or doubles a persona's starting items and default traits
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Every fault below is reproduced, the wanted result is the state of the same game without the regenerate, and no save field changes.

**What to build:** after a page-one regenerate, each persona the player has played still has its start, once. Its start is its starting items and its default traits (spec, The regenerate: "Each persona's start is given once").

**Why it fails today.** The regenerate builds the items and traits again for one persona, the one it ends as. It then keeps the list of owners that already had their start from the state before page one. The two do not agree:

| Game | After the regenerate today | Wanted |
|---|---|---|
| Page one sent as A. Switch to B, which plays only when picked. A leaves the library or the world. Regenerate. | B has its items, no default traits, and is not on the list. A later switch away and back gives its items again. | B has both and is on the list. No second set. |
| Start as Mira, which plays only when picked. Switch to Odile, send, regenerate. | Mira's items are gone, and she is on the list. A switch back gives nothing. | Mira holds her items, as after the switch. |
| Start with no persona, in a world whose Custom Persona entity has items. Switch to Odile, send, regenerate. | The same loss. | The Custom Persona entity holds its items. |
| Start as Mira, switch to Odile, then to Vera, send, regenerate. | Mira's and Odile's items are gone, and so are Odile's default traits. | Both keep their start. |

A persona "plays only when picked" when it is Persona-Only or the Custom Persona entity. Any other world entity gets its items at the start, because it is in the cast.

- [ ] A current persona that stays because page one's persona is gone gets its start as a first switch gives it, unless the state before page one says that it already had one. It joins the list. Cases: a library persona that was deleted, live and loaded. A world persona that left the world, loaded only.
- [ ] After that regenerate, a send, a switch away, a send and a switch back leave one set of its starting items.
- [ ] A default trait of that persona counts for the start under each row: its stats, the list of Openings, the text and the log.
- [ ] A persona switched away from before the first send holds its starting items after a regenerate. A switch back brings them to the player. Cases: a Persona-Only entity and the Custom Persona entity, live and loaded.
- [ ] A persona played between two switches before the first send keeps its items and its traits, with the player's own switches of those traits. Live and loaded.
- [ ] For each case above, the items, their holders, their equipped state, the owned traits and the list of owners equal the same game without the regenerate. The comparison leaves out item ids.
- [ ] Two regenerates in a row give the same result as one.
- [ ] A default trait that the player removed at setup stays removed, after the regenerate and after a switch back. An implementation that only takes the owner off the list fails this case.
- [ ] Items that the player moved, used or gained before the first send are still settled from the setup (spec, Out of Scope).
- [ ] A save without a `setup` regenerates as before this ticket.
- [ ] The save shape does not change. When the fix seems to need a new field, stop and ask the spec session.
- [ ] Changelog: read what version 3.12.0 does in these games. When it has a fault, add one fragment under the topic **Openings** for it. When it has none, add no entry and say so in the Landed section.

The cases go in the opening record suite, beside the cases for a persona switched before the first send. They use its live and loaded table.

For you: play a world whose Custom Persona has a starting item. Start with no persona, switch to another persona before the first send, send, and regenerate page one. Switch back. The item is there.
