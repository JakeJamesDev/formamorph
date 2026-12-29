# 07: Read Stat Terms Everywhere Else

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: two existing readers of Skill rows learn the new fields, and tests check their whole output.
Spec: `docs-internal/specs/skill-scaling/spec.md` (Other readers of a Skill row; Seam 5)

## What to build

An author asks Formaquestion what a Skill does, and the answer includes the equation. An author imports an entity whose Skill scales with a stat, and the stat comes along.

Formaquestion's pages use their own English words, so this ticket shares no wording with the editor in ticket 05.

## Acceptance criteria

- [x] The Formaquestion Skill page prints the equation, the limits and the rounding of a scaled row. (`tablePages.test.ts`, "prints a scaled row as its equation, with its direction, limits and rounding")
- [x] The Effect page lists each Skill that applies the Effect, and prints a scaled power as its equation. (`tablePages.test.ts`, "prints a scaled power of a Skill as its equation"; the existing "lists a Skill that applies it")
- [x] A plain row prints as before on both pages. (the unchanged "reads a filled one" snapshot and "lists a Skill that applies it")
- [x] World Arrival follows the stats that terms read, on stat rows and on Apply Effect rows. A user term follows as the holder's own stat. A target term follows as a world part, or as the holder's own stat when the Skill's target is The User. (`keep.test.ts`, "the walk to Skills, Effects and Bodies", the term cases)
- [x] The term's side decides this, not the side the row acts on. A test covers a user term on a target row and a target term on an "On the user" row. (`keep.test.ts`, "a user term on a row on others" and "a target term on a row on the user"; a walk by the wrong side fails them)
- [x] A Lower row reads as a loss on the Skill page. Today it prints its base as a plain gain. (`tablePages.test.ts`, the "On the target: Grit -(…)" line)
- [x] A term whose stat does not exist breaks neither reader. (`keep.test.ts`, "a term whose stat is gone"; `tablePages.test.ts`, "a deleted stat")

## Landed

Two review agents read the diff. The spec session removed the criterion about new stat ids, since no arrival gives a stat a new id.

**Not verified**

- Nothing.

**For you**

- Nothing.
