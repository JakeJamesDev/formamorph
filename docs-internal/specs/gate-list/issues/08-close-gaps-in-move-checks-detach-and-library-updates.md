# 08: Close Gaps in Move Checks, Detach and Library Updates

Status: ready-for-agent
Source: close review 2026-12-26: an Override for an item that its Link no longer brings still refuses a move
Source: close review 2026-12-26: Detach stores an Override that equals its Blueprint
Source: close review 2026-12-26: a library update clears a lost target when the Layers of a gallery Layered Image changed
Blocked by: 07
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. All three faults were reproduced on the real functions, and the spec settles each fix.

**What to build:** Three faults that the close review found are fixed (D1, D11, D15; spec, The move checks).

- [ ] An Override for a trait or stat that its Link no longer brings stops no move and gives no World Doctor finding. A move is judged on what the Link brings before and after it.
- [ ] One row does it with the real drops, for traits and for stats: an entity links a Blueprint group and overrides the Gate of an item in it. The item leaves the group, then the trait or stat that the Override names moves to another entity. The second move goes through.
- [ ] That Override stays stored, and duplicate, export and import still rewrite it. When the item comes back into the group, the Override counts again.
- [ ] Detach stores no Override when the rewritten Blueprint already gives the entity the same Gate. The case: a Blueprint trait requires "Mira's Paladin", Mira links both, and Paladin is detached. Her Link does not show as modified, and a later edit of the Blueprint's Requires reaches her.
- [ ] A Blueprint Gate that holds both a Condition with no owner and one that names the entity still gets the Override. The Blueprint value stored beside it equals the Blueprint after the Detach.
- [ ] A library update keeps a lost target in a gallery Layered Image after each of these edits in the world: a Layer renamed, a Variant added, a Variant removed, Layers reordered. One row each, for a Variant's rule and for the image's own rule.
- [ ] An edit never gives a Condition the target of another picture, Layer or Variant. When two candidates match, none is used.
- [ ] The move check compares two Conditions with the shared comparison for Conditions, not with their JSON text.
- [ ] The trait helper in the export code that says "rules" for Conditions says "Conditions". Each double cast that this effort added in a test has its one-line comment.
- [ ] No changelog fragment. The entries of 04, 06 and 07 cover the fixes, and none of them is released.
