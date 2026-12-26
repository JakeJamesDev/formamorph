# 06: Duplicate and Detach Keep Conditions Working

Status: ready-for-agent
Blocked by: 05
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. Both faults were reproduced, and the spec fixes what each rewrite covers.

**What to build:** A duplicated entity reads its own traits and stats. Detach keeps every Condition of that entity working (Q12, D1, D14, D15; spec, Who moves onto it).

- [ ] Duplicate and Detach rewrite Conditions through the Gate module. Neither keeps a list of Gates.
- [ ] A duplicate's Condition that names the source as its owner names the copy, for traits and stats, in every Gate an entity has.
- [ ] A duplicate's Condition on any other entity keeps its target. That includes another entity that the same duplicate copied.
- [ ] No Gate of a duplicate keeps an old trait id, stored Blueprint values included.
- [ ] Detach rewrites the ids of the traits and groups it copies in every Gate of that entity. The entity's Enabled is the case that failed before.
- [ ] Detach also rewrites them in every Condition elsewhere that names the entity as its owner.
- [ ] A Condition that several owners can read keeps its target after Detach, such as a Skill's with no owner.
- [ ] Removing the Blueprints group gives the same result as Detach on each trait Link. Undo restores the Conditions with the Link.
- [ ] A detached stat still needs no rewrite. One row proves it.
- [ ] An entity with nothing to rewrite comes back as the same object.
- [ ] One changelog fragment for both fixes.

For you: link a Blueprint trait to an entity, make its **Enabled** require that trait, then press **Detach**. The entity stays in play.
