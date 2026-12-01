# 02: Stat Enabled Gate

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high

Model rationale: a new world field read by the live-stat pass, which the panel, the AI context, regen and stat code all follow.

## What to build

A stat gets an Enabled field of Requirement rows on its own panel, the same gate entities and locations have. A Condition with no owner reads the stat's holder. The stat is on while any row holds, and always on with no rows. A warning shows when the rows read only the stat itself, since it could never turn back on, as the entity gate warns.

In this ticket the old stat default and the trait and Option toggles still work: a stat is live only when the old result says on and its Enabled gate holds. Ticket 03 migrates the old fields and removes them.

## Acceptance criteria

- [ ] The stat panel shows an Enabled field of Requirement rows, with a hint that says what no rows means.
- [ ] Live stats are computed per holder: a stat whose gate does not hold is hidden from the panel and the AI, with regen and stat code paused, as an off stat is today.
- [ ] A Condition with no owner reads the stat's holder; a trait Condition flips the stat as the holder gains and loses the trait.
- [ ] The self-read warning shows when every row reads only that stat.
- [ ] World format 15's signal covers the new field; entity cards carry it.
- [ ] Tests at the live-stat computation and the stat panel field, with a guard proved to bite.
- [ ] World-Editor-Stats and WorldFormat document the field; CONTEXT.md names the stat Enabled gate.
- [ ] Changelog fragment written.

For you: a stat gated on a trait, toggled in play, in the panel and the AI context.
