# 06: Duplicate and Detach Keep Conditions Working

Status: ready-for-human
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Both faults were reproduced, and the spec fixes what each rewrite covers.

**What to build:** A duplicated entity reads its own traits and stats. Detach keeps every Condition of that entity working (Q12, D1, D14, D15; spec, Who moves onto it).

- [x] Duplicate and Detach rewrite Conditions through the Gate module. Neither keeps a list of Gates. *(`remintOwnedTraits` and `detachLink` read `mapGates`. For Link Overrides, `detachLink` names the one Gate field of each Link kind.)*
- [x] A duplicate's Condition that names the source as its owner names the copy, for traits and stats, in every Gate an entity has. *(`gateCopies.test.ts`, one row for each entity Gate.)*
- [x] A duplicate's Condition on any other entity keeps its target. That includes another entity that the same duplicate copied. *(`gateCopies.test.ts`, the copied folder row.)*
- [x] No Gate of a duplicate keeps an old trait id, stored Blueprint values included. *(`gateCopies.test.ts`, the old trait id row.)*
- [x] Detach rewrites the ids of the traits and groups it copies in every Gate of that entity. The entity's Enabled is the case that failed before. *(`gateCopies.test.ts`, one row for each entity Gate.)*
- [x] Detach also rewrites them in every Condition elsewhere that names the entity as its owner. *(`gateCopies.test.ts`, the "elsewhere" row, and the wiring row in `TraitTree.links.test.tsx`.)*
- [x] A Condition that several owners can read keeps its target after Detach, such as a Skill's with no owner. *(`gateCopies.test.ts`, the "elsewhere" row.)*
- [x] Removing the Blueprints group gives the same result as Detach on each trait Link. Undo restores the Conditions with the Link. *(`GameDataContext.test.tsx`, "Conditions in the world store after Blueprints goes".)*
- [x] A detached stat still needs no rewrite. One row proves it. *(`gateCopies.test.ts`, the detached stat row.)*
- [x] An entity with nothing to rewrite comes back as the same object. *(`gateCopies.test.ts`, the same-object row.)*
- [x] One changelog fragment for both fixes. *(`docs-internal/changelog.d/gate-list-06.md`.)*

For you: link a Blueprint trait to an entity, make its **Enabled** require that trait, then press **Detach**. The entity stays in play.

## Landed

Typecheck, changed-file lint and affected tests passed. Each new guard failed when its bug was put back.

**Changes beyond the ticket's words:**

- A folder copy keeps a "playing as" Condition on another entity of the folder.
- Detach stores an Override on each remaining trait or stat Link whose Gate reads the detached copy (D15). The Link then shows as modified.
- Detach rewrites the value of a stored Override and leaves its Blueprint value. This is an exception to D1, for Detach only.
- Detach also rewrites a library entity's Conditions that name the entity as itself.

Two agents reviewed the first commit. No agent reviewed the fixes.

**Not verified:** no Duplicate or Detach in the running app. In a library entity whose stored trait ids differ from the world's, a Condition with no owner may not follow the copy.

**For you:** link a Blueprint trait to an entity, make its **Enabled** require that trait, then press **Detach**. The entity stays in play.
