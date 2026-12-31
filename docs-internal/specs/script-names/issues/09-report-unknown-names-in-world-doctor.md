# 09: Report Unknown Names in World Doctor

Status: ready-for-human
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

- [x] A typo of each kind in a stat, item, Effect, Skill and World Tool script gives one finding, with the editor's severity for that place. `rules.scriptNames.test.ts`: "a typo in a %s script", 16 kinds in 10 homes.
- [x] A finding opens the row that holds the script. `rules.scriptNames.test.ts`: "the row a finding opens". An entity's own-stat, own-trait and link scripts open the entity row, as before.
- [x] `location.name === "Cellar"` and `e.name === "Mira"` in a loop over entities give no finding when the name exists. `rules.scriptNames.test.ts`: "a name that exists".
- [x] A dismissed finding for a stat used as a map key, from before this ticket, stays dismissed. A compared stat name moves to the warning rule. `rules.scriptNames.test.ts`: "dismissal".
- [x] With two typos in one script, dismissing one leaves the other. `rules.scriptNames.test.ts`: "dismissal".
- [x] The rule for a script that overrides a trait still finds what its tests find today. `rules.test.ts`: the `script-overrides-trait` tests.
- [x] Every bundled world gives no new finding, or the ticket fixes the world. `rules.scriptNames.test.ts`: "the bundled worlds".
- [ ] No reader outside the module keeps a list of maps, calls or members that hold a name.
- [x] `owner.stats.Power` and `owner.traits.Brave` in an item, Effect or Skill script get no mark and no finding when an entity can hold them. A typo gets a warning in the editor. `rules.scriptNames.test.ts`: the held-script owner tests.
- [x] `drone.json` has no mark and no finding for its nine places. `rules.scriptNames.test.ts`: "give no editor mark".

## Landed

**Not verified**

- "No reader outside the module keeps a list": `namedImageWrites` in `codeRenameChains.ts` keeps `MEDIA_ROOTS` and `NOT_MEDIA_PATHS`. Only the media rename scope reads it. `routesIn` in `statCodeTargets.ts` also remains, for stat uses and moves. The four readers this ticket names are gone.
- The editor marks and World Doctor rows were checked by tests only, not in the running app.

**For you**

- The nine `drone.json` places (Cannon Shot, Barrage, Siege Shell: `owner.stats.Power`, `owner.stats.Firepower`, the `target.stats` write) were wrong checks. The scripts are right.
- A compared stat name is now a warning under `script-doubtful-name`. A dismissed finding for one can return once.
- A typo in `owner.stats` of an item, Effect or Skill script is a `script-doubtful-name` warning, not `script-unknown-blueprint-owner-stat`.
- Two scripts on one record with the same typo share a dismissal. The spec identity is kind and name.
- Item, Effect and Skill boxes now read with `self` as the record, in World Doctor too.
- The Opening reader: the editor already used the module. `openingNameReferences` and `mediaNameKeys` had no caller, so both are deleted with their reader tests.
- `stats.find(...)` is now an unknown stat named `find`. `stats` is a map.

**Mutation check**

- M1 test: a typo in an entity script / held-script owner tests (`rules.scriptNames.test.ts`).
- M2 test: is no wrong name, in `rules.scriptNames.test.ts`.
- M3 same-behavior: only a member name reaches a shadowed child, and `markUnknown` returns a member unchanged.
- M4 test: is no wrong name: `return entities.Mara.name;`.
- M5 test: names no single entity for a trait when the holder is unknown.
- M6 test: names no single entity for a trait when the holder is unknown.
- M7 same-behavior: every text list with `entity` in it has it first.
- M8 test: counts them in the collapsed row of each rule.
- M9 same-behavior: the reader tests for the `anyOwner` key, not for its value.
- M10 test: the held-script owner tests.
- M11 test: the compared Body row.
- M12 same-behavior: the per-world cache changes speed only.
- M13 same-behavior: the per-world cache changes speed only.
- M14 same-behavior: the per-world cache changes speed only.
- M15 same-behavior: the per-world cache changes speed only.
- M16 same-behavior: only a member name reaches a shadowed child, and `markUnknown` returns a member unchanged.
- M17 test: is no wrong name: `return entities.Mara.name;`.
- M18 test: keeps the other finding.
