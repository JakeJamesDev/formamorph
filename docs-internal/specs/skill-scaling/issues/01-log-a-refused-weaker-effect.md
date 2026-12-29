# 01: Log a Refused Weaker Effect

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: one new Effect event beside started and ended, worded as they are. No saved field, prompt text or world shape changes.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Effects; Q17; Seam 3)

## What to build

A player drinks a weaker potion while a stronger dose of the same Effect is active. Today nothing happens and nothing says why. Now the log says that the new dose was too weak.

The strength rule does not change. The Modifier settle reports the refusal as an Effect event, so every applier gets it: items, Skills and scripts. This ticket owns the wording and the naming of that line. Ticket 03 words its power-0 line the same way.

## Acceptance criteria

- [x] A weaker reapply of a held Refresh or Extend Effect changes nothing and reports one event. An equal or stronger one reports none. Stack never refuses, so it reports none. (power and equal-dose tests in `modifierSettle.power.test.ts`; Stack asserts no `tooWeak`)
- [x] The player's log shows one line for a refusal by an item, a Skill and a script. The test reads the log text on each path. (log text tests: item and script in `settle.effects.test.ts`, Skill in `skillUse.test.ts`)
- [x] The line names the Effect as its "started" line does: placeholders filled in, no holder and no id. (placeholder test in `modifierSettle.power.test.ts`)
- [x] An unidentified or hidden item keeps its cover name in the line. ("keeps %s item's cover name" in `settle.effects.test.ts`)
- [x] A Hidden Effect's refusal stays out of the player's log. (Hidden test in `modifierSettle.power.test.ts`)
- [x] The event makes no stat callout. (`modifierCallouts.test.ts`)
- [x] The Test Bench shows the refusal, and no longer shows its "renewed" line for a refused application. ("says a weaker dose was too weak" in `skillBench.test.ts`)
- [x] The settle test that pins today's silence now expects the event (Q17 changes it on purpose). (now expects the event and its line)
- [x] The Effects wiki page says that a refused weaker dose shows in the log. (`docs/World-Editor-Effects.md`, Power section)
- [x] A changelog fragment is written. (`docs-internal/changelog.d/skill-scaling-01.md`)

## Landed

**Not verified**

- The log in a running game. Tests read the log text from the settle and the Skill landing only.
- A script that uses an item with a weaker dose may log the line twice. The review found this by reading code. "started" lines take the same path, so it predates this ticket.

**For you**

- Read the line "… was too weak to apply" in the game log: drink a weaker potion while a stronger dose is active.
