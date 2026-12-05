# 09: Cut The Mounted Script Tests

Status: ready-for-human
Blocked by: 05, 07, 08, 10, 11
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: long pattern work. A wrongly deleted test hides a gap from the gates, so the keep-list goes to the user before a delete.

## What to build

The order of a script's landing is asserted once, at the Script Landing's interface. The mounted game-view tests keep only what needs React (Q7, Q18).

- Read every mounted game-view test that defines a script. Sort each test case: its assertion can be made at the module's interface, or it needs React.
- Keep one mounted test for each mode (live turn, replay, between turns) and every case that needs React. The lost-write test for Each Turn landings (Turn Landing Q37) is kept.
- Send the keep-list and the delete-list to the spec session and wait for the user's answer before a file is deleted.
- For each deleted case, name the interface test that replaces it. Write the replacement where none exists.

## Acceptance criteria

- [x] The Landed section holds the full sort: each mounted case, keep or delete, and the reason or the replacement test's name. The deletes are below; all 663 cases are in [09-mounted-test-sort.md](../09-mounted-test-sort.md), beside the spec (Q38).
- [x] The user approved the lists before the first delete; the Landed section quotes the approval.
- [x] Each replacement test is proved to bite: the fault it guards is reinstated once and the test goes red. 16 distinct existing tests and 1 new one replace the 21 cases. Every fault a deleted case guards was reinstated once: 18 proofs for the existing replacements, the new test's own, and two more for the 3-hour case (its hours come from the clock write, and it ticks once per turn), all red. Each mutation and its red line is in the sort file's Bite Proofs.
- [x] One mounted test stays for each mode. Named below; each file is untouched.
- [x] From ticket 06's landing: the Test Bench's no-run guard (Q17) is proved to bite. Firing the settle's When Unequipped runs in `checkScripts` turned `scriptCheck.test.ts` "reads the item as unequipped once the write breaks its requirement, and fires no item or switch run" red.
- [x] The mounted game-view test time for the deleted files is measured before and after and stated in the Landed section.
- [x] The spec's Problem Statement count of mounted script tests is corrected to the number this ticket found. Ten named for scripts, 61 in all.
- [x] No changelog fragment: nothing a player can see changed. Only tests changed.

## Landed

**The sort (Q7, Q18, Q37):** 663 mounted cases in 61 files, each `it.each` row counted once. Keep, not a landing assertion: 144. Keep, needs React: 482. Keep, only cover of a module path: 16. Delete: 21. No whole file was deleted. Four bodyWrites cases ("fits the new Body in the next script in the list", "… when an item script writes both", "refuses what only the old Body held", "… in a before script") stay: each would need a new test, and each also asserts one run across detached landings.

**The approval (Q38).** The question put to the user: "Ticket 09 sorted all 663 mounted script test cases in 61 files. It proposes to delete 21 cases in seven files and keep 642; no whole file goes. Each of the 21 asserts something a test below the view already asserts (20 existing tests, 1 new), and the ticket reinstates each guarded fault to show the replacement goes red before it deletes. Do you approve the delete-list?" The user's answer: "Approve the 21 deletes (Recommended)".

**The deletes and their replacements** (every replacement went red with its fault reinstated):

| Mounted case | Replacement |
|---|---|
| rerollMemory "keeps the memory of a turn saved before the record" | `turnLanding.memory.test.ts` "keeps the memory of a turn saved before the record, whatever the replay writes" |
| rerollMemory "keeps the turn's time and place when a replayed script writes others" | `turnLanding.memory.test.ts` "change no hours, Effect end, weather, place, offer or discovery" |
| rerollMemory "leaves pin A / pin B as the player changed it, and rewrites no other pin in its place" (2 rows) | `scriptMemory.test.ts` "takes out the line of a changed pin by its call, wherever its note stands" |
| rerollMemory "gives no memory to a turn saved before the record that held none" | `turnLanding.memory.test.ts` "keeps the memory of a turn saved before the record, whatever the replay writes" |
| rerollMemory "changes no row of a turn saved before the record" | the same |
| choicesWrite "hold the edits of two scripts in run order" | `turnChoicesWrite.test.ts` "hands each script the list the scripts before it left" |
| choicesWrite "show the list the earlier scripts left when a later one fails as a bad write" | `turnChoicesWrite.test.ts` "keeps the list the earlier scripts left when a later run fails as a bad write" |
| choicesWrite "stay the AI's, with no AI field, when no script changes them" | `turnChoicesWrite.test.ts` "is absent when no script changed the list" |
| choicesWrite "put back the AI's list and drop its field when a stats re-roll's scripts no longer change it" | `turnLanding.test.ts` "puts the AI list back over a saved scripted one, and leaves choices alone otherwise" |
| choicesWrite "lands no stat write, trait switch or discover from the rerun" | `turnChoicesWrite.test.ts` "lands the choices write and drops a stat write, a trait switch, a discover and a memory" |
| choicesWrite "answers a confirm with false and shows no tell, and the script's write after them lands" | `turnChoicesWrite.test.ts` "answers every player call at once and shows nothing, and the script runs on" |
| eachTurn "runs once over a 3-hour rest, reading 180 minutes" | NEW `scriptLandingBetweenTurns.test.ts` "hands a tick the hours it covers as minutes" |
| eachTurn "runs once per copy of a Stack Effect" | `turnLanding.effects.test.ts` "runs expiry first: a copy that ended does not tick, and each scripted copy left ticks once, in ledger order" |
| eachTurn "does not run for a Before the AI copy shorter than the turn, which ends at expiry" | `turnLanding.effects.test.ts` "never ticks a Before the AI copy shorter than the turn: it ends at expiry" |
| bodyWrites "fails the script on an unknown Body name and changes nothing" | `statCodeExecutor.body.test.ts` "fails the script on a name the world has no Body for, and writes nothing" |
| scriptInventory "lands its give once" | `scriptLandingBetweenTurns.test.ts` "lands a switch run's inventory write through one Item Instance commit" |
| outputScripts "passes a sentence unchanged when its script throws, and the turn goes on" | `statCodeTurn.output.test.ts` "passes the sentence unchanged when a script throws, logs its name and timing, and runs the next" |
| rerollOutput "lands none for a turn saved before the field" | `turnLanding.test.ts` "stores no output writes for a run that wrote none, and its re-roll lands none" |
| rerollOutput "stores one entry per script run that wrote, and nothing for a run that wrote nothing" | `outputRun.test.ts` "lands what the run landed, one write after another, with no output script run" |
| rerollOutput "stores no field for a turn whose output script wrote nothing" | `turnLanding.test.ts` "stores no output writes for a run that wrote none, and its re-roll lands none" |

**One mounted test per mode:** live turn, `GameViewer.scriptReadMoments.test.tsx` "reads the entity writes of every earlier script of the turn, each timing as the Reference states"; replay, `GameViewer.rerollParity.test.tsx` "lands the stats and log lines the live turn landed"; between turns, `GameViewer.switchScript.test.tsx` "runs on the player's switch-on and switch-off, and the write lands at once". The Turn Landing Q37 lost-write test in `GameViewer.eachTurnLanding.test.tsx` stays.

**Test time**, the seven touched files, one run each on the same machine, summed per-file time: 202.5 s → 138.4 s (111 → 90 cases). The 21 cut cases took 38.4 s of the before run; the kept cases took 164.1 s before and 138.4 s after, so the other 25.7 s is run-to-run load. Per file, before → after: rerollMemory 56.0 → 36.0, choicesWrite 29.6 → 18.9, eachTurn 30.0 → 20.4, rerollOutput 29.4 → 21.0, bodyWrites 24.8 → 18.3, outputScripts 16.4 → 11.9, scriptInventory 16.4 → 11.9.

**Findings for the close triage:**
- `movedVerbs` in `src/lib/scriptMemory.ts` drops a replayed row verb aimed at a pin the player changed. Removing the drop turns no test red at any level, mounted cases included. It predates this ticket.
- 16 kept cases are the only cover of a module path (sorted "only cover" in the sort file): the switch runs an Item Instance commit fires (betweenTurnLoop, scriptInventory), the persona `fromWorld` path (personaSwitchScript), a library persona as the Custom Persona owner (emberwatchItems), `replayedStatResponse`'s stored-changes fallback (choicesWrite), and the four bodyWrites cases above. Each could move to an interface test in a later effort.

**Not verified:** nothing unticked.

**For you:** none. Nothing a player sees changed.
