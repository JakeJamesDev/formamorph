# 09: Report Unknown Names in World Doctor

Status: ready-for-agent
Blocked by: 05 — Mark Unknown Names in the Editor
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the rules, the severities and the ids, and the rule tests check them.
Spec: `docs-internal/specs/script-names/spec.md` (World Doctor; Q9, Q10, Q12; stories 31 to 34 and 41)

## What to build

World Doctor reports a name that the world does not have, in any script of the world, also in one that the author has not opened. `location.name === "Cellar"` gives no error when Cellar exists.

- The rules for names ask the module and read every script: World, World Tool, item, Effect, Skill, stat, trait, and the scripts of links. The other rules keep their current scripts.
- The rules for unknown stats, Bodies and media keep their ids and severities.
- One new rule reports errors for the other kinds, and one reports warnings, with the editor's severities. Compared text goes to the warning rule.
- A finding of a new rule is identified by kind and name too.
- The rule for a script that overrides a trait asks the module.
- The old readers for compared stat names, assigned Body names and media names go away with this ticket.

The World Doctor false error is in v3.12.0, so it gets a Fixed line. Another changelog line says that a world that looked clean can show new findings.

## Acceptance criteria

- [ ] A typo of each kind in a stat, item, Effect, Skill and World Tool script gives one finding, with the editor's severity for that place.
- [ ] A finding opens the row that holds the script.
- [ ] `location.name === "Cellar"` and `e.name === "Mira"` in a loop over entities give no finding when the name exists.
- [ ] A dismissed stat finding from before this ticket stays dismissed.
- [ ] With two typos in one script, dismissing one leaves the other.
- [ ] The rule for a script that overrides a trait still finds what its tests find today.
- [ ] Every bundled world gives no new finding, or the ticket fixes the world.
- [ ] No reader outside the module keeps a list of maps, calls or members that hold a name.
