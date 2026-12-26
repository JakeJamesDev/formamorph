# 08: Close Gaps in Move Checks, Detach and Library Updates

Status: ready-for-human
Source: close review 2026-12-26: an Override for an item that its Link no longer brings still refuses a move
Source: close review 2026-12-26: Detach stores an Override that equals its Blueprint
Source: close review 2026-12-26: a library update clears a lost target when the Layers of a gallery Layered Image changed
Blocked by: 07
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. All three faults were reproduced on the real functions, and the spec settles each fix.

**What to build:** Three faults that the close review found are fixed (D1, D11, D15; spec, The move checks).

- [x] An Override for a trait or stat that its Link no longer brings stops no move and gives no World Doctor finding. A move is judged on what the Link brings before and after it. _Evidence: `linkBrings` in gates.ts; dormant-Override rows in rules.gates.test.ts and both gateMoves tests._
- [x] One row does it with the real drops, for traits and for stats: an entity links a Blueprint group and overrides the Gate of an item in it. The item leaves the group, then the trait or stat that the Override names moves to another entity. The second move goes through. _Evidence: Two-drop rows in traitTree.gateMoves.test.ts and ownedStatTree.gateMoves.test.ts._
- [x] That Override stays stored, and duplicate, export and import still rewrite it. When the item comes back into the group, the Override counts again. _Evidence: Nothing deletes the Override; rows in rules.gates.test.ts._
- [x] Detach stores no Override when the rewritten Blueprint already gives the entity the same Gate. The case: a Blueprint trait requires "Mira's Paladin", Mira links both, and Paladin is detached. Her Link does not show as modified, and a later edit of the Blueprint's Requires reaches her. _Evidence: gateCopies.test.ts, "stores no Override when the rewritten Blueprint gives the same Gate"._
- [x] A Blueprint Gate that holds both a Condition with no owner and one that names the entity still gets the Override. The Blueprint value stored beside it equals the Blueprint after the Detach. _Evidence: Mixed-gate row in gateCopies.test.ts._
- [x] A library update keeps a lost target in a gallery Layered Image after each of these edits in the world: a Layer renamed, a Variant added, a Variant removed, Layers reordered. One row each, for a Variant's rule and for the image's own rule. _Evidence: keptTargets.test.ts, the gallery Layered Image rows._
- [x] An edit never gives a Condition the target of another picture, Layer or Variant. When two Layered Images have the same files, the name decides. When two candidates still match, the one in the same place is used only when that list's pictures are unchanged and in the same order. Otherwise none is used. One row proves that an unedited gallery with the same files twice keeps its targets. _Evidence: keptTargets.test.ts, the tie rows, also for ties on the copy side (D11)._
- [x] The move check compares two Conditions with the shared comparison for Conditions, not with their JSON text. _Evidence: `holds` in gateLoss.ts uses `sameCondition`._
- [x] The trait helper in the export code that says "rules" for Conditions says "Conditions". Each double cast that this effort added in a test has its one-line comment. _Evidence: `withTraitConditions`; comments on the casts._
- [x] No changelog fragment. The entries of 04, 06 and 07 cover the fixes, and none of them is released. _Evidence: No fragment in the diff._

## Landed

Two `reviewer` agents reviewed the diff (standards and spec). Ten of 11 broken guards failed a test. The survivor, `!stored` in `followedGates`, cannot change a result.

**Not verified**

- Nothing ran in the app. All evidence is from tests.

**For you**

- `withNamedRules` and `portableEntityRules` in the export code still say "Rules" for Conditions. They are outside this ticket.
