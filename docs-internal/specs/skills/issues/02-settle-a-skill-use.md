# 02: Settle a Skill Use

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: save shape: the cooldown map, the playthrough seed and a save format bump.
Spec: `docs-internal/specs/skills/spec.md` (Save shape, Skill Use module; Q18, Q20, Q24, Q26, Q28, R2, R3, R5, R7)

## What to build

The engine can say which Skills a holder can use and settle one use. An author picks a user, a Skill and targets in the Test Bench and sees the cost, the roll, the rows and any refusal.

This ticket owns the pure Skill Use module (`usableSkills` and `resolveSkillUse`), the one roll helper, the step order that lands a use through the Modifier settle, the `skill` Instant source with its name in the stat breakdown, and the saved cooldown map and playthrough seed. `usableSkills` reads the holder's own list through one lookup, which 06 extends with grants.

## Acceptance criteria

- [ ] Each refusal reason is returned: cost, cooldown with time left, Condition, Where, no valid target. A cost stat the user lacks refuses with a diagnostic.
- [ ] A cost that leaves the stat exactly at its min passes. A cooldown is ready at its exact time.
- [ ] A Condition that names no owner reads the user.
- [ ] Each target kind resolves as the spec says out of combat, over everyone present: "all enemies" is refused, and "all allies" with an empty party is the player alone, or the user alone for another character.
- [ ] A miss pays the cost and starts the cooldown, and lands no rows.
- [ ] Rolls come from the playthrough seed, turn number, user id and Skill id: the same four give the same roll, and changing any one gives an independent roll.
- [ ] A use lands in the order cost, Remove Effects, other rows: a heal that costs Health at full Health ends full when it heals at least its cost, and a cure keeps the Effect its own Skill applies.
- [ ] Remove Effects works by Effect and by tag, and leaves a copy that an item or a trait holds.
- [ ] A save round-trips cooldowns, keyed by holder, and its seed. A save without a seed gains one on load and is otherwise unchanged.
- [ ] A clock edit treats cooldowns as it treats the end times of Effect Copies.
- [ ] The Test Bench runs a Skill for a chosen user and targets and shows the result or the refusal, without changing the world.
- [ ] The glossary gains Skill Use, Cooldown and Playthrough Seed. A changelog fragment is written.
- [ ] The final report gives the export-shape reminder for the save format.
