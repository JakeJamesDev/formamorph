# 07: Skills Tab

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: it copies the Effects tab and the entity panel patterns, and no named risk holds.
Spec: `docs-internal/specs/skills/spec.md` (UI; stories 30, 31, 47, 48)

## What to build

The player opens a Skills tab after Effects and sees each Skill they hold: its name, description, cost, time left on its cooldown and why it cannot be used. A character's panel shows that character's Skills the same way. There is no Use control yet.

This ticket owns the Skill row that 08 adds the Use control to.

## Acceptance criteria

- [ ] The tab lists every Skill from the shared lookup, with cost, cooldown left and the refusal reason.
- [ ] A Combat-only Skill reads as unusable out of combat, with its reason.
- [ ] The cooldown left updates as story time passes.
- [ ] A reason never reveals a hidden trait or a hidden stat, by the rules the panels use today.
- [ ] A character's panel shows its Skills with the same rows. An unmet stranger's panel reveals no more than it does today.
- [ ] A player or character with no Skills sees what the Effects tab shows in the same case.
- [ ] The tab and the entity panel have dev-route entries. Frames in `.scratch/frames/` show them in both themes, at desktop and mobile width.
- [ ] Labels and reasons are written from a facts list per the Writing Guide. A changelog fragment is written.

- For you: open the Skills tab with a mix of ready, cooling down and unusable Skills, and judge whether the reasons are clear.
