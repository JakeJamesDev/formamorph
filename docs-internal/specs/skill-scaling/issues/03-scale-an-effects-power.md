# 03: Scale an Effect's Power

Status: ready-for-human
Blocked by: 01, 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: the shape, the equation and the log wording exist after 01 and 02, and tests settle every rule.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Skill Use module; Effects; Q1, Q7, Q12, Q19; Seam 1)

## What to build

A Skill can apply an Effect that is stronger for a stronger user. Ward from a caster with more Faith protects more. When the power comes out at 0, the Effect does not apply and the log says so.

A group Skill that applies an Effect to its own user applies it once, at the strongest result across the targets, so the order of the targets never matters.

## Acceptance criteria

- [x] An Apply Effect row with terms applies at the power the equation gives, never rounded. The equation is ticket 02's `scaledPower`, and an absent power is a base of 1. At Least and At Most apply. — `skillUse.test.ts` "applies the equation’s power unrounded…"
- [x] On targets, each target gets its own power. — `skillUse.test.ts` "gives each target its own power"
- [x] An "On the user" row with a target term applies once, at the strongest of its results. Tests cover Refresh, Extend and Stack, each with the targets in both orders. — `skillUse.test.ts` "applies an On the User row once at its strongest result under Refresh/Extend/Stack"
- [x] A power of 0 never reaches the Modifier settle, which reads it as full power. An "On the user" row is dropped only when every result is 0. — `skillUse.test.ts` "drops an application at power 0…", "drops an On the User row only when every target’s result is 0"
- [x] A dropped Effect leaves one log line for its holder, with the naming and the Hidden Effect rule of ticket 01's line. The test reads the player's log text. — `skillUse.test.ts` "drops an application at power 0…", "keeps a Hidden Effect’s drop out…"; reads `landSkillUse().log`, the text the player's log gets
- [x] The Test Bench shows the dropped Effect too. — `skillBench.test.ts` "shows an Effect dropped at power 0…"
- [x] An Effect Copy keeps the power it started with, and a plain power works as today. — `skillUse.test.ts` "leaves a held copy at the power it started with…", "carries an Apply Effect row's duration and power"
- [x] The Effects wiki page says that a Skill can set a power too. — `docs/World-Editor-Effects.md`, Power section
- [x] A changelog fragment is written under the Skills topic. — `docs-internal/changelog.d/skill-scaling-03.md`

## Landed

**Not verified**

- Nothing from the criteria. No screen changed, so no UI check ran.

**For you**

- Nothing to judge in play yet: no editor can set a scaled power until ticket 06.

Review: two reviewer agents (Standards, Spec). Fixed: a same-named Effect could hide the Test Bench's renewal line. Left as is: a dropped and a refused dose share one event, so the Bench subtracts one from the other. For ticket 04: `skillUseLanding`'s `over` does not pass `SkillUseWrites.dropped` on yet.
