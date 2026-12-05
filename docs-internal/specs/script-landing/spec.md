# Spec: Script Landing

Status: done
Status note: Closed 2026-12-05. Tickets 01–11, last landing 9c4691150. Review: spec text corrected; two comment fixes in 5bea6f527. 16 gaps deferred to the backlog. Closed red: src/lib/statCodeExecutor.preludeCost.test.ts, which passes when run alone.
Spec session: script-landing — spec

One module outside React builds the state a Script Chain reads, runs the chain, and lands its writes in one order. Play, replay, the Test Bench and the bundled-world tests all use it. Decision record: [ADR-0020](../../../docs/adr/0020-script-landing-is-one-module-with-an-effects-port.md).

## Problem Statement

An author who runs the Test Bench does not see what play does.

- A script that writes inventory causes an automatic unequip in play. The Test Bench applies the write and stops, so the next script on the bench reads an item as equipped that play has taken off.
- The Test Bench gives scripts a thinner world than play: no Body world, no memories, no pins, no lore toggles, no scene.
- The bundled-world tests use a thinner state again.

The cause is in the code's shape. The game view builds the state that a Script Chain reads, and the game view holds the order in which a run's writes land. It does both inside one long callback.

- The Test Bench and the bundled-world tests cannot reach that code, so each keeps its own smaller copy.
- Replay sets up the same run by hand and can drift from the live turn. The Turn Landing effort fixed this class of fault for the turn; the script half is still in the view.
- A landing fires more runs (trait switches, item events, Effect ticks), and each of those lands again. The nesting passes through the view on every level.
- Only tests that mount the whole game view can reach the order. Ten test files named for scripts do that today, and 51 more mounted files define a script: 61 files, 663 cases.
- A new script global needs an edit in the game view.

## Solution

The **Script Landing** becomes one module outside React, beside the Turn Landing.

- The caller hands it one **playthrough read** for each run: the live playthrough, a pre-turn state, or what the run before it left.
- The module builds the Sandbox Snapshot input, runs the Script Chain, and lands the writes through one effects port.
- The module owns the nested runs and their depth cap.
- The Turn Landing calls the Script Landing directly.

The author sees a Test Bench that runs the chain play runs. The player sees no change in the first tickets; later tickets fix replay reads that the triage rules to be faults.

## Rulings

- **Q1.** The Script Landing lands writes through one effects port of trusted callbacks, the ADR-0019 pattern. A pure landing stays a later step.
- **Q2.** The module owns state assembly and landing. The view hands over one playthrough read for each run. Each field keeps the read point it has today.
- **Q3.** The Test Bench and the bundled-world tests use the same assembly and the same inventory settle as play. Narrowed by Q17.
- **Q4.** Every run goes through the module, as named modes: the live turn, the replay, and the runs between turns (switch, item and Effect runs). The module names each step a mode skips.
- **Q5.** The Turn Landing calls the Script Landing directly. The Turn Landing's port loses its script keys.
- **Q6.** Fixes are allowed on the way. Play does not need zero behavior change across the effort. A fix lands only after its finding is ruled (Q10).
- **Q7.** Tests at the module's interface replace the mounted script tests. One mounted test stays for each mode. Each deleted test names its replacement. Amended by Q18.
- **Q8.** The name is Script Landing, in the glossary and in code.
- **Q9.** The module owns the nesting: the switch-script runs, the item-event runs, the Effect ticks and the three land helpers. The view keeps the commits as port effects.
- **Q10.** Reads that use live state on a replay are collected in this spec, verified by an agent, and brought to the user as one triage. No ticket changes one before its ruling.
- **Q11.** The Test Bench builds a turn-one playthrough read and takes the module's assembly and inventory step. It keeps its own walk: each script runs alone and reports its own result, and a script play would not run still runs (Script Run Order Q26 stands). The bench lands nothing. The ticket re-runs the bundled worlds and reports each finding that changes.
- **Q12.** ADR-0020 records the decision. ADR-0019 gets a dated amendment that points to it.
- **Q14 to Q16.** The replay-read triage. See Further Notes.
- **Q17.** Script Run Order Q38 and Q47 stand. On the Test Bench the settle's automatic unequips apply to the state the next script reads. The bench fires no item run and no switch run, and each script keeps its own sample run.
- **Q18.** The cut ticket keeps one mounted test for each mode plus a keep-list: every mounted test whose assertion needs React. It reads each mounted test that defines a script and brings the list to the user before it deletes a file. The lost-write test for Each Turn landings (Turn Landing Q37) is on the list.
- **Q19.** The Test Bench work comes after the module, as in the order of work. No first slice.
- **Q20.** Nine tickets, as published. Q28 and Q34 added tickets 10 and 11, so eleven landed.
- **Q21.** Ticket 01 rulings, from Q2. The assembly takes the base path whenever a run has a base, as today; the source tag does not pick the path. The inventory step and the helpers it needs move into the module in ticket 01, and the view's landing sites call the module's export until tickets 02 to 04 move them. The ticket writes the read-point table at the end of Further Notes on its own branch; the spec session does not edit that part meanwhile.
- **Q22.** Ticket 02 rulings. A port entry is added by the ticket that first calls it: the wait between Effect ticks comes with ticket 04, and the per-turn settle stays a Turn Landing port key. Replay's landed path lands through the module in the live mode until ticket 03 gives it the replay mode. The log lines and callouts of a switch, item or Effect run stay in the view beside the module's copy until ticket 04.
- **Q23.** Ticket 06 rulings, from Q11. Test Code takes the same turn-one read as the Test Bench, so the two still hand a script the same run options, as the glossary's Sandbox Snapshot entry says. The bench's memories read empty, because it has no history; the existing test for that stands. The bundled-world harness maps its inputs onto the read so that no expected value moves; a value that still changes is a finding, and its expectation is not edited.
- **Q24.** Ruled by the user on ticket 06's evidence. Test Code and the Test Bench apply regen before an After the AI run, as play does. Before, their After run read the opening values under a clock that already said one hour. Three Test Code expectations change to the regenerated values; the changelog names it.
- **Q26.** Ticket 03 rulings, from Q4 and Out of Scope. The view keeps the replay's sequence of runs, as it keeps the live turn's; the per-run set-up and the quiet settle move into the replay mode. Each replay run's read takes the values the replay set-up puts in refs today. The view keeps writing those refs until ticket 04, so the runs that ticket owns read as today. The module names the differences between a live and a replayed run in one record, and a two-mode test asserts them exactly.
- **Q30.** Ticket 04 and 07 rulings. Every caller that reaches the commit-then-fire path uses the between-turns mode; an Option change between turns is a sixth. "Two inventory panel actions" means the panel's one commit in two cases: with its own events, and with a settle that unequips. A replay ref goes only where a test or a read from source shows its reader gets the same value at the same time; a leftover ref with a named reader is an accepted result. A Settings Try It during a re-roll keeps reading the replay's place and cast. Ticket 07's proof is a mounted test plus one module test, as ticket 08's is (Q29). Tickets 07 and 08 each add only their own key to the replay view.
- **Q31.** Ticket 04 evidence, accepted under Q30. The Tool-script source reads all seven replay refs through the same set-up as a turn's run, so every replay ref write stays and the frame is written as today. The four forward references become one: a reference to the latest render's between-turns port, read where the four were read. React needs that one late binding, because the set-up and the commits call each other.
- **Q38.** Ruled by the user on ticket 09's sort. Of 663 mounted cases in 61 files that define a script, 21 are deleted and 642 stay; no file goes. Each delete needs its guarded fault reinstated once and its replacement shown red first. The sort found that about 73 % of the cases guard how the view feeds the module, so the effort does not cut the view-test cost as Q7 expected.
- **Q37.** Ticket 09 rulings, from Q7 and Q18. A mounted case stays when its assertion is not a script's read, run or landing; when its fault can live only in the view (what the view hands the module, DOM output, render timing); or when it is the only cover of a module path and no proved replacement exists. A case goes when it asserts what the module assembles, runs or lands from given inputs. Cases are cut singly; a file goes only when every case goes. One interface test may replace several cases, with each guarded fault reinstated once to show it goes red.
- **Q36.** Ticket 05 rulings, from Q5. The Turn Landing takes one injected value with the five script calls under their present names, built by a factory outside React. The Turn Landing imports its type from the Script Landing, never the reverse. The non-script half of the stat-changes call (the AI's response laid on the stats, the diagnostics, the log lines, the chips) moves into the factory behind two new port entries, with a test of its order. The view supplies the held During AI Output run; the module finishes and lands it.
- **Q35.** Ticket 11 rulings, from Q34. The deterministic test is a module test: the before box really runs, what it left is the After run's base, and the live read still holds the older render. The fix is one check in the assembly: a live-source run with a base resolves text under the base's pins. This amends Q21, which said no branch reads the source tag. A run between turns and a live run with no base keep today's path. Ticket 10's test of the old live behavior is replaced by tests of the new one.
- **Q34.** Ruled by the user on ticket 10's evidence. Fix, as ticket 11. In a live turn, a run that has a base resolves its text under that base's pins, so the text does not depend on when React commits. The ticket starts with a deterministic test of the race. Ticket 09 waits for it.
- **Q33.** Ticket 10 ruling, from Q28. The replay-view key is set on both re-rolls. A running test showed the stat re-roll had the fault too: its After the AI batch runs before the render commits the laid pins. Ticket 03's finding for the stat re-roll was read from source and was wrong.
- **Q32.** Ticket 10 rulings, from Q28 and Q2. The fix is one key on the replay view that only the replay callers set; the module builds the text pins from the run's base. A run of the live turn or between turns keeps its resolvers, because changing them moves a read point with no ruling. The names in log lines and callouts keep the render's resolvers.
- **Q29.** Ticket 08 rulings, from Q15, Q16 and Q18. The replay's cast is the pre-turn membership that still has a live record. A pre-turn character the player deleted since the turn is absent from the replay; that is the player's later word, as with Notes. A character the turn discovered is absent. The proof is a new mounted re-roll test, because the fault is in the view's wiring; it goes on ticket 09's keep-list.
- **Q28.** Ruled by the user on ticket 03's evidence. Fix. A choices re-roll resolves a replayed script's text under the pins the turn started with, as the live turn and the stat re-roll do. Ticket 10, which starts with a test that reproduces the fault. Ticket 09 waits for it.
- **Q27.** Ticket 06 ruling, from Q11 and Q23. Three Test Code view-test expectations gain the Body member that the persona and each entity now carry in the sandbox. The matcher stays exact.
- **Q25.** Ruled by the user on ticket 06's evidence. Two slime-world tests fed a Panic value that the hour's decay takes under the script's threshold, which the old harness skipped. Their inputs rise by the decay so each still proves the threshold at the value the script reads, as play gives it; the expected results stay. This narrows Q23's harness rule for these two tests only. The world finding goes to the user: the threshold is checked after the decay.
- **Q13.** Three test seams: the Script Landing's interface with a recording fake port and the real sandbox; the mounted game-view tests, one for each mode; the Test Bench's check interface and the bundled-world harness.

## User Stories

1. As a world author, I want the Test Bench to apply the automatic unequip after a script's inventory write, so that the next script reads the Item Instances play would give it.
2. As a world author, I want the Test Bench to give a script the Body world, so that a script that reads Body picks reports what play reports.
3. As a world author, I want the Test Bench and Test Code to give a script the turn-one pins and lore toggles, so that a script that reads them does not fail only there. Memories read empty there, because no history exists.
4. As a world author, I want the Test Bench to run scripts in the Scripts tab's row order for each Timing, so that a chain reads the writes above it as in play.
5. As a world author, I want a Test Bench finding to mean the same thing after this change, so that I do not relearn the report.
6. As a world author, I want each bundled world's changed findings listed once, so that I know which reports moved and why.
7. As a world author, I want the Test Bench to stay free of side effects, so that a check never changes my world.
8. As a player, I want a live turn's scripts to land as they do today, so that my playthrough does not change under me.
9. As a player, I want a stat re-roll to replay scripts through the same assembly as the live turn, so that a re-roll cannot read a different world by accident.
10. As a player, I want a choices re-roll's quiet replay to use the same assembly, so that the choices come from the same script inputs.
11. As a player, I want a trait I switch between turns to fire its switch scripts as today, so that the Traits tab behaves the same.
12. As a player, I want an item I use between turns to fire its item scripts and their nested runs as today, with the same depth cap.
13. As a player, I want an Effect's Each Turn scripts to tick as today.
14. As a player, I want a Stop during a run to land nothing from that run, as today.
15. As a player, I want the bar deltas, log lines and callouts of a script run to appear as today.
16. As the user, I want each replay read that uses live state listed with proof and an example, so that I can rule on each one.
17. As the user, I want no fix to a replay read before I rule on it, so that behavior never changes silently.
18. As a developer, I want one place that orders a run's writes, so that a new write kind is added once.
19. As a developer, I want the nested runs and their depth cap in one module, so that I can follow one nested run in one test.
20. As a developer, I want to add a script global without an edit to the game view.
21. As a developer, I want a test to land a run with a recording port, so that the order is checked without a mount or a model server.
22. As a developer, I want one test to land the same run in two modes and compare, so that drift between modes fails a test.
23. As a developer, I want the Turn Landing to call the Script Landing directly, so that a Turn Landing test can run real scripts.
24. As a developer, I want the bundled-world harness to use the module's assembly, so that a world test proves what play does.
25. As a developer, I want each deleted mounted test to name the test that replaced it, so that coverage is traceable.
26. As a developer, I want one mounted test for each mode to stay, so that a fault inside a view effect still fails a test.

## Implementation Decisions

**The module**

- The Script Landing is one module outside React, next to the Turn Landing in the turn pipeline.
- Its interface takes a playthrough read, a Timing, the run's turn input (stats before, stats after the asks, the asks, the clock) and a mode. It returns what the run left and what the caller needs next (gate stats, world writes, choices, option writes).
- The run and the landing stay two halves that a caller can use apart. During AI Output executes apart from its landing.

**The playthrough read**

- One value answers every read the assembly makes, and the caller passes one for each run.
- It names its source: the live playthrough; a pre-turn state; or live state passed as the base, which the runs between turns use.
- A base, when present, decides how pins and traits in force are worked out, whatever the source, as today. A live-turn run after the before box is a live source with a base. The source tag names the live-only reads. One assembly branch reads it: the text check for a live run with a base (Q35).
- It can carry a base from the run before it (a replay passes what its earlier runs left) and a world override (a run whose render has not committed yet).
- Each field keeps the read point it has today: a ref read at call time, or the value of the render that sent the turn. The first ticket lists every field with its read point and moves none.
- A field whose read point should move joins the Q10 triage. No ticket moves one before its ruling.
- A read that has no pre-turn counterpart today is named in the module as live-only.
- Authored world data goes in once, apart from the runtime read.
- The first ticket defines the read's shape. Tickets that follow build against it.

**The inventory step**

- The module builds the apply and settle step from the playthrough read. The view stops injecting it.
- The no-settle step stays only for a caller with no world behind it, if one remains after Q11.

**The effects port**

- Trusted callbacks with one production implementation, not a plugin point. As landed they are three ports, one for each part of the module: a run's landing, the runs between turns, and the Turn Landing's calls. The held During AI Output run comes in beside them.
- Commits: stats, entity stats, trait state, Item Instances, code pins, lore toggles, media overrides, Option values, bar deltas (the before-box share included), log lines, callouts, the trait cascade banner.
- Waits: the wait for landed writes between Effect ticks (Turn Landing Q37), and the per-turn settle, which waits for a render and settles that render's state. The wait is an entry of the between-turns port; the per-turn settle stays on the Turn Landing's port (Q22). A settle that reads refs is a behavior change and is not proposed.
- Between turns: the landing of held writes on the latest turn (weather, memory, pins).
- Stop inputs: the play signal, the re-roll signal, the item-run generation and the mounted check. A stopped run lands nothing, as today.
- The module decides when each runs. The view decides what each does to React state.

**Run inputs**

- The prompt host: live, silent for a quiet replay, or replayed answers.
- The run flags that exist today: choices only, replayed, triggers only, and the replay of a saved During AI Output run.
- The action totals a nested run adds to.

**Modes**

- **Live turn:** start, before, On Call, During AI Output and After the AI runs. Lands.
- **Replay:** the same runs over a pre-turn read. The quiet form lands nothing and returns what the run left.
- **Between turns:** switch, item and Effect runs. Only what the run changed lands on the state play reached meanwhile.
- The module names each step a mode skips, as the Turn Landing does.

**Nesting**

- A commit of Item Instances or a trait settle can fire switch scripts and item events. Today the commit itself fires them. The effort splits each commit from its firing: the port commits, the module fires.
- The module runs and lands the nested runs, one level deeper, under the existing depth cap.
- A run that is detached today stays detached. A run that is awaited today stays awaited.
- The view's four forward references for these calls become one, to the latest render's between-turns port (Q31).
- The replay's values still pass through the view's refs, because the Tool-script source reads them (Q31).
- Callers outside a script run reach the same commits: the inventory panel's commit, the Traits tab toggle, the Inventory pass, the persona or Body change, and an Option change between turns (Q30). Each calls the Script Landing's between-turns mode. The ticket that moves the nesting lists each with its line and proves it by a test.

**The Turn Landing**

- It calls the Script Landing for the stat changes with stat code, the stat code with no stat response, the landing of the output run, the Effect ticks and the item events. Its port loses those keys.
- The per-turn settle and the Inventory pass stay Turn Landing port keys. The Inventory pass's switch scripts fire through the Script Landing.
- The Turn Landing takes the Script Landing as an injected value. Its tests pass a fake that answers with a canned landing and records the wait, so the existing order assertions keep their meaning. The ticket rewrites only the fake and the call names.
- The view passes each module its own effects port.

**Order of work**

- First: the playthrough read and the assembly, with no behavior change.
- Then: the landing for the live turn, then replay, then the runs between turns with the nesting. Each difference between modes is kept as a named mode difference.
- Then: the Turn Landing's direct call.
- Then: the Test Bench and the bundled-world harness move to the module's assembly (Q3, Q11). This is the first intended behavior change.
- Then: the mounted tests are cut (Q7).
- Last: one ticket for each fix the triage rules in (Q10).

**No export-shape change.** The effort adds no field to a world or a save. A triage fix that needs a saved-turn field goes to the user first.

## Testing Decisions

A good test here lands a run through the module's interface and reads the recorded port calls and the returned result. It does not read the assembled state or call a land helper.

- **Seam 1, new:** the Script Landing's interface, with a recording fake port and the real QuickJS sandbox. Prior art: the Turn Landing's recording fake port and its tests.
- **Seam 2, existing:** the mounted game-view tests. One stays for each mode, to prove the view's effects.
- **Seam 3, existing:** the Test Bench's check interface and the bundled-world harness. The Q3 and Q11 changes show here.

Rules:

- The mounted tests that define a script stay green and unedited until the ticket that cuts them. Before that ticket, a red mounted test is a refactor fault unless a ruled fix explains it.
- A two-mode test lands one run in the live and replay modes and compares the calls.
- A nesting test follows one item event to its depth cap.
- Each guard is proved to bite: the ticket reinstates the fault once and reports the red test.
- The existing direct executor tests and chain tests stay. They test the layer below.

## Out of Scope

- A pure landing that returns the landed state as data.
- One declaration for each script global (the executor and surface lists).
- The production turn advance in the send-action flow.
- Playthrough state as one store.
- The choices re-roll's own flow, beyond its use of the module for replay.
- Any change to the script surface, the Sandbox Snapshot's contents, or the run caps.

## Further Notes

**Findings for the close triage.** Collected from landings; none is ruled or ticketed.

- Ticket 06: no test compares a play-built read with the turn-one read at turn one. The turn-one read copies the view's render functions, so the two can drift.
- Ticket 06, as before the effort: a picked Opening reaches the `opening` global on the bench but not the gates (weather, daypart, Opening Conditions).
- Ticket 04: the replay still passes seven values through the view's refs, because the Tool-script source reads them. Giving that source a read of its own would let the refs go.
- Ticket 05, as before the effort: the re-roll's replayed output landing checks the re-roll signal, but not the mounted check or the play signal, before it lands.
- Ticket 11: two runs between turns that land before one commit read a base and a text that lag together.
- Ticket 11: in one live run with a base, resolved text and a placeholder's value can disagree for a pin banded on a stat, a trait or an entity stat. Untested.
- Ticket 11: a World Option that the before box writes still lags in a later run's text, because the pins read the Options from the render.
- Ticket 06, for the user: the slime world checks "half of max Panic" after the hour's decay (Q25).

**Live-only reads, verified 2026-12-05 (Q10).** An agent read each suspect from source. No test ran.

| Read | Verdict | Note |
|---|---|---|
| Script weather | Fixed (Q14, ticket 07) | A replayed run before the Turn Landing's weather step reads the pre-turn weather, as the replay's stat gates do. Each Turn reads the landed weather. Tests: the Q14 block in `GameViewer.rerollStatGates.test.tsx`; the replay-view weather case in `scriptLanding.replay.test.ts`. |
| Discovered cast | Fixed (Q15, ticket 08) | A replayed script before the discoveries step reads the turn's starting cast as its live records. The listed-action path reads the cast at send. `GameViewer.rerollCast.test.tsx`. |
| Notes | Real drift, player-caused | A replayed script reads Notes as the player left them after the turn. Unverified: whether an AI pass writes Notes mid-turn. |
| Memories, location, scene, met ids, turn number, places, generic media, Effect clock | Not real | Each replay caller sets the value first. Turn Landing Q13, Q17, Q32 and Q41 cover them; tests pin memories and places. |
| Opening | Not real | Fixed for the playthrough. |
| Body picks in a quiet replay | Recorded gap | Script Run Order Q52 accepts it. Unverified for the stat re-roll: whether a render lands the pre-turn traits before the first run. |
| Entity in-force check; the inventory step's gated world | Recorded gap | Turn Landing Q40 and Q47: trait gates in a replay read the clock, weather and gates from after the turn. |
| The dependency list | Not real | The value the body reads is a memo of the listed one. |
| Text pins in a replay | Fixed (Q28, Q33, ticket 10) | A replayed script's text resolves under its base's pins, through the replay view's `textAtBase`. Both re-rolls read the turn-end pins before: the stat re-roll's After batch runs before the render commits the pins it laid. `GameViewer.rerollTextPins.test.tsx`; `scriptLanding.textPins.test.ts`. |
| Text pins in a live turn | Fixed (Q34, Q35, ticket 11) | A live run with a base resolves its text under its base's pins, so an After the AI script reads the pin the before box left even before React commits it. Runs between turns and live runs with no base keep the render's pins. `scriptLanding.liveTextPins.test.ts`. |

The two recorded gaps stay as they are. Turn Landing Q45 and Q47 closed them, and a recorded gap needs an independent review before it gets a ticket.

**Triage, ruled 2026-12-05.**

- **Q14.** Fix. A replayed start, before, On Call, During AI Output or After the AI script reads the pre-turn weather, as the replay's stat gates do. Runs after the Turn Landing's weather step keep the landed weather, as in the live turn. No saved field is added.
- **Q15.** Fix. A replayed script reads the discovered cast from before the turn, for the runs before the Turn Landing's discoveries step. The pre-turn state holds the list, so no saved field is added. The ticket takes the pre-turn membership with the live records, so a player's later edit of a character survives. Turn Landing Q13 supports the fix. Unverified: the listed-action replay path.
- **Q16.** Keep. Notes are the player's current word, and the module names the read as intended live-only. Verified from source: only the player writes Notes; no AI pass or landing step does.

**Read-point table (ticket 01).** Every field of the playthrough read (`PlaythroughRead` in `src/lib/turnPipeline/scriptLanding.ts`), its value for each source, and its read point. The view builds the read inside `prepareStatCode`, at the call.

- **Ref:** read from a ref at the call.
- **Render:** the value of the render whose `prepareStatCode` the caller holds; for the live turn, the render that sent it.
- **At write:** read at each inventory write, from the latest render.
- A field with one value in all three columns is live-only: it has no pre-turn form.

| Field | Live | Pre-turn | Live state as the base | Read point |
|---|---|---|---|---|
| `source` | `live` | `preTurn` | `liveBase` | Caller |
| `base` | Absent; in a turn, what the run before left | The pre-turn state, or what the replay's earlier runs left | The live pins, lore, media, traits and entity stats, copied | Caller; the copy reads refs |
| `worldOverride` | Absent | Absent | Switch run: the world the switch holds under. Effect tick: the latest render's gated world | Caller |
| `items` | Absent | The replay's Item Instances, effects and Bodies | Absent | Caller |
| `gates` | The landing's gates, on the After batch | The gates the turn was sent with | Absent | Caller |
| `optionValues`, `latestOptions` | Absent, or a re-roll's | The Options the turn was sent with | Absent | Caller |
| `pinsAt` | Absent | Where the turn started | Absent | Caller |
| `statEnabled` | The live map; unread when `gates` is set | Same | Same | Ref |
| `entityStats` | The live entity stats; unread with a base | Same | Same | Ref |
| `code` | The live pins, lore, media and traits; with a base only `codePins` is read, for the text pins | Same | Same | Ref |
| `liveItems` | The live Item Instances; unread when `items` is set | Same | Same | Ref |
| `traitState` | Live-only: the Body picks read it | Same | Same | Ref |
| `location` | Live-only: the turn's location ref, else the live location | Same | Same | Ref, then render |
| `weather` | Live-only: a replay's turn-start weather up to the After batch, else the live weather (Q14) | Same | Same | Ref; a replay sets it through `ReplayView` |
| `textAtBase` | Unset | Set on every replay: text resolves under the base's start pins (Q28, Q33) | Unset | A replay sets it through `ReplayView` |
| `inSceneIds` | Live-only: the turn's scene ref, else the live scene | Same | Same | Ref, then render |
| `metIds` | Live-only | Same | Same | Ref (met list), render (cast) |
| `memories` | Live-only: the turn's list ref, else the live list | Same | Same | Ref |
| `notes` | Live-only, intended (Q16) | Same | Same | Render |
| `turn` | Live-only: the turn in progress, else the between-turns read | Same | Same | Ref |
| `opening` | Live-only | Same | Same | Ref |
| `places` | Live-only: the turn's book ref, else the live book | Same | Same | Ref, then render |
| `generics` | Live-only | Same | Same | Ref, then render |
| `effectNow` | Live-only: the Effect start time, else the clock | Same | Same | Ref, then render |
| `discovered` | The live cast | A replay before the discoveries step: the live records of the turn's starting cast (Q15) | The live cast | Render; a replay sets it through `ReplayView` |
| `worldOptionValues`, `persona` | Live-only | Same | Same | Render |
| `optionsNow` | Read when `optionValues` is absent | Same | Same | Render; reads the re-roll Options ref |
| `gatedWorld` | Live-only: entity in-force and gated worlds (recorded gap, Turn Landing Q40, Q47) | Same | Same | Render, called at assembly and at `writtenBy` |
| `pinsFor`, `inForceOn`, `entityInForceUnder`, `entityOwnersOf`, `libraryIn` | Render functions over the values passed | Same | Same | Render |
| `resolvePH`, `resolveFor`, `resolveEntityText`, `resolveEntityFor`, `resolveTraitText` | Live pins for text when the run's Options match the render's; a live run with a base reads its base's pins (Q34, Q35), and a replay's text too (`textAtBase`, Q28) | Same | The render's pins, though the run has a base | Render; a live run with a base, its start pins |
| `prompts` | The play prompt host | Same; a quiet replay swaps in the silent host after assembly | Same | Render; stop signals read at the call |
| `inventoryAt` | The latest render's world, the live traits, items and Effect time | Same, over the replay's `items` when set | Same | At write |

