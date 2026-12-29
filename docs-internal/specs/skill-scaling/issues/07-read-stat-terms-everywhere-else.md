# 07: Read Stat Terms Everywhere Else

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: two existing readers of Skill rows learn the new fields, and tests check their whole output.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Other readers of a Skill row; Seam 5)

## What to build

An author asks Formaquestion what a Skill does, and the answer includes the equation. An author imports an entity whose Skill scales with a stat, and the stat comes along.

Formaquestion's pages use their own English words, so this ticket shares no wording with the editor in ticket 05.

## Acceptance criteria

- [ ] The Formaquestion Skill page prints the equation, the limits and the rounding of a scaled row.
- [ ] The Effect page lists each Skill that applies the Effect, and prints a scaled power as its equation.
- [ ] A plain row prints as before on both pages.
- [ ] World Arrival follows the stats that terms read, on stat rows and on Apply Effect rows. A user term follows as the holder's own stat. A target term follows as a world part, or as the holder's own stat when the Skill's target is The User.
- [ ] The term's side decides this, not the side the row acts on. A test covers a user term on a target row and a target term on an "On the user" row.
- [ ] A term whose stat does not exist breaks neither reader.
