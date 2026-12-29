# 05: Traits Settle Between Scripts

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: No named risk. The spec settles the order, the caps and the exceptions, and the stat, item, weather and time cases were reproduced on 2026-12-28. The save shape does not change.

## What to build

A trait turns off before the next Script when its requirement breaks, and returns when the requirement holds again (Q5, Q10).

Today a stat write leaves such a trait with `enabled` true and `available` false until the turn's end.

- After each Script the order is: its writes, the Gate World, the trait settle, the nested runs, then the next Script. The settle runs only when the Script moved a value that a Gate reads. It covers every kind of write.
- **When a Trait Switches** Scripts run at once for each change, under the present depth caps and action totals. The log names each change once.
- Traits also settle once before the first After the AI Script, over the AI's stat changes, regen and the turn's end time. Its switch Scripts run before that first Script. With no After the AI Script, the per-turn settle does this work, as today.
- During AI Output settles traits for the next sentence's Scripts, but runs no switch Script until the landing (Script Run Order Q36 and Q42).
- A trait whose own switch Script breaks its requirement now turns off at once. This is a stated behavior change, not a fault.
- An Automatic trait that a Script's write allows turns on in the same settle. Ticket 03 found that it waits for a later settle today.
- A switch Script that the During AI Output landing fires runs beside the turn today, so After the AI can start first and read old values. Reproduce it, then make After the AI wait for it. Each Timing reads what the nested runs before it left (Q8, Q9).
- A switch Script that runs in the settle before After the AI, or between its Scripts, is part of After the AI. Its `clock.advance` counts as an After the AI call: the next Script reads it, and the commit lands it once.
- Ticket 04 found that a switch Script fired by a landing in the middle of a turn loses its `clock.advance`. Check which cases remain after this ticket. Tell the spec session before you change one that is not in After the AI.
- The Running Turn already holds the latest Options, weather and time. Each settle here reads them from there.
- Check Scripts settles the same way and still fires no nested runs.
- Items keep their present unequip rule here. Ticket 06 changes it.

## Acceptance criteria

- [x] A second table test breaks a requirement with each kind of write: trait, stat, Option, item, weather and time. The next Script reads `enabled` false and `available` false. It runs in live and replay mode. (`scriptLanding.gates.test.ts`, the `BROKEN` table (also a trait's own stat row), live and replay.)
- [x] A later Script makes the requirement hold again. The trait returns, and its switch Scripts run once for each switch. (`scriptLanding.gates.test.ts`: the same table's restore half.)
- [x] The AI's stat change breaks a requirement. The trait is off, and its switch Scripts have run, before the first After the AI Script. (`scriptLanding.gates.test.ts`, "over the AI's stat change".)
- [x] A trait whose own switch Script breaks its requirement turns off once and logs once. Two traits that switch each other stop at the caps with a warning. (`scriptLanding.gates.test.ts`, the own-switch and depth cap tests.)
- [ ] During AI Output: the next sentence's Script reads the trait as off, and no switch Script runs until the landing. A stopped reply applies nothing.
- [x] After the AI reads what a switch Script fired by the During AI Output landing wrote, for an Option and for weather, however long that Script takes. (`scriptLandingTurn.test.ts`, "lands them before the After the AI batch starts". It failed before the fix. It runs live only.)
- [x] An Automatic trait turns on before the next Script when a Script's write meets its requirement. (`scriptLanding.gates.test.ts`, the Automatic trait test.)
- [x] A switch Script that runs in After the AI advances 60 minutes. The next Script's clock includes them, and the commit lands them once, live and in a stat re-roll. (`scriptLanding.gates.test.ts`, the 60 minute test, live and replay.)
- [x] The Scripts Reference list of Scripts whose `clock.advance` moves no story time is still correct for **When a Trait Switches**. (Passing Time in `Scripts-Reference.md`, and the landing case pinned in `scriptLandingTurn.test.ts`.)
- [x] Both re-rolls give the turn's traits and the same switch runs. (`scriptLanding.gates.test.ts`: replay mode (stat re-roll) and the Regenerate Choices test.)
- [x] Two starvation cases that ticket 01 left unverified: a pending loss on a Health that an entity owns, and an item whose own bonus moves Health while a loss is pending. Every Gate reader agrees with the settle in both. (`scriptLanding.gates.test.ts`, the two starvation tests.)
- [x] The bundled world harness runs before and after. Landed lists each changed result, and each trait whose own switch Script breaks its requirement. No expectation changes before the user has seen that list. (See Landed.)
- [x] Landed gives the time of a long chain in a large world, before and after. (See Landed.)
- [x] The Scripts Reference states when a trait settles. The glossary's **Stat Condition** entry no longer says that the game reads stats once per turn commit. (`Scripts-Reference.md`, `World-Editor-Traits.md` and `GLOSSARY.md`.)
- [x] A changelog fragment says that a trait with a stat or time requirement can turn off, and run its Scripts, earlier in the turn, and that a trait can end itself. (`changelog.d/script-chain-gates-05.md`.)
- [x] World and save `.json` shape unchanged. (The diff changes no export type.)

For you: play a few turns in a released world that has traits with stat requirements, and read the log for traits that turn off when you do not expect it.

## Landed

**Behavior**

- A settle runs after a Script that moves a stat a Condition reads, a trait, an Option, an item, the weather or the time. It repeats until no trait moves.
- The During AI Output landing now waits for the switch runs it fires. After the AI reads their writes.
- Their `clock.advance` still moves no story time (spec session ruling, 2026-12-28).
- A switch Script's `player.show` and `player.tell` take the tag of the Timing whose chain fires it. The During AI Output landing keeps `switch`; it saved `output` before this ticket.

**Bundled worlds.** The world tests give no changed result: 515 of 515 pass on the base code and on this change. Only one bundled trait has a **When a Trait Switches** Script (Rampage, Berserk State). It has no requirement, so no bundled trait's own switch Script breaks its requirement.

**Long chain.** 50 After the AI Scripts, 300 gated traits, 60 stats, one run on Main-PC:

| Stats that a Gate reads | Before | After |
|---|---|---|
| All 60 | about 700 ms | about 1,180 ms |
| 5 | about 580 ms | about 700 ms |

**Not verified**

- No new test stops a reply during AI Output. The test shows that nothing lands before the reply ends, and the stop path did not change.
- The landing test has no slow switch Script, and no replay case.
- No play session in the app.

**For you:** play a few turns in a released world that has traits with stat requirements, and read the log for traits that turn off when you do not expect it.

Also for you: a `player.show` image from a **When a Trait Switches** script can now show above the narration. This happens when a Before the AI change starts the switch (spec session ruling A, 2026-12-28).
