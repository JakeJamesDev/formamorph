# 05: Keep Mine Carries Skills and Body

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk: it extends the walk from ticket 04 with more reference kinds, and the spec's table lists each one. The module table and the type check settle the result.

**What to build:** an entity kept or unlinked in a world update also keeps its Skills, the Effects they apply, and the Body it picks with that Body's slots (spec: "What a Keep carries", D5, D7, and "A guard for new content").

- [x] The failing test comes first for the Skills and Body half of the spec's Reproduce first item 5. Verified: `keep.test.ts`: 21 new cases ran red before the walk changed.
- [x] A kept entity keeps the Skills in its list. A carried Skill brings the Effects it applies and the Blueprint stats it costs or changes. Verified: `follows its Skill list`, `the Blueprint stat a Skill costs`, `a row on others changes`.
- [x] Trait rows on the entity, on Link Overrides and on carried Blueprints bring the Effects, Skills and Bodies they name. An Effect brings the Skills it grants, the Body it sets and the Blueprint stats it changes. Verified: `the rows of its own trait`, `of a Link’s Overrides`, `of a carried Blueprint trait`.
- [x] A Remove Effects row and a row that gives a trait bring nothing. Verified: `follows nothing for a Remove Effects row`; the `f-body` give-trait row adds nothing.
- [x] A Skill that applies an Effect that grants the same Skill ends, and brings each once. Verified: `through a loop of grant and apply`.
- [x] A kept entity keeps the Body it picks, with the Body's slots and its Custom Image in the Media List. Verified: `the Body it picks, with its slots`; `holds its body` checks the Media List entry.
- [x] A carried Body goes last, so the world's Default Body does not change. Verified: the `bodies` order in every walk case starts with `new-def`.
- [x] A new version with no Bodies gets none, and the kept entity has no slots there (D5). Verified: `gives a new version with no Bodies none, and no slot`.
- [x] A kept entity with no Body pick takes the new version's Default, and no pick is written (D7). A None pick stays None. Verified: `no Body for no pick`, `no Body for a None pick`; the kept entity is unchanged.
- [x] A carried Skill or Effect keeps its folder when the new version has it, and goes to the top level when it does not. Verified: `keeps the folder of a Skill and an Effect only when the new version has it`.
- [x] When the new version has the same id, its Skill, Effect, slot or Body stands. Verified: `leaves the author’s Skill, Effect, Body and slot with the same id as they are`.
- [x] A new kind of trait, Skill or Effect row fails the type check until the walk names it. So does a new field on each type the walk reads. Verified: removed a row kind, a Trait field and an Override field: typecheck failed on each.
- [x] The Linked Content help page names Skills and the Body. A changelog fragment covers them. Verified: `docs/LinkedContent.md`, `docs-internal/changelog.d/world-arrival-05.md`.

Out of this ticket: a Global Stat that the new version no longer has (the spec's Known limits).

## Landed

The own-stat skip follows the spec session's ruling: a Skill's cost, its rows on the user and every row of a Self Skill skip an owned stat. Other Skill rows and Effect rows bring the Blueprint stat.

`entity.locations` is left out of the Entity field table by type, because only Entity Places can name it.

**Not verified**

- Nothing.

**For you**

- Nothing.
