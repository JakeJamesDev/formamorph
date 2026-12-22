# 07: Skills Tab

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: the default: it copies the Effects tab and the entity panel patterns, and no named risk holds.
Spec: `docs-internal/specs/skills/spec.md` (UI; stories 30, 31, 47, 48)

## What to build

The player opens a Skills tab after Effects and sees each Skill they hold: its name, description, cost, time left on its cooldown and why it cannot be used. A character's panel shows that character's Skills the same way. There is no Use control yet.

This ticket owns the Skill row that 08 adds the Use control to.

## Acceptance criteria

- [x] The tab lists every Skill from the shared lookup, with cost, cooldown left and the refusal reason. (`GamePanels.skills.test.tsx`, `skillRows.test.ts`.)
- [x] A Combat-only Skill reads as unusable out of combat, with its reason. (`skillRows.test.ts`.)
- [x] The cooldown left updates as story time passes. (`GamePanels.skills.test.tsx`: the live clock and a past page's own cooldowns.)
- [x] A reason never reveals a hidden trait or a hidden stat, by the rules the panels use today. (`skillRows.test.ts`, a hidden stat the user lacks included.)
- [x] A character's panel shows its Skills with the same rows. An unmet stranger's panel reveals no more than it does today. (`GamePanels.skills.test.tsx` for the rows; `skillRows.test.ts` for the stranger's generic reason. The stranger popup is unchanged.)
- [x] A player or character with no Skills sees what the Effects tab shows in the same case. (`GamePanels.skills.test.tsx`: the tab's empty line, no tab without Skills, nothing in the popup.)
- [x] The tab and the entity panel have dev-route entries. Frames in `.scratch/frames/` show them in both themes, at desktop and mobile width. (`fixture=entitySkills`, `tab=skills` and `modal=entity`; eight frames in `.scratch/skills-07/frames/`.)
- [x] Labels and reasons are written from a facts list per the Writing Guide. A changelog fragment is written. (`play.json`, `docs-internal/changelog.d/skills-07.md`.)

## Landed

The tab and the popup use one row (`SkillRows`). `skillPlayOf` in `src/lib/skillPlay.ts` is the one builder of a `SkillPlay` from game state, agreed with 03 and 06. Ticket 08 adds Use to the player's rows.

**Not verified**

- A library persona's or an added entity's Skills have no test of their own.
- The help search vectors are not rebuilt.

**For you**

- Open the Skills tab with a mix of ready, cooling down and unusable Skills, and judge whether the reasons are clear: `.scratch/skills-07/frames/skills-tab-dark-desktop.png`.
- A Condition on your Skill can name a stranger you have not met, as trait lock lines can today. Decide whether that needs a ticket.
