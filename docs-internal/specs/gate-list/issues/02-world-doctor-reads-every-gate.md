# 02: World Doctor Reads Every Gate

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec's table fixes the list, each fault was reproduced, and the shared world checks the result.

**What to build:** World Doctor warns about a weather that the world does not allow, and about a percent of a stat with no range, in every Gate. Both read the new Gate module (Q1, Q4, D1, D5, D9, D12; spec, The Gate module and World Doctor).

This ticket owns three things that later tickets use:

- **The module:** the Gates of each record kind, the read and the rewrite of one record, and the walk of a whole world.
- **The guard:** the type walk that the test of Formaquestion's trait list has today. That test reads it from here afterwards.
- **The shared world:** a Condition in every Gate.

- [ ] Each Gate is declared once, in a form that a rewrite can use without a second list.
- [ ] The rewrite returns the same object when it changes nothing. It covers the stored Blueprint value beside an Override.
- [ ] The world walk gives each Gate its record and what a Condition with no owner reads there. It reads no catalog text.
- [ ] A new Gate field fails the typecheck until the list names it or skips it with a reason. The Body's backdrop image is skipped with a reason.
- [ ] Each Gate in the shared world gives the weather warning, one row per Gate. A world stat's Enabled and a Skill's Requirements are the two that failed before.
- [ ] A weather that only the stored Blueprint value of an Override names gives no warning.
- [ ] Each Gate gives the percent warning, one row per Gate. It comes only when every stat the Condition can read has no range.
- [ ] An image uses the image rule, and every other Gate uses the trait rule, Layers included. Each finding opens on its record, in that record's section.
- [ ] The untyped search for weather Conditions is gone.
- [ ] The shared world with good Conditions gives neither warning.
- [ ] The Landed section lists each World Doctor finding that changed in the bundled worlds, with its reason.
- [ ] Docs: the Test Bench page, where it describes these findings. One changelog fragment.

For you: give a world stat an **Enabled** requirement with a weather that the world does not allow. World Doctor lists it, and a click opens the stat.
