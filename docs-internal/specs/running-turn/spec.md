# Spec: Running Turn

Status: done
Status note: 2026-12-16 · spec landing 10afd5998, ticket 01 · last landing 7695f38a9 · Review: one blocking gap fixed by ticket 01; spec text corrected. 3 gaps deferred to the backlog. Closed red: RemoteWorldDetailsModal.changelog.test.tsx, ourGlyphs.motion.test.tsx (both pass alone; outside this effort).

## Problem Statement

The game view tracks one turn in flight through about 17 separate refs. Most are null between turns and set somewhere during the turn. "No turn is running" is true only when every one of them is clear, and three hand-written clear functions plus the commit keep them in step.

Every new Timing or script read adds one more ref and one more reset line. A forgotten reset is a known bug class: `GameViewer.lateLanding` and `GameViewer.rerollStop` exist to catch it. A run the player stopped can also end after a newer turn started, and each write site guards against that with its own check.

A stat re-roll's replay writes its frame and the same refs a second time, so runs outside the replay read the re-rolled turn. That double write is the main blocker for moving the re-roll out of the view (`turn-replay`).

No test can reach any of this without mounting the whole game view.

## Solution

One **Running Turn** record holds what a turn in flight keeps for its runs. It exists from send until the **Turn Landing** ends, or until the turn is discarded. Between turns there is none, and runs read the live game.

A stat re-roll runs as a Running Turn of its own. A clock edit does not start one. A choices re-roll does not start one. Each run keeps the Running Turn it started under, and it writes nothing once that record is discarded.

Three things stay beside the record, because they also live outside a turn: the Effect time, the held writes, and the choices hold.

Players see no change.

## Rulings

| # | Ruling |
|---|---|
| R1 | (revised: claims 2, 3, 4, 7) The record holds three groups. The script reads: place, cast, scene, turn read, memories, clock advance, the re-roll's Options. What a discard puts back: start items, before-box undo, state before and after the before box. The run state a turn carries between its runs: the On Call state, the held During AI Output run, the turn's World Tool calls. Live mirrors that are never null stay out (playthrough-store work). The re-roll handles stay out (`turn-replay`). The Effect time stays out (R8). The held writes stay out (R9). The choices hold stays out (R5). The record has no met-characters field: the choices rerun's frame carries that read. |
| R2 | (revised: claims 1, 8) A stat re-roll starts a Running Turn of kind `reroll` and fills its script reads from the replay. The replay no longer writes those refs a second time. The quiet choices replay writes nothing to the game and starts none. A replay stops on its signal only. No replay step tests a script read to detect a Stop. |
| R3 | (revised: claims 5, 6) Each run captures its Running Turn at start, or none. A run writes nothing once its captured record is discarded. A run with no record writes as it does today. A run whose record ended by landing writes as it does today. This rule replaces only the per-site checks that guard a discarded turn. |
| R4 | The record and its start and discard logic live in a small module in the turn pipeline. Discard returns what to put back; the view applies it. The view holds one ref to the current record. |
| R5 | (revised: claims 2, 9) On success the record ends when the Turn Landing finishes, after the armed snapshot. The reveal hold, the choices hold, the held choices and the move offer stay presentation state in the view (ADR-0019). |
| R6 | A clock edit starts no Running Turn. Its runs read the live game, as runs between turns do. It writes the Effect time as R8 states. |
| R7 | All existing tests stay green unchanged. New unit tests cover the module. A typed test fake may gain a stub for a new required port member, when no assertion or scenario changes (2026-12-16, build question). |
| R8 | (new: claim 3, approved 2026-12-16) The Effect time is one value beside the record. The Turn Landing writes it in all three modes. The stat re-roll's replay writes it too. It is null at all other times, and a read then takes the live clock. |
| R9 | (new: claim 4, approved 2026-12-16) The held writes and the held player changes stay one queue in the view. The queue fills while the game is busy: a live turn, a stat re-roll or a choices re-roll. It lands on the latest turn when the game is no longer busy. A stat re-roll saves and restores the queue (`turn-replay`, Q6). |
| R10 | (new: claim 9, approved 2026-12-16) A record ends in one of four ways. Landed: R5. Discarded: a Stop that keeps no narration, or a failure; discard returns what the record still holds to put back. Kept: a Stop that keeps the turn's narration; nothing goes back. Dropped: a load or a leave; nothing goes back. A Stop during the Turn Landing does not end the record: the landing finishes, and the record ends as landed. |

## User Stories

1. As a player, I want a stopped turn to put back exactly what it moved, so that Stop always returns me to where I was.
2. As a player, I want a turn I stopped never to write into the turn I sent after it, so that the new turn is not corrupted by the old one.
3. As a player, I want a stat re-roll's scripts to read the place, cast and clock of the turn being re-rolled, so that a re-roll matches what the turn did.
4. As a player, I want scripts that run between turns to read the live game, so that a between-turn action sees where I am now.
5. As a player, I want a clock edit to behave as it does today, so that changing the story clock needs no turn.
6. As a player, I want held choices to appear when the turn lands, as they do today, so that the end of a turn reads in the same order.
7. As a player, I want writes from runs that ended while the game was busy to land on the latest turn afterward, so that nothing a script did is lost.
8. As a developer, I want "does a Running Turn exist" to be one check, so that I do not have to know 17 refs to answer it.
9. As a developer, I want a new per-turn read to be one field on one record, so that adding a Timing does not add a reset line in three places.
10. As a developer, I want discard to return what to put back, so that I can test the put-back without a mount.
11. As a developer, I want one rule for runs of a discarded turn, so that I do not write a new guard at each write site.
12. As a developer, I want a stat re-roll to be a Running Turn, so that the Turn Replay module can fill one record instead of writing refs.
13. As a developer, I want the type to say which fields exist only during a turn, so that the compiler makes each read name its between-turns value.
14. As a reviewer, I want the mounted tests to pass unchanged, so that the move is proved to change no behavior.

## Implementation Decisions

- **New module: Running Turn.** It holds the record type and the functions that start a record (live turn or re-roll), end one and discard one. Discard returns the put-back state; it does not write it. One more function answers whether a captured record was discarded.
- **The record has a kind:** `live` or `reroll`. Nothing else starts one.
- **The view holds one ref** to the current record, or none. Every read that today checks a turn-scoped ref for null reads the record's field instead, and falls back to the live value when no record exists.
- **The three clear functions go.** Ending or discarding the record replaces them.
- **How a record ends.** R10 lists the four ways. The module has one end for landed, kept and dropped, and one discard.
- **The replay frame stops writing refs.** The stat re-roll fills the record's script reads instead. The quiet choices replay keeps its own frame only.
- **Frame and record.** A replay's own runs read the frame. The record's script reads serve the runs outside the replay and the Turn Landing. The frame's weather and discovered cast stay on the frame.
- **The Turn Landing writes the record.** Its port setters for the cast and the turn read write the current record. Its Effect time setter writes the value in R8.
- **Busy is not a Running Turn.** The busy check on the abort controller stays. A choices re-roll is busy and has no record. The held writes queue (R9) and the between-turns settle keep the busy check.
- **Late-run checks.** A write site converts to the captured-record check only when its check means "this run's turn was discarded". These checks mean something else and stay: the busy check and the release of the controller, the turn number that orders the turn end on screen, the identity check on a re-roll handle, and the item-run count that an undone listed action moves. The ticket lists each write site and its outcome for review.
- **Script Landing reads (ADR-0020).** The playthrough read takes its per-turn fields from the record. The read's shape does not change.
- **No export-shape change.** The record is never saved.

## Testing Decisions

- A good test drives the module through its interface and checks what it returns. It does not inspect private fields.
- **Running Turn module, unit tests:**
  - starting a record and reading its fields;
  - discard returns the put-back state the record still holds;
  - a discarded record reports as discarded; a landed record, the current record and no record do not;
  - a kept record and a dropped record return nothing to put back;
  - a `reroll` record carries the script reads it was started with.
- **Mounted GameViewer tests stay unchanged and green.** `lateLanding`, `stoppedTurnList`, `rerollStop` and `choicesRerollStop` guard the Stop, reset and late-run cases. The 15 `reroll*` files guard the re-roll reads. `choicesWrite` guards the quiet choices replay.
- **One guard must bite:** reintroduce a late write (skip the discarded check at one site) and show a test fails, per the `test-bar` skill.
- **Prior art:** the pure helpers in the turn pipeline (`scriptBook`, `pendingRequests`) and their unit tests.

## Out of Scope

- Moving the re-roll code out of the view (`turn-replay`).
- The live mirror refs (latest items, code state, trait state, runtime items, before-box deltas) and the playthrough store behind GameplayContext.
- The reveal hold, choices hold, move offer, turn count and scene image (presentation, ADR-0019).
- The held writes queue (R9).
- A pure landing that returns state instead of writing it (ADR-0019, ADR-0020).

## Further Notes

- From the 2026-12-16 architecture review. The `turn-replay` spec depends on this one.
- Line numbers are not recorded here; read the turn-scoped refs in the game view at the time of the build.
- Open for the owner: today a run that starts during a choices re-roll reads the re-rolled turn. Under R2 it reads the live game.

## Landed

**Testing Decisions, as verified**

- [x] Running Turn unit tests: `runningTurn.test.ts`, 10 tests, 100% statement, branch and line coverage of `runningTurn.ts`.
- [x] Mounted tests green: `lateLanding`, `stoppedTurnList`, `rerollStop`, `choicesRerollStop`, `choicesWrite` and every `GameViewer.reroll*` file, plus `src/lib/turnPipeline`: 48 files, 981 tests. Two typed port fakes gained a `runningTurn: () => null` stub, with no assertion or scenario change (R7, ruled by the spec session).
- [x] One guard bites. Three new tests in `scriptLandingBetweenTurns.test.ts` ("a run started under a Running Turn") each went red alone when its check was removed: the item-run `isDiscarded` check, the Each Turn `isDiscarded` check, and reading the record at landing instead of capturing it at start. Removing the module's "ended records hand back nothing" guard failed 4 module tests. Every source file was restored and verified by grep.

**Late-run write sites and their outcomes**

| Site | Check | Outcome |
|---|---|---|
| Item runs (`runItemEventRuns`) | item-run count bumped by a discard | Now `isDiscarded(captured record)`; the count stays for an undone listed action |
| Each Turn ticks (`runEffectTickRuns`) | same | Same |
| Replay's turn-read step (`replayToAfter`) | tested the turn-read ref to detect a Stop | Removed; the replay stops on its signal only (R2) |
| Replay frame writes (`setReplayFrame`) | none | Writes the record and the Effect time only while its record is current |
| `runPartialRegen` and live turn `finally` | busy check, controller release | Stays |
| Turn end on screen (`turnSeqRef`) | turn number | Stays |
| Re-roll handles (`rerollRef`, `choicesRerollRef`) | identity check | Stays |
| Item runs, re-roll signal | `reroll.signal.aborted` | Stays |
| Undone listed action (`restoreActionSnapshot`) | item-run count | Stays |
| On Call landing, before box, landing steps | turn signal and play signal | Stays: a Stop that keeps the turn stops them too |

**Not verified**

- A run started with no record (between turns, or under a turn that landed) that is still running when a later turn is discarded. Ticket 01 (7695f38a9) restores the drop when that discard puts Item Instances back, with tests.

**For you**

- Nothing for a player to judge: players see no change.
