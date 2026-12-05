# 06: The Test Bench Uses The Module's Assembly

Status: ready-for-human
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

- [x] The bench and the bundled-world harness build their state through the module; neither holds its own assembly. Both call `assembleScriptRun` over `turnOneRead` (`src/lib/turnPipeline/turnOneRead.ts`); Test Code too (Q23). The read itself rebuilds play's render functions as pure ones; see Landed.
- [x] A bench test shows a script that reads a Body pick, a memory, a pin and a lore toggle reports no finding where it reported one before. `scriptCheck.test.ts` › "reads a Body pick, the start’s pins, the memories and the lore toggles"; red under the base bench (reinstated once).
- [x] A bench test shows the script after an inventory write reads the item as unequipped when the write broke its equip requirement. "reads the item as unequipped once the write breaks its requirement…"; red with the settle removed.
- [x] A bench test shows no When Unequipped run and no switch run fires from that write. Same test: the Sword's When Unequipped and Armed's switch script each write Seen, and Seen stays 0.
- [x] The check runs over every bundled world before and after; the Landed section lists each finding that appeared, changed or went away, with the cause. Every world, with no persona and with each world persona.
- [x] A bench run leaves the world it checked equal to the world before, shown by a test. "leaves the world it checks as it was"; red with a world write reinstated.
- [x] The check's run time over the largest bundled world is measured before and after and stated in the Landed section.
- [x] The Test Bench wiki page says what the script check gives a script, if it says so today. `docs/Test-Bench.md` Check Scripts; `docs/Scripts-Reference.md` Test Code regen lines.
- [x] A changelog fragment in the Fixed bucket for authors. `docs-internal/changelog.d/script-landing-06.md`, under World Editor.
- [x] World and save `.json` shape unchanged. No type in `src/types` changed.

For you: open the Test Bench on Emberwatch and on one world with item scripts, run the script check, and judge whether each new or missing finding is right.

## Landed

**Bundled worlds, before and after.** Check Scripts ran over all eight bundled worlds, with no persona and with each world persona. No finding appeared, changed or went away: every run reported none before and none after.

**Run time.** Median of nine runs, base walk against new walk, same machine and process. Rampage, the largest bundled world (most scripts, largest file): 53.4 ms → 50.7 ms. Emberwatch: 54.6 ms → 61.0 ms with no persona; 53.7 → 54.8 and 49.7 → 49.3 ms under its personas.

**What a script now reads on the bench and in Test Code.** Each character's Body, the placeholder values the starting location and the in-force traits pin, After's one-hour regen (Q24), and the Scripts tab row order through the assembly. Memories read empty and nobody is in scene (Q12: no history). Lore toggles read the authored values, as at turn one in play.

**Moved test values.** Three Test Code expectations moved to the regenerated values (Q24). Two slime spread tests raised their Panic input by the hour's decay (Q25). The ruling's message named 50 → 52; the Dock Worker build keeps the default Steady Hands pick, so Panic decays 4 an hour and the input is 54 (reads 50). The Morbid Curiosity build replaces Steady Hands in its group, decays 2, and takes 65 as ruled. Three Test Code tests in `StatManager.testCode.test.tsx` (the no-persona switch, the persona writes that did nothing, the authored-entity list) gain `body: { id: null, locked: false }` on the persona and cast entries, because Test Code now hands the sandbox the Body world (Q27).

**Review fold-ins.** A During AI Output write holds its unequips for the After batch on the bench, as play does (Q36); test "holds a During AI Output write’s unequips". `pinsFor` reads only the entities that are on and `libraryIn` follows the persona, as play's do. The harness recomputes its stat traits in force for the build it passes.

**Not verified**

- The no-run guard (Seen stays 0) was not proved by reinstating a fired item or switch run; its read is shown by the setup check in the same script.

**For you**

- Open the Test Bench on Emberwatch and on one world with item scripts, run the script check, and judge whether each new or missing finding is right.
- Test Code now gives a script the Body world, the start's pins, and one hour of regen before an After the AI box's code. Check one stat box with regen in **Test Code**: its value reads one hour of regen above the start (Q23, Q24).
- The slime world checks "half of max Panic" after the hour's decay, so a turn that starts at 50 Panic spreads at the slow rate. Judge whether that is what the world means (Q25).
- Follow-up candidates: a picked Opening reaches the `opening` global but not the gates (weather, daypart, Opening Conditions), as before this ticket; and no test yet compares a play-built read with `turnOneRead` at turn one, so the copied render functions can drift.
