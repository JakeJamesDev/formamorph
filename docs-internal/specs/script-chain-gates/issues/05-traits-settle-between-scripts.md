# 05: Traits Settle Between Scripts

Status: ready-for-agent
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
- Check Scripts settles the same way and still fires no nested runs.
- Items keep their present unequip rule here. Ticket 06 changes it.

## Acceptance criteria

- [ ] A second table test breaks a requirement with each kind of write: trait, stat, Option, item, weather and time. The next Script reads `enabled` false and `available` false. It runs in live and replay mode.
- [ ] A later Script makes the requirement hold again. The trait returns, and its switch Scripts run once for each switch.
- [ ] The AI's stat change breaks a requirement. The trait is off, and its switch Scripts have run, before the first After the AI Script.
- [ ] A trait whose own switch Script breaks its requirement turns off once and logs once. Two traits that switch each other stop at the caps with a warning.
- [ ] During AI Output: the next sentence's Script reads the trait as off, and no switch Script runs until the landing. A stopped reply applies nothing.
- [ ] After the AI reads what a switch Script fired by the During AI Output landing wrote, for an Option and for weather, however long that Script takes.
- [ ] An Automatic trait turns on before the next Script when a Script's write meets its requirement.
- [ ] Both re-rolls give the turn's traits and the same switch runs.
- [ ] Two starvation cases that ticket 01 left unverified: a pending loss on a Health that an entity owns, and an item whose own bonus moves Health while a loss is pending. Every Gate reader agrees with the settle in both.
- [ ] The bundled world harness runs before and after. Landed lists each changed result, and each trait whose own switch Script breaks its requirement. No expectation changes before the user has seen that list.
- [ ] Landed gives the time of a long chain in a large world, before and after.
- [ ] The Scripts Reference states when a trait settles. The glossary's **Stat Condition** entry no longer says that the game reads stats once per turn commit.
- [ ] A changelog fragment says that a trait with a stat or time requirement can turn off, and run its Scripts, earlier in the turn, and that a trait can end itself.
- [ ] World and save `.json` shape unchanged.

For you: play a few turns in a released world that has traits with stat requirements, and read the log for traits that turn off when you do not expect it.
