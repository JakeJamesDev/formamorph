# 08: Scale Emberwatch's Skills

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: the spec names the Skills and the bar, and the user approves the numbers from a table.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Emberwatch; Q16; Seam 6)

## What to build

Emberwatch shows new authors how scaling works. Firebolt scales with the user's Mana, and Smite with the user's Faith. Lay on Hands and Mend Wounds may scale with Faith too, if the numbers hold up.

Use the `bundled-worlds` skill for the world file. **Stop for the user before the landing:** show the balance table, and land only the numbers the user approves.

## Acceptance criteria

- [x] At a new character's starting stats, each scaled Skill lands within a few points of today's amount. (Test `scales … with …`: at 50, Firebolt 20, Smite 25, Lay on Hands 30, Mend Wounds 25.)
- [x] A table shows the old and new amounts at low, starting and full stats, for each scaled Skill and each class that has it. The landed note holds the approved table. (Under Landed. The user approved it.)
- [x] The Emberwatch Skill tests run each scaled Skill through the Test Bench engine at low, starting and full stats. (`src/lib/emberwatchSkills.test.ts`, `Emberwatch Skills that grow with a stat`.)
- [x] The world's "How this world is built" readme names the example. (Diff: one sentence in the readme Skills bullet.)
- [x] Every other Skill in Emberwatch works as before. (Diff: only four stat rows and the readme sentence changed. The Skill tests pass.)
- [x] The world's fingerprints are updated. (`npm run fingerprints`.)
- [x] A changelog fragment is written under the Skills topic. (`docs-internal/changelog.d/skill-scaling-08.md`.)

- For you: approve the balance table.

## Landed

Review: own read. The diff is under 100 changed lines and the effort is medium.

Approved table. Each amount is a base plus 0.2 × the user's stat.

| Skill (class) | New equation | Old | Low (cost) | Start (50) | Full, no gear | Full, with gear |
|---|---|---|---|---|---|---|
| Firebolt (Wizard), damage | 10 + 0.2 × Mana | 20 | 12 at 10 | 20 | 36 at 130 | 38 at 140 |
| Smite (Paladin), damage | 15 + 0.2 × Faith | 25 | 18 at 15 | 25 | 41 at 130 | 47 at 160 |
| Lay on Hands (Paladin), heal | 20 + 0.2 × Faith | 30 | 24 at 20 | 30 | 46 at 130 | 52 at 160 |
| Mend Wounds (Cleric), heal | 15 + 0.2 × Faith | 25 | 17 at 10 | 25 | 41 at 130 | 45 at 150 |

Mother Hesk starts at 70 Faith, so her Mend Wounds starts at 29. Albus without the holy symbol has 140 Faith: Smite 43, Lay on Hands 48.

**Not verified**

- The "no gear" column is worked out from the equation. The tests cover each cost, 50, and each full value with gear.

**For you**

- approve the balance table. (Approved before the landing.)
