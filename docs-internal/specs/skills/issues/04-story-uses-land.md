# 04: Story Uses Land

Status: ready-for-agent
Blocked by: 03
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: prompt text, save shape and concurrency: a new pass, stored uses on the turn record, and the landing order against the Inventory and stat passes.
Spec: `docs-internal/specs/skills/spec.md` (Skill pass, Turn Pipeline, Narrator context (stat line), Probe gate, Log; Q22, Q23, Q25, R3–R6, R8)

## What to build

The player types "I cast Heal on Mara", or a character casts one in the story. After narration, the Skill pass finds the use and the engine lands the result it already rolled: cost, cooldown and rows, with log lines and stat deltas that name the Skill. A stat re-roll replays the same uses.

This ticket owns the Skill pass, the stored uses, the log lines and the stat-pass line. Scripts come in 05.

## Acceptance criteria

- [ ] The pass runs only when the table holds at least one hit or miss, and not on a written page one.
- [ ] A failed or malformed pass lands no uses and the turn finishes, in serial and in parallel mode.
- [ ] A detected use lands with the outcome the narrator saw, with no second check of cost, cooldown or Condition. Two uses that overspend one stat both land and stop at its min.
- [ ] A refused Skill, an unknown Skill or user, a second use of one Skill by one holder, and a Skill marked already used all land nothing.
- [ ] Targets resolve against the Inventory pass's owner list, new arrivals and stranger labels included. Only "one" reads the returned targets, and the first valid one wins. With no valid target the use charges nothing and logs why.
- [ ] Uses land after the Inventory changes and before the stat-pass deltas. They land through `landSkillUse` from 02, with the turn's inventory state.
- [ ] The cooldown starts at the turn's final end, a turn length changed by a script included.
- [ ] The stat re-roll replays the stored uses with their outcomes and does not rerun the pass. The record round-trips in the save.
- [ ] The stat pass and the Stat Pick get a line that names the usable Skills and the stats they change, and that does not claim the readings already hold the changes.
- [ ] The log shows each hit, miss and refusal with its stat changes, and stat deltas name the Skill as their source.
- [ ] The pass has pinned samplers and a preset field, and shows in the AI Context viewer.
- [ ] Probe numbers with in-batch controls show: a typed use is detected, an unrelated action gives no use, and the stat pass does not double a Skill's change, live and on a re-roll.
- [ ] The probe compares the hit rate of the Skills NPCs use with the authored chance. A skew is reported to the spec session, with a reworded outcome tried first. (Ticket 03's first full run on Formamorph AI's model: 83 of 92 NPC picks were hits, against 54% on offer.)
- [ ] The glossary gains Skill pass. A changelog fragment is written.
- [ ] The final report gives the export-shape reminder for the save format.
- [ ] The Skills docs page no longer says that Skills do nothing in play (R23).

- For you: type a few Skill uses in your own words, and let a companion heal you. Check that the log matches the story.
