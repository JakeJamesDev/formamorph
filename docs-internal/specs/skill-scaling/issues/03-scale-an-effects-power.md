# 03: Scale an Effect's Power

Status: ready-for-agent
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: the shape, the equation and the log wording exist after 01 and 02, and tests settle every rule.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Skill Use module; Effects; Q1, Q7, Q12, Q19; Seam 1)

## What to build

A Skill can apply an Effect that is stronger for a stronger user. Ward from a caster with more Faith protects more. When the power comes out at 0, the Effect does not apply and the log says so.

A group Skill that applies an Effect to its own user applies it once, at the strongest result across the targets, so the order of the targets never matters.

## Acceptance criteria

- [ ] An Apply Effect row with terms applies at the power the equation gives, never rounded. At Least and At Most apply.
- [ ] On targets, each target gets its own power.
- [ ] An "On the user" row with a target term applies once, at the strongest of its results. Tests cover Refresh, Extend and Stack, each with the targets in both orders.
- [ ] A power of 0 never reaches the Modifier settle, which reads it as full power. An "On the user" row is dropped only when every result is 0.
- [ ] A dropped Effect leaves one log line for its holder, with the naming and the Hidden Effect rule of ticket 01's line. The test reads the player's log text.
- [ ] The Test Bench shows the dropped Effect too.
- [ ] An Effect Copy keeps the power it started with, and a plain power works as today.
- [ ] The Effects wiki page says that a Skill can set a power too.
- [ ] A changelog fragment is written under the Skills topic.
