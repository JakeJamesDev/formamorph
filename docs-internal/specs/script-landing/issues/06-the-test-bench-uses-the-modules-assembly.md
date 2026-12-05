# 06: The Test Bench Uses The Module's Assembly

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: the ticket has a For you line, and a changed finding is a judgment the gates cannot make.

## What to build

An author who runs the Test Bench's script check gets the world play gives a script at turn one, and the bundled-world tests do too. This is the effort's first intended behavior change.

- The bench builds a turn-one playthrough read and takes the module's assembly and inventory step (Q11).
- A script on the bench now reads the Body world, the turn-one memories, pins, lore toggles and scene, and the Scripts tab's row order.
- After a script's inventory write, the settle's automatic unequips apply to the state the next script reads (Q17).
- The bench keeps its own walk. Each script runs alone and reports its own result. A script play would not run still runs. No item run and no switch run fires, and each switch script keeps its own sample run (Script Run Order Q26, Q38, Q47 stand).
- The bench lands nothing and changes no world.
- The bundled-world test harness takes the same assembly.
- This ticket owns the turn-one playthrough read.

## Acceptance criteria

- [ ] The bench and the bundled-world harness build their state through the module; neither holds its own assembly.
- [ ] A bench test shows a script that reads a Body pick, a memory, a pin and a lore toggle reports no finding where it reported one before.
- [ ] A bench test shows the script after an inventory write reads the item as unequipped when the write broke its equip requirement.
- [ ] A bench test shows no When Unequipped run and no switch run fires from that write.
- [ ] The check runs over every bundled world before and after; the Landed section lists each finding that appeared, changed or went away, with the cause.
- [ ] A bench run leaves the world it checked equal to the world before, shown by a test.
- [ ] The check's run time over the largest bundled world is measured before and after and stated in the Landed section.
- [ ] The Test Bench wiki page says what the script check gives a script, if it says so today.
- [ ] A changelog fragment in the Fixed bucket for authors.
- [ ] World and save `.json` shape unchanged.

For you: open the Test Bench on Emberwatch and on one world with item scripts, run the script check, and judge whether each new or missing finding is right.
