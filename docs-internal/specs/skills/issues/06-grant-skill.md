# 06: Grant Skill

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: world shape: a new Modifier row kind that reaches every switch over row kinds.
Spec: `docs-internal/specs/skills/spec.md` (World shape (Grant Skill); Q17)

## What to build

An author adds a Grant Skill row to a trait, an Effect or an item, and the holder has that Skill for as long as the source holds. The Mage trait gives Fireball, a wand gives Spark only in hand, and Blessed gives Smite for an hour.

A grant is worked out on each settle and is never saved. It extends 02's one lookup, so every reader of a holder's Skills gets it.

## Acceptance criteria

- [x] A trait, an Effect, an owned item and an equipped item each grant a Skill, and the grant ends with its source. (`skillGrants.test.ts` settles a real game through each source, on and off)
- [x] A Skill held by its own list and by a grant, or by two grants, shows once. (`skillGrants.test.ts`, both pairs; own list first)
- [x] On an item, the row is offered under Equipped and Owned only, and the normalizer drops one stored under any other timing. (`ItemModifiersField.test.tsx` for the menu and the disabled Whens; `items.test.ts` for the normalizer)
- [x] Losing and regaining a grant does not reset a running cooldown. (`skillGrants.test.ts`: a wand taken off and put back with 1 hour left)
- [x] The row editors, row sentences, reference handling and in-app help show the new kind wherever the other kinds show. (both field tests, `effectRows`, the delete test with Link overrides, `tablePages.test.ts`; frames in both themes)
- [x] The world format detects a Grant Skill row, and nothing about a grant is written to the save. (the format fixtures; `skillGrants.test.ts` builds a real save record from every source and finds no Skill id)
- [x] A changelog fragment is written. The final report gives the export-shape reminder for the world format. (`docs-internal/changelog.d/skills-06.md`; the reminder is in the final report)

## Landed

**Not verified**

- The Test Bench is the only reader of grants with a screen so far. Play reads them once 03, 07 and 08 use `heldSkills`.
- The help search vectors are not rebuilt, so help search does not find the new Skills section until the release rebuilds them.

**For you**

- Look at the item's row, its When list and the Add menu: `.scratch/skills-06/frames/item-when-dark-1440.png`, `.scratch/skills-06/frames/item-add-owned-light-1440.png`.
- Look at the "Skill: Heal" line on the Effects tab: `.scratch/skills-06/frames/game-effects-dark-1440.png`.

**For later tickets**

- `SkillPlay.grants` is required. The shared builder passes `traitForceScope`'s traits, the Item Instances, the Modifier ledger, and the world's items and Effects.
- A save keeps no Grant Skill row, not in its global traits and not in its record of an entity's trait rows. Play reads those rows from the world, so an author's later edit reaches an old save. A trait the world no longer has grants nothing.
- Deleting an Effect or a Body still leaves the rows a Link overrides. Deleting a Skill clears them.
