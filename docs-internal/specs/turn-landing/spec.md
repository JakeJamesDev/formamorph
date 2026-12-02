# Spec: Turn Landing

Status: ready-for-agent
Spec session: turn-landing — spec

One module lands a finished turn's results in one order. The live turn and the stat re-roll both use it, and the stat re-roll stops drifting from the live turn. Decision record: [ADR-0019](../../../docs/adr/0019-turn-landing-is-one-module-with-an-effects-port.md).

## Problem Statement

A player who re-rolls a turn's stats can get results the turn itself could never have produced.

- A stat or trait change that a During AI Output script made disappears after the re-roll.
- A re-roll can add or skip the starvation penalty that the turn did not.
- When an After the AI script advanced the clock, the re-rolled stat code and regen see a different turn length.
- A script that checks who is present can take a different branch in the re-roll.
- A memory pin that a script made from the old stats stays after the stats change.
- A Stop during the re-roll can leave the turn half put back.

The cause is in the code's shape. The view holds two hand-written copies of the landing order: one for the live turn and one for the stat re-roll. The order is the logic, and it lives in comments. The copies have drifted, and one earlier drift bug is already recorded in the re-roll copy. Only tests that mount the whole game view can reach either copy.

## Solution

The Turn Landing becomes one module outside React. It owns every step from the During AI Output writes to the armed snapshot. The live turn and the stat re-roll are two modes of it. Each step the re-roll skips is named in the module.

The player sees a stat re-roll that replays the turn as it ran: the same script inputs, the same turn length, the same starvation check, and script memory that follows the new stats. A stopped re-roll puts the turn back whole.

## Rulings

- **Q1.** The Turn Landing owns the whole landing. The stat re-roll is a mode of it, and the module names the steps that mode skips.
- **Q2.** The module is React-free. The view passes one effects port of trusted callbacks, as it passes the derivation callback in ADR-0001.
- **Q3.** Drift between the live turn and the stat re-roll is fixed in this effort. Where the two differ with no recorded reason, the re-roll takes the live turn's behavior.
- **Q4.** The choices re-roll stays outside the Turn Landing. It shares only the turn patch and the snapshot arming.
- **Q5.** The landing starts at the During AI Output writes, after the reveal hold. It ends when the snapshot is armed and the before box's undo is cleared. The move offer, the reveal hold, the turn count, the started flag and the scene image stay in the view.
- **Q6.** Every mounted game-view test stays as it is. New tests at the module's interface are added. Pruning duplicates is a later decision.
- **Q7.** A new ADR records the module and its port. The glossary gets a Turn Landing entry. ADR-0001 gets a pointer.
- **Q8.** Landing order: first extract the live landing with no behavior change; then route the stat re-roll through it with every difference kept as a named mode difference; then one ticket per fix.
- **Q9.** Fix. A Stop during a stat re-roll puts the whole turn back, bar deltas and page snapshot included. The ticket starts with a test that reproduces the fault; if it does not reproduce, the ticket closes with that finding.
- **Q10.** Fix. The stat re-roll lands the turn's During AI Output writes as saved, with no script run, as it does for On Call writes.
- **Q11.** Fix. The starvation check reads the pre-turn stats in both modes. The re-roll matches the live turn.
- **Q12.** Fix. The stat re-roll runs stat code with the turn's duration from before After the AI clock writes, then ticks the extra hours after the code, as the live turn does.
- **Q13.** Fix. Scripts replayed by the stat re-roll read the cast and the location that the live turn gave them.
- **Q14.** Fix. The stat re-roll re-makes a script's meets, memory pins, named memory writes and memory edits. This changes the keep rule in the Script Run Order spec for memory.
- **Q15.** Fix, in its own ticket. The choices re-roll fires the turn's After Tool calls again.
- **Q16.** Fix. In a stat re-roll, the later scripts of the turn read the scripted choices, as in the live turn.
- **Q17.** Additive fields on the saved turn are allowed for Q10, Q12 and Q13. A turn saved without them re-rolls as it does today.
- **Q18.** The stat re-roll also re-makes lines a script appended to the turn's memory and script diary lines. Location, time and scene entities stay kept.
- **Q19.** Two test seams: the Turn Landing's interface with a recording fake port, and the existing mounted game-view tests. Q9 and Q15 are tested mounted, because their code stays in the view.

- **Q20.** Saved-turn fields. Ticket 06 adds the During AI Output writes in the shape a saved On Call write uses. Ticket 07 adds one number: the turn's hours before After the AI clock writes, absent when it equals the stored hours. Ticket 08 uses the pre-turn snapshot where it can, and brings any new field to the user through the spec session before it adds one.
- **Q21.** The Turn Landing reads the Effect copies once, at its start, and works the Effect step out once, at the turn's final end, in both modes. No mode difference is left for the step, and it leaves the Turn Commit. An independent review on 2026-12-01 rejected the two alternatives: a re-roll that works the step out in its own code sits behind tests that cannot see drift, and a step saved on the turn is wrong when a re-rolled script applies a different copy.
- **Q22.** Saved On Call and During AI Output writes carry their Effect writes, so an Effect those scripts applied survives a stat re-roll. This replaces the Effects spec's named follow-up.
- **Q23.** Ticket 07 also closes the Effects spec's R32 gap: the stat re-roll applies at the turn's first end time and retimes to the final one, as the live turn does. The earlier acceptance of that gap is replaced, because the pre-code hours are now saved.
- **Q24.** Ticket 04 ruling, from Q15 and Turn Reply Q21. The choices re-roll fires the After Tool calls so that the scripts after a Tool in the chain read what it wrote. A Tool's own choices write still drops, as it does everywhere (Turn Reply Q21 stands), and no other Tool write is kept. Q15's wording of "a Tool's choice edit" means a choice edit that depends on a Tool's After call.
- **Q25.** Ticket 01 ruling, from Q5. Three steps between the reveal hold and the output-run writes are landing steps and keep their place: the AI's choices show when no script batch holds them, the turn read takes the finished page, and the opening hour is seeded. The turn count stays in the view and runs right after the landing returns. The clear of the turn-start items goes with the before-box undo clear, inside the landing. The two small view helpers the landing needs move to a lib file with no logic change; ticket 01 owns the move.
- **Q26.** Ticket 02 rulings, from Q3, Q8 and Q9. Three things are permanent parts of the stat re-roll mode: its stat request, sent after the Inventory pass; its skip of the three opening steps in Q25, which the saved turn already landed; and its own choices step, which shows the scripted list or puts the AI's list back (Script Run Order Q18). Two more are named differences that later tickets remove. The re-roll patches the stored turn before the wait for stat code, which is the point past which a Stop no longer restores; ticket 03 owns it under Q9. The re-roll resets the bar deltas before the replay and not after the Inventory pass, so bar movement from a trait-switch script in the replay stays where the live turn drops it; by Q3 the re-roll takes the live reset, in ticket 13.
- **Q27.** Ticket 02 ruling, on new evidence. The stat re-roll skips the clear of the before-box undo and the turn-start items, permanently: it runs over a turn that already landed and has none of its own. Clearing them could wipe a newer turn's undo when a stopped re-roll keeps landing after the player sends a new turn. That race is a Stop fault and belongs to ticket 03 under Q9.
- **Q28.** Ticket 05 rulings, from Q11. The threshold stats are fixed input to the landing in both modes: the stats the turn was sent with, and in a re-roll the pre-turn snapshot's stats with their names resolved under the snapshot's own pins. The choices re-roll has the same wrong read and is fixed in ticket 05, in the view (Q4 stands). Open, not ruled: in a re-roll the starvation check and regen read the Stat Enabled gates as they are after the turn; ticket 05 records it and does not change it.
- **Q29.** Ticket 07 rulings, from Q12 and Q20. The saved number holds the hours the After the AI stat code ran with: after On Call clock writes, before During AI Output and After the AI clock writes. It is absent when it equals the stored hours. The choices re-roll charges its replayed After the AI scripts the same hours, in the view (Q4 stands), and is fixed in ticket 07.
- **Q30.** Ticket 03 rulings, from Q9, Q26 and Q27. Both modes write the stored turn through one port entry at the live position; the re-roll passes only the fields it changes and the view merges them, so a field a background pass added meanwhile survives. A Stop ends the re-roll landing at every await and the view restores from one captured state, taken at one point; the live landing still continues on Stop. The restore runs at the Stop press, before the input unlocks. Log lines, callouts and toasts already shown stay. Open, not ruled: a stopped choices re-roll can still write its choices over a newer turn; ticket 03 records it and guards only the shared cleanup.
- **Q31.** The Stat Enabled gates gap that ticket 05 recorded gets its own ticket, 14. By Q3 the re-roll reads the gates the turn was sent with. This closes the open point in Q28.
- **Q32.** Ticket 08 fields, the user's ruling, with the ticket's intent answers. Three optional fields join the saved turn, each stored only when it differs from its default: the place the player stood at when the turn was sent; the place the After the AI scripts stood at; and the cast book those scripts read, stored as its difference from the page snapshot's book. A fourth, the before box's cast book, is not added: the re-roll places the pre-turn cast at the start place, and the lost "come along" acceptance on a Go is an accepted gap. The before box reads the turn-start cast as well as the place. Settle, Each Turn and switch runs read what the After the AI batch reads. The before box and the threshold stat names resolve location pins under the start place. The choices re-roll takes the same reads, in the view (Q4 stands). In-scene state comes from the same place and book; met characters stay with ticket 09.
- **Q33.** Q13 and Q32 replace NPC Schedules Q219, the user's ruling with Q219 in front of them. A re-roll's After the AI and item scripts read the cast as the turn's did, where Q219 had them read the live places to keep the save shape unchanged. Ticket 08 changes the one mounted expectation that asserted Q219, the two Scripts Reference lines and the Q219 note; that expectation is the one exception to Q6. The drift list had called this difference unexplained, which was wrong: it was ruled and documented.
- **Q34.** Two of ticket 03's findings get tickets. Ticket 15: an Each Turn script's landing can lose the turn's own stat and trait changes, in both modes; it starts with a browser reproduction, and ticket 11 waits for it because both touch the Each Turn step. Ticket 16: a Stop of a choices re-roll restores the turn's choices and lets nothing reach a newer turn. This closes the open point in Q30. A third finding gets no ticket and stays a named gap: a script run that a panel action started before a re-roll, and that lands during it, is dropped by a Stop.
- **Q35.** Script memory in a re-roll, the user's ruling on new evidence: full scope, in two tickets. Ticket 09 found that memory pins, notes and text edits are not in the turn snapshots, that a script's edit carries no mark of its source, and that removing a turn's script memory would also delete what its On Call and During AI Output scripts wrote. Ticket 09 re-makes the turn-keyed memory (pins, named writes, appended lines, diary lines, meets) and adds one optional field that keeps the On Call and output scripts' memory and the turn's script pin texts. Ticket 17 adds an optional undo record for script edits, removals and verdicts. In both, the player's own edit or deletion always wins, a turn saved without the data re-rolls as it does today, and a re-roll keeps the characters the narration introduced. All of a turn's keyed script memory is re-made, the runs after the batch and player-action runs included, since a re-roll already undoes those actions' trait and item state. One mounted test asserted the replaced keep rule for memories and diary lines; ticket 09 changes its memory half, the second exception to Q6.
- **Q36.** Ticket 14 rulings, from Q3 and Q31. The gates difference reproduced in a mounted probe. The re-roll takes the gates the live turn had: for the player, those in force when the landing starts, with the before box's and On Call runs' switches; for entity stats, those the turn was sent with. The same gates decide which stats the re-roll asks about, which asks land, and what replayed scripts read as enabled. Runs after the batch keep the live read. The live turn does not change; where its extra-hours tick reads rendered gates, that stays as a named difference. The choices re-roll takes the same read, in the view. In a re-roll, the start, before-box and On Call runs read the snapshot's World Option values with the replay's own writes, as the live runs did; without that, a before box that sets an Option reports no write and the gates come out wrong. Open, not ruled: the After the AI batch, Option-gated traits and the shown Options still read the values from after the turn, and the live extra-hours tick depends on render timing when the AI's own stat change crosses a gate.
- **Q37.** Ticket 15 rulings, from Q34 and Effects R29. The fault reproduced in a real browser: in a turn with an Each Turn script, the AI's stat change, regen and an After the AI script's stat and trait writes were lost, on every such turn. The landing waits, through one port entry, until a render holds the writes it queued, before the Each Turn scripts run, in both modes; ticket 15 owns that entry. A second tick that reads the first tick's queued pin, lore, media or Option writes stale breaks R29 and is fixed the same way if a test shows it. The browser check stays as an end-to-end spec.
- **Q38.** Ticket 16 rulings, from Q30 and Q34. A save loaded while a choices re-roll runs abandons it, as for the stat re-roll. A Stop of a choices re-roll writes no page snapshot and puts back the stored turn's own choices. A script run that a panel action started keeps landing through that Stop, because the choices re-roll's restore undoes no state the run depends on. The quiet replay checks the Stop at each await.
- **Q39.** Ticket 11 rulings, from Q21 and Effects R31. The live read of the Effect copies moves from before the reveal hold to the landing's start. The copies can change in between only through a script run nobody awaits: a run waiting on a player question, a detached switch run, or a library persona that finishes loading. A copy such a run applies or shortens inside the hold is then held when the step reads, so it can end or tick this turn, as a Before-applied copy already does. That change is accepted. Effects are unreleased, so it gets no changelog entry. Read from source.
- **Q40.** Three of ticket 14's five findings get tickets, the user's ruling. Ticket 18: a re-roll's After the AI scripts and Option-gated traits read the World Option values the turn had. Ticket 19: the live turn's extra-hours tick takes the landing's fixed gates; this is a live-turn behavior change the user ruled in, the one exception to "the re-roll moves, the live turn does not". Ticket 20: the re-rolled Inventory pass reads the turn's gates for currency stats. This closes the open points in Q36. Two findings stay named gaps: in a replay, placeholder pins and trait gates read the clock, weather and gates from after the turn; and when one replayed script settles items or Effects and a later one writes without a settle, the gates leave the first settle out.
- **Q41.** Ticket 17 rulings, from Q17 and Q35. The undo record sits inside ticket 09's field, one entry per memory row with the row's verdict, text edit and note before and after. A turn whose landing ran scripts and changed no row stores an empty record, so an absent record means only "saved before the record" and such a turn re-rolls as today. The kept On Call and During AI Output memory also carries those runs' memory verbs. A row the player changed keeps the player's value, is not written by the replay, and stays in the new record. A row with no entry follows the live rule; that is a named gap. The choices re-roll's scripts read memory and met characters as at the turn's start.

## User Stories

1. As a player, I want a stat re-roll to keep what a During AI Output script changed, so that a trait the narration turned on does not vanish.
2. As a player, I want a stat re-roll to apply the starvation penalty exactly when the turn applied it, so that a re-roll never costs Health the turn did not.
3. As a player, I want a re-rolled turn to charge the same hours to stat code as the turn did, so that per-hour script math gives comparable numbers.
4. As a player, I want regen in a re-roll to tick in the same order as in the turn, so that a stat near its cap lands the same way.
5. As a player, I want a script that checks who is present to see the same cast in a re-roll, so that it takes the same branch for the same scene.
6. As a player, I want a script that checks my location to see where the turn ran, so that a turn that moved me does not re-roll as if it began at the destination.
7. As a player, I want a memory pin a script made from my stats to follow the re-rolled stats, so that memory never states something the stats no longer support.
8. As a player, I want a named memory a script wrote to be rewritten by the re-roll, so that its text matches the new result.
9. As a player, I want a character a script marked as met to be met only when the re-rolled script still says so.
10. As a player, I want lines a script appended to the turn's memory to be made again by the re-roll, so that they match the new stats.
11. As a player, I want script diary lines to be made again by the re-roll, so that a character's diary matches what happened.
12. As a player, I want a re-roll to leave my location, the clock and the scene's cast alone, so that a stat re-roll never rewrites the scene.
13. As a player, I want Stop during a re-roll to put the turn back exactly as it was, so that I never play on from a half-applied state.
14. As a player, I want the stat bars to show the turn's changes again after a stopped re-roll, so that the bars match the stats.
15. As a player, I want paging back after a stopped re-roll to show the turn as it was, so that the page snapshot is never a mid-re-roll state.
16. As a player, I want Re-generate Choices to apply a Tool's choice edit again, so that the new list has the same Tool effects as the old one.
17. As a player, I want scripts that run late in a re-rolled turn to read the choices the scripts set, so that an item script sees the same list as in the turn.
18. As a player with a save from before this change, I want re-rolls of old turns to work as they did, so that loading an old save breaks nothing.
19. As a player, I want the live turn to play exactly as before, so that this change costs me nothing in normal play.
20. As a world author, I want a stat re-roll to run my scripts over the same inputs as the turn, so that I can reason about my world's rules once.
21. As a world author, I want During AI Output scripts to count in re-rolled turns, so that their effects are as reliable as After the AI scripts.
22. As a world author, I want a Script World Tool's After call to fire in a choices re-roll, so that Tool-driven choices stay consistent.
23. As a developer, I want the landing order in one module, so that a new step is added once.
24. As a developer, I want each step the stat re-roll skips to be named in the module, so that a skipped step is a decision and never an omission.
25. As a developer, I want to test the landing order without mounting the game view, so that an order bug fails a fast test.
26. As a developer, I want one test that lands the same commit in both modes and compares the results, so that drift fails a test when it appears.
27. As a developer, I want the mounted tests untouched during the refactor, so that the safety net does not move with the code.
28. As a developer, I want each drift fix in its own ticket, so that a regression traces to one change.
29. As a developer, I want the game view to shrink by the landing and the re-roll's copy, so that the god node loses a cluster.
30. As a player, I want an Effect that a Tool's script gave me to still be there after a stat re-roll, so that a re-roll never removes it.
31. As a player, I want an Effect that a During AI Output script gave me to still be there after a stat re-roll.
32. As a player, I want an Effect applied during a turn to wait for the next turn before its Each Turn script runs, in a re-roll as in the turn.
33. As a player, I want a refreshed Effect to end at the same time after a re-roll as after the turn, when a script changed the turn's length.
34. As a player, I want a stat re-roll to leave the weather alone, so that re-rolling stats never plays a weather change.
35. As a developer, I want the Effect step worked out in one place, so that the live turn and the re-roll cannot read the Effect copies at different points.

## Implementation Decisions

- **The module.** The Turn Landing sits with the Turn Pipeline, after the commit computation. It is a plain async operation outside React. It takes the Turn Commit, the turn's own locals, the mode, and the effects port.
- **The effects port.** One object of trusted callbacks that the view supplies. Its entries are the existing domain operations the landing calls today: land the output run, land the Inventory pass, apply stat changes, run stat code, pass time, tick regen, place followers, write the stored turn, land memory writes, settle the turn, run item events, arm the snapshot. The port has one production implementation. It is not a plugin point (ADR-0019).
- **Pure helpers stay direct imports.** Functions that compute from plain values (entity moves, code-write merge, called-over characters) are called by the module itself and are not port entries.
- **Reads.** Values fixed for the whole landing arrive as plain input. Values that can change across an await are read through the port at the moment of use.
- **Order (live mode).** Effect copies read → Effect time set to the turn's first end → AI choices shown unless a script batch holds them → turn read takes the finished page → opening hour seeded → output-run writes → cast book for the pass → Inventory pass → bar delta reset → stat changes with the After the AI batch → time passes → wait for stat code → code writes merged → scripted choices → extra hours → Effect time set to the final end, copies retimed → code move → early Go taken as the turn's move → World Weather reported and set → meets → follower placement → stored turn → memory pins, named writes, memory writes → discoveries → Effect expiry → Each Turn scripts → settle → item events → snapshot armed → before-box undo cleared.
- **Stat re-roll mode.** It runs the same order over the saved turn. It skips, by name: the code move, the early Go, the clock advance, the World Weather, discoveries, follower placement, and the move offer clear. Everything else lands. After the fixes, the mode's inputs are: the saved Inventory pass, the saved On Call writes, the saved During AI Output writes, the saved pre-code duration and the saved pass cast.
- **Effect step (Q21).** The landing reads the Effect copies at its start, before the output-run writes, in both modes. A copy held at that read can end or run its Each Turn script this turn; a copy applied later in the landing cannot. The landing works the step out once, at the final end, with the same function the Turn Commit uses today. The Turn Commit stops carrying the step. Until ticket 11, the live mode takes the step from the Turn Commit and the re-roll mode works it out in the view, as a named mode difference.
- **Effect times (Q23).** Both modes apply Effects at the turn's first end from the start of the landing, then retime the copies to the final end once After the AI code has set it. Before-box applications start at the turn's start in both modes.
- **Effect writes in saved script writes (Q22).** The saved-write shape that On Call writes use gains the script's Effect writes. The stat re-roll lays them on at the time the live turn applied them. Ticket 06 owns this addition to the shape; ticket 12 uses it for On Call writes.
- **The reset to pre-turn stays in the view.** The re-roll's reset before the replay, and its restore on Stop, are not part of the landing. Q9 fixes the restore where it is. It moves only if the code-state transaction is built later.
- **Memory in a re-roll (Q14, Q18).** Script memory writes are keyed by turn where they already are (pins, named writes). The re-roll removes the turn's script memory and lands the replay's. Meets and memory edits return to the pre-turn snapshot first, then the replay's land.
- **Save shape (Q17, Q22).** This effort changes the save export shape. Saved script writes gain optional Effect writes (Q22). Up to three optional fields join the saved turn: the During AI Output writes (same shape as a saved On Call write), the turn's duration before After the AI clock writes, and the cast book the Inventory pass was placed with. Each is absent when the turn has nothing to store. A turn without a field re-rolls as it does today for that part. No migration and no version step. World files do not change. Q20 settles the first two fields and how the third is ruled.
- **Choices re-roll (Q15).** It passes the replay's After triggers to its script rerun. Nothing else about it changes.
- **ADR-0001.** Its decision stands. Its sentence that the apply step is thin setters no longer describes the code; ADR-0019 covers the landing.
- **Script Run Order spec.** Its rule that a stat re-roll keeps memories and diary lines is replaced by Q14 and Q18. Location, time and scene entities stay kept.

## Testing Decisions

- A good test lands a commit and asserts what the game would then hold or do: the calls the port received, in order, with the arguments that matter. It never asserts a private helper of the module.
- **Seam A, the Turn Landing's interface.** A recording fake port. Cover: the live order; the re-roll order with each skipped step absent; the same commit landed in both modes gives the same stat inputs (threshold stats, duration, cast, location); During AI Output writes land in a re-roll; extra hours tick after code in both modes; script memory is removed and re-made in a re-roll; scripted choices reach the later scripts; a saved turn without the new fields takes today's path. Prior art: the turn runner tests with a fake request adapter and a fake advance, and the commit computation tests.
- **Effect step at Seam A.** In both modes: a copy held at the landing's start that the turn outlasts ends; a held copy with an Each Turn script runs it once; a copy the output run or a later step applies does not run its script this turn; the step is worked out at the final end when After the AI code moves the clock. The existing mounted re-roll tests cover only copies held before the turn, and would pass if the re-roll read the copies too early, so they do not stand in for these.
- **Seam B, the mounted game view.** The existing tests stay untouched and must stay green through the extraction and the routing tickets. New mounted tests cover Q9 (Stop during a stat re-roll, with and without a before-box write) and Q15 (After Tool calls in a choices re-roll). Prior art: the existing stat re-roll and Stop tests of the game view.
- **No behavior change tickets.** The extraction ticket and the routing ticket change no test expectation. A changed expectation there is a finding to report, not a fix to make.
- **Fix tickets.** Each starts from a failing test that shows the drift. Prove each guard bites by reinstating the old behavior and watching the test fail.
- Never rig a scenario so a step cannot fire. A re-roll test uses a world whose scripts really write at the timing under test.

## Out of Scope

- The turn session: the per-turn state inside the derivation callback (architecture review candidate 6).
- The code-state transaction over the gameplay setters (candidate 2).
- The live Sandbox State assembly (candidate 3).
- Moving the reveal hold, the move offer, the turn count or the scene image out of the view.
- Rewriting mounted tests as interface tests.
- A choices-only mode in the Turn Landing.
- Any change to live-turn behavior. Where the two modes differ, the re-roll moves.

## Further Notes

- The nine differences came from reading source on 2026-11-18. None was reproduced in the running game before this spec. Each fix ticket reproduces its own first.
- Differences already recorded as intended stay: a stat re-roll redoes stats and not the scene (World Tools Q31), it replays the saved Inventory pass (Q53, Q62), and it replays On Call writes as saved (Q39, Q41).
- Fix tickets Q10, Q12 and Q13 each add a saved-turn field, so each carries the export-shape reminder.
- Re-checked on 2026-12-01, 585 commits after the spec. Effects, World Weather and the early Go added landing steps; the plan and the nine differences held. The Effect findings behind Q21 to Q23 were read from source by an independent review and not run.
- A stat re-roll leaves the World Weather and reports no Weather Change. The Weather work recorded that as a named Turn Landing skip.
- Player-visible fixes each get a changelog entry. The extraction and routing tickets get none.
