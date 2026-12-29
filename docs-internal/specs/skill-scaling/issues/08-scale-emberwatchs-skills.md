# 08: Scale Emberwatch's Skills

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: the spec names the Skills and the bar, and the user approves the numbers from a table.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Emberwatch; Q16; Seam 6)

## What to build

Emberwatch shows new authors how scaling works. Firebolt scales with the user's Mana, and Smite with the user's Faith. Lay on Hands and Mend Wounds may scale with Faith too, if the numbers hold up.

Use the `bundled-worlds` skill for the world file. **Stop for the user before the landing:** show the balance table, and land only the numbers the user approves.

## Acceptance criteria

- [ ] At a new character's starting stats, each scaled Skill lands within a few points of today's amount.
- [ ] A table shows the old and new amounts at low, starting and full stats, for each scaled Skill and each class that has it. The landed note holds the approved table.
- [ ] The Emberwatch Skill tests run each scaled Skill through the Test Bench engine at low, starting and full stats.
- [ ] The world's "How this world is built" readme names the example.
- [ ] Every other Skill in Emberwatch works as before.
- [ ] The world's fingerprints are updated.
- [ ] A changelog fragment is written under the Skills topic.

- For you: approve the balance table.
