# 01: Log a Refused Weaker Effect

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: one new Effect event beside started and ended, worded as they are. No saved field, prompt text or world shape changes.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Effects; Q17; Seam 3)

## What to build

A player drinks a weaker potion while a stronger dose of the same Effect is active. Today nothing happens and nothing says why. Now the log says that the new dose was too weak.

The strength rule does not change. The Modifier settle reports the refusal as an Effect event, so every applier gets it: items, Skills and scripts. This ticket owns the wording and the naming of that line. Ticket 03 words its power-0 line the same way.

## Acceptance criteria

- [ ] A weaker reapply of a held Refresh or Extend Effect changes nothing and reports one event. An equal or stronger one reports none. Stack never refuses, so it reports none.
- [ ] The player's log shows one line for a refusal by an item, a Skill and a script. The test reads the log text on each path.
- [ ] The line names the Effect as its "started" line does: placeholders filled in, the holder by name, and no id.
- [ ] An unidentified or hidden item keeps its cover name in the line.
- [ ] A Hidden Effect's refusal stays out of the player's log.
- [ ] The event makes no stat callout.
- [ ] The Test Bench shows the refusal, and no longer shows its "renewed" line for a refused application.
- [ ] The settle test that pins today's silence now expects the event (Q17 changes it on purpose).
- [ ] The Effects wiki page says that a refused weaker dose shows in the log.
- [ ] A changelog fragment is written.
