# Spec: Turn Replay

Status: ready-for-agent
Spec session: turn-replay — spec
Status note: 2026-12-16 · from an architecture review. Blocked by `running-turn`: do not start until it lands. Decisions recorded in ADR-0021. Revised after an adversarial review; Q2 and Q6 changed, and Q12 is new. The owner approved the changes on 2026-12-16.

## Problem Statement

The stat re-roll and the choices re-roll live as about 650 lines of closures inside the game view. The replay that both use orders the runs a turn re-makes: the start scripts on a fresh game's first page, the before box, then each On Call write. The quiet replay also runs the During AI Output writes. In a stat re-roll the Turn Landing lands them. That order is logic, and it is a hand-kept second copy of the live turn's order. It can drift, which is why `GameViewer.rerollParity` exists. The **Turn Landing** had the same problem until ADR-0019.

The stat re-roll also saves about twenty live fields at its start and puts them back on Stop. The order of that put-back matters, and only a mounted test reaches it.

Fifteen `GameViewer.reroll*` test files and four choices files cover this code. Each one mounts the whole game view and stubs the model server by matching prompt text.

## Solution

A **Turn Replay** module outside React owns the replay and the stat re-roll. It sits beside the Turn Landing and the **Script Landing**. The view passes one effects port, like the landings. Tests drive it with a recording port and the real sandbox, with no mount.

Players see no change.

## Rulings

| # | Ruling |
|---|---|
| Q1 | Turn Replay owns the replay and the stat re-roll. The choices re-roll keeps its short flow in the view (ADR-0019) and calls Turn Replay's quiet replay for its scripted rerun. The turn re-roll (rewind, re-send, Opening redraw) stays in the view. |
| Q2 | (revised: claim 11) A new sibling module. It owns the run order and calls the Script Landing for each run. The order includes the start scripts before the before box, in both replay modes. The Script Landing does not grow. |
| Q3 | One trusted effects port, as in ADR-0019 and ADR-0020. A pure "return the state" interface stays open for later. |
| Q4 | Blocked by `running-turn`. A stat re-roll fills a **Running Turn** through the port, not loose refs. |
| Q5 | Named Turn Replay. Two entry points: the stat re-roll and the scripted choices rerun. The land and quiet replay modes are internal. |
| Q6 | (revised: claim 12) The module owns the stat re-roll's capture and put-back. It reads the live playthrough through the port at start, and on Stop or failure it puts it back through port setters. The Stop button calls the module's abandon and restore. The handle also gives the stop signal and the player's changes to the runs that start during the re-roll. It takes the memory rows that change during the re-roll, so that the put-back covers them. The check that no captured field is missed stays. |
| Q7 | All mounted re-roll tests stay green unchanged during the move. Moving their cases to module tests is a later ticket that keeps one mounted test per entry point. |
| Q9 | ADR-0021 records Q1–Q6, Q10 and Q12. |
| Q10 | The module takes the Script Landing's playthrough read (ADR-0020) and adds only the reads a re-roll needs: the page snapshots, the sent lists and the pre-turn state. No second read shape. |
| Q12 | (new: claim 10, approved 2026-12-16) The stat re-roll's changes to the Turn Landing's port are re-roll logic, and the module owns them. They are the Inventory pass base, the stat request's reads, the stored-turn patch, the clock, the snapshot, and the two memory-note joins. The view supplies the base Turn Landing port and plain callbacks. |
| Q13 | (ticket 01 question) Between 01 and 03 the shared helpers live in the module and are exported for the view's stat re-roll: the turn's script view and cast, its memory at start, the threshold stats, the turn's Option values, and the replay frame. No copy stays in the view. Ticket 03 makes them internal. Until 03 the run order exists twice: land in the view, quiet in the module. |
| Q14 | (ticket 01 question) The Inventory pass stays in the view, because the live turn uses it too. It reaches the module as a port callback that commits nothing. The module builds each run itself from a fresh playthrough read the port gives and the authored data. |
| Q15 | (ticket 02 question) Between 02 and 03 the stat re-roll entry takes the view's replay and landing as a callback; the module captures, starts the `reroll` Running Turn, holds the handle, and puts back when the callback returns false or throws. Ticket 03 replaces the callback with module code. The capture stays behind the one port (Q3), as a `reroll` group: one read per captured field, one setter per put-back step in today's order, the Running Turn calls, and the current-handle slot. The handle is the stop signal, the player's changes, a call that takes changed memory rows, abandon and restore. The tested Stop points are: right after start, mid-replay, a failure after Stop, and after the landing (no put-back); a newer turn after a Stop keeps its state. |
| Q16 | (ticket 03 question) The module picks what the stat request reads: the replay's output base, the asked owners, the clock with the runs' advances, the replay's Options, and the gates. The view builds and sends the request from those reads through one port callback. After 03 only `turnCast` (used by the choices re-roll) and the choices-setting read (used by the live turn) stay exported; the other Q13 helpers become internal. "Writes no turn-scoped ref" covers the Running Turn fields only. The met characters, the before-box reset and the Effect time stay port setters, because Running Turn R1 and R8 keep them out of the record. The land replay's runs go through the Script Landing's shared run call; if a mounted test disagrees, the module keeps the view's exact await order. |

## User Stories

1. As a player, I want a stat re-roll to re-make the turn's script runs in the order the live turn ran them, so that a re-roll matches what the turn would have done.
2. As a player, I want a stat re-roll I stop to put the turn back exactly, so that Stop returns me to the turn as it stood.
3. As a player, I want a stat re-roll that fails to put the turn back, so that a server error never leaves half a re-roll.
4. As a player, I want a re-roll's bar deltas to start from empty, so that repeated re-rolls do not stack.
5. As a player, I want a re-roll on page one of a fresh game to run the start scripts again, so that the opening's script writes are re-made.
6. As a player, I want a re-roll to replay the turn's Tool effects as saved, so that On Call writes land as they did.
7. As a player, I want a re-roll to keep what I changed by hand during the turn, so that my edits survive.
8. As a player, I want a re-roll's memory writes to replace the turn's own, so that script memory is not doubled.
9. As a player, I want a choices re-roll in a world whose scripts change choices to rerun those scripts on the new draw, so that the shown list obeys the world.
10. As a player, I want that scripted rerun to write nothing to the game, so that re-rolling choices changes only the choices.
11. As a player, I want a choices re-roll I stop to show the old choices again, as it does today.
12. As a player, I want the turn re-roll and the Opening redraw to work as they do today, so that nothing else changes.
13. As a developer, I want to test the replay's run order without a model server or a mount, so that a change to that order fails a fast test.
14. As a developer, I want to test the stat re-roll's put-back through one interface, so that a missed field fails a unit test.
15. As a developer, I want a new script run in the live turn to show up as one place to change in the replay, so that the two orders stay in step.
16. As a developer, I want the game view to lose the re-roll closures, so that the view gets smaller and easier to read.
17. As a developer, I want the replay to read the same playthrough read the Script Landing takes, so that there is one read shape to keep current.
18. As a reviewer, I want the mounted re-roll tests to pass unchanged, so that the move is proved to change no behavior.

## Implementation Decisions

- **New module: Turn Replay.** Two entry points:
  - **Stat re-roll** of the latest turn: capture the live state, lay the pre-turn state, replay to the After the AI batch, call the Turn Landing in its stat re-roll mode, re-land the live list. On Stop or failure, put the capture back. It returns a handle for the Stop button and for the runs that start during the re-roll. The handle has abandon, restore, the stop signal, the player's changes, and a call that takes changed memory rows.
  - **Scripted choices rerun** on a new draw: a quiet replay that writes nothing, then the After the AI batch for choices only. It answers whether the rerun ran and whether the scripts changed the choices.
- **Run order by mode.** Both modes run the start scripts on a fresh game's first page, then the before box, then each On Call write. The quiet mode then runs the During AI Output writes. The land mode leaves those writes to the Turn Landing (ADR-0019). The module runs the start scripts and the before box as two Script Landing runs. It does not call the view's send-time helper for them.
- **Internal, not on the interface:** the land and quiet replay modes, the turn's script view (start place, start cast, sent clock), the turn's memory at its start, the pre-turn threshold stats, the capture record.
- **Effects port.** Trusted callbacks for every write the re-roll makes to React state today: stats, code state, items, Options, memory rows and notes, tells, choices, the stored turn, the clock, the snapshot, the Running Turn. It also carries the requests (stat request) and the two waits that need a render.
  - It gives a fresh playthrough read for each run, because a run reads the game as it stands after the wait.
  - It gives the live code state after the wait, which a landed run starts from.
  - It gives the base Turn Landing port and the turn's run set for the landing (Q12).
  - One production adapter in the view; one recording adapter in tests.
- **Calls into existing modules.** Each replayed run goes through the Script Landing. The landing goes through the Turn Landing's stat re-roll mode. Neither module's interface changes.
- **Stays in the view:** the choices re-roll's short flow (request, hold, show, patch), the turn re-roll and Opening redraw, the busy and abort wrapper shared with other partial regenerates.
- **Running Turn.** A stat re-roll starts a `reroll` Running Turn through the port and fills its script reads. No ref writes. The scripted choices rerun starts none and keeps its own frame.
- **No export-shape change.**

## Testing Decisions

- A good test drives Turn Replay through its two entry points and reads the calls on the recording port. It never inspects internal state.
- **Seam:** the Turn Replay interface, with a recording fake port and the real QuickJS sandbox. Prior art: the Turn Landing and Script Landing fake ports and their tests (`turnLanding.*`, `scriptLanding.replay`).
- **Module tests cover:**
  - run order in the land mode, read from the port calls: start scripts on page one of a fresh game, before box, each On Call write, then the Turn Landing;
  - run order in the quiet mode, read from what each script reads and from the choices it returns: start scripts, before box, each On Call write, During AI Output writes;
  - the stat re-roll lands through the Turn Landing once, after the replay;
  - Stop at each stage puts back every captured field;
  - a memory row that changes during the re-roll goes back on Stop;
  - a failed request puts the turn back;
  - the quiet rerun writes nothing through the port;
  - the quiet rerun reports changed and unchanged choices.
- **Parity with the live turn stays a mounted test.** The live turn's order is in the view, so `GameViewer.rerollParity` is the test that compares the two.
- **Mounted tests stay unchanged and green:** the 15 `GameViewer.reroll*` files, `choicesRerollStop`, `choicesRerollTools`, `choicesWrite`, `choicesCast`.
- **One guard must bite** per the `test-bar` skill: swap two runs in the replay order and show a module test fails.

## Out of Scope

- Moving cases off the mounted tests (later ticket, Q7).
- The turn re-roll and the page-one Opening redraw.
- A pure replay that returns state (ADR-0019, ADR-0020).
- The playthrough store behind GameplayContext.
- Panel prop grouping, scene images, TTS.

## Further Notes

- From the 2026-12-16 architecture review, with `running-turn`.
- Q8 and Q11 were process rulings (spec split, grill order) and are not repeated here.
