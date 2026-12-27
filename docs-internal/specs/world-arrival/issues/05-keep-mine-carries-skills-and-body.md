# 05: Keep Mine Carries Skills and Body

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it extends the walk from ticket 04 with more reference kinds, and the spec's table lists each one. The module table and the type check settle the result.

**What to build:** an entity kept or unlinked in a world update also keeps its Skills, the Effects they apply, and the Body it picks with that Body's slots (spec: "What a Keep carries", D5, D7, and "A guard for new content").

- [ ] The failing test comes first for the Skills and Body half of the spec's Reproduce first item 5.
- [ ] A kept entity keeps the Skills in its list. A carried Skill brings the Effects it applies and the Blueprint stats it costs or changes.
- [ ] Trait rows on the entity, on Link Overrides and on carried Blueprints bring the Effects, Skills and Bodies they name. An Effect brings the Skills it grants, the Body it sets and the Blueprint stats it changes.
- [ ] A Remove Effects row and a row that gives a trait bring nothing.
- [ ] A Skill that applies an Effect that grants the same Skill ends, and brings each once.
- [ ] A kept entity keeps the Body it picks, with the Body's slots and its Custom Image in the Media List.
- [ ] A carried Body goes last, so the world's Default Body does not change.
- [ ] A new version with no Bodies gets none, and the kept entity has no slots there (D5).
- [ ] A kept entity with no Body pick takes the new version's Default, and no pick is written (D7). A None pick stays None.
- [ ] A carried Skill or Effect keeps its folder when the new version has it, and goes to the top level when it does not.
- [ ] When the new version has the same id, its Skill, Effect, slot or Body stands.
- [ ] A new kind of trait, Skill or Effect row fails the type check until the walk names it. So does a new field on each type the walk reads.
- [ ] The Linked Content help page names Skills and the Body. A changelog fragment covers them.

Out of this ticket: a Global Stat that the new version no longer has (the spec's Known limits).
