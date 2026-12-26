# 02: World Doctor Reads Every Gate

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's table fixes the list, each fault was reproduced, and the shared world checks the result.

**What to build:** World Doctor warns about a weather that the world does not allow, and about a percent of a stat with no range, in every Gate. Both read the new Gate module (Q1, Q4, D1, D5, D9, D12; spec, The Gate module and World Doctor).

This ticket owns three things that later tickets use:

- **The module:** the Gates of each record kind, the read and the rewrite of one record, and the walk of a whole world.
- **The guard:** the type walk that the test of Formaquestion's trait list has today. That test reads it from here afterwards.
- **The shared world:** a Condition in every Gate.

- [x] Each Gate is declared once, in a form that a rewrite can use without a second list. (`gatePlaces` in `src/lib/gates.ts`; `gates.test.ts` rewrites each record kind from it)
- [x] The rewrite returns the same object when it changes nothing. It covers the stored Blueprint value beside an Override. (`gates.test.ts`: same object, and the stored Blueprint value)
- [x] The world walk gives each Gate its record and what a Condition with no owner reads there. It reads no catalog text. (`worldGates`; the module imports no catalog)
- [x] A new Gate field fails the typecheck until the list names it or skips it with a reason. The Body's backdrop image is skipped with a reason. (typecheck fails with `skills.requires` removed)
- [x] Each Gate in the shared world gives the weather warning, one row per Gate. A world stat's Enabled and a Skill's Requirements are the two that failed before. (`rules.gates.test.ts`, one row per Gate; each of the 23 list lines fails a test when changed)
- [x] A weather that only the stored Blueprint value of an Override names gives no warning. (`rules.gates.test.ts`, Blueprint-value-only case)
- [x] Each Gate gives the percent warning, one row per Gate. It comes only when every stat the Condition can read has no range. (`rules.gates.test.ts`, percent and Blueprint cases)
- [x] An image uses the image rule, and every other Gate uses the trait rule, Layers included. Each finding opens on its record, in that record's section. (`rules.gates.test.ts`, rule id, item and section per Gate)
- [x] The untyped search for weather Conditions is gone. (`weatherConditionsIn` removed)
- [x] The shared world with good Conditions gives neither warning. (`rules.gates.test.ts`, allowed weather and ranged stat)
- [x] The Landed section lists each World Doctor finding that changed in the bundled worlds, with its reason. (below)
- [x] Docs: the Test Bench page, where it describes these findings. One changelog fragment. (`docs/Test-Bench.md`, Issues; `changelog.d/gate-list-02.md`)

## Landed

**Bundled worlds:** no World Doctor finding changed in any of the eight. Each world was migrated and run through the rules at the base commit and at this one, and the two finding lists match.

**Changes beyond the ticket**

- The literal guard now reads `skip()` as a developer callee, as it does `temporarySkip`.
- Nine type-closure file manifests list `gates.ts` and `skips.ts`. No type closure changed.
- A weather warning still reports on an image that shows nothing. A percent warning does not, as before.
- An embedded Layered Image on the Map Background opens the Map Background's first image. It has no slot of its own.

**Not verified**

- A click on a finding in the running app. The tests check the item id and section that the click reads.

**For you**

- Give a world stat an **Enabled** requirement with a weather that the world does not allow. World Doctor lists it, and a click opens the stat.
