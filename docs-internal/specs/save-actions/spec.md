# Spec: Save Actions

Status: done
Status note: Closed 2026-12-20; tickets 01–04, last landing b0443f11f. Review: spec text corrected. 3 gaps deferred to the backlog. Closed red: src/views/GameViewer.oneRender.test.tsx (passes alone).
Spec session: save-actions — spec

## Problem Statement

Loading a save into a mounted game has no single owner. The game view and GameplayContext split it over nine places. Measured on 2026-12-20 at 07b1a8f5c:

- The load call takes ten positional arguments: the save id and nine world values. The game view calls it four times and builds the same list from GameData each time.
- The four paths disagree on what they do:

| Path | Owner traits | `entityOn` | Ends the old play | Rebases the dots |
|---|---|---|---|---|
| Dev fixture | missing | yes | no | no |
| Cold load from the menu | yes | yes | nothing runs yet | yes |
| Menu load, same world | yes | yes | yes | yes |
| Menu load, other world | missing | missing | yes | yes |

- Four effects react to the save-load counter after a load: ending the new playthrough and abandoning re-rolls, the trait settle, the Avatar seed and the cast re-place. The first duplicates part of the menu load's reset. The order between them lives only in render order.
- The menu load resets the background passes, the scene image and the opening session before it reads the save. It ends the rest of the play only after a successful load. So a failed load leaves the current game running with its passes aborted and a fresh opening session.
- The cross-world load swaps the open world before it decodes the save. A failed decode leaves the new world under the old play.
- Only mounted GameViewer suites reach any of this. GameplayContext suites cover the codec half alone.

The menu save and the autosave also live in GameplayContext and the view. They share the wait for outside actions and the world id with the load.

## Solution

Every load path behaves like today's full menu load. Players see no change except three fixes:

- A failed load leaves the current game, its world and its Save box exactly as they were (Q4, Q6).
- A load of another world's save takes that world's stat groups and owner traits, and places the cast by that world's gates (Q12).
- Every load starts with no change dots, a library persona's included (Q13).

## Rulings

| # | Ruling |
|---|---|
| Q1 | A sixth Game Actions family, **save actions**. This reopens Game View Renders Q23 on new evidence: the load is spread over nine places in the view. |
| Q2 | The load's interface is a save id and an optional target world id. The action reads every world value itself. |
| Q3 | All four paths run one load: the dev fixture, the cold load, the menu load and the cross-world load. They differ only in where the save id and the world id come from. |
| Q4 | The load reads and decodes the save first. Only on success does it end the old play and apply, with no wait between the two. A failed load leaves the old game as it was. **Amended on A1's evidence:** inside that block the store is replaced before the old play ends, as today. Ending a stat re-roll first would flush its draft's queue into the old state, and the slices a load keeps would carry it into the loaded game. Building the loaded state comes first of all: a throw there is a failed load, with nothing ended. |
| Q5 | The steps after a load are ordered steps of the action: end the new playthrough, the trait settle, the Avatar seed and the cast re-place. The action waits for the library persona through its port. The four counter effects go. Today's order stays. **Amended on A6's and A7's evidence:** the wait resolves only after the render that carries the loaded persona has refreshed the play context; a pending flag read before that render is stale. The dots rebase moves after these steps (Q13). |
| Q6 | A cross-world load decodes against the target world first. It swaps the open world only after the decode succeeds, through a port effect. Gameplay code never writes GameData itself. |
| Q7 | The family also owns the menu save and the autosave. |
| Q8 | Done bar: unmounted tests over a real Playthrough Store and Game View Store with a fake port (Testing Decisions lists the cases). The mounted GameViewer suites stay unchanged as the parity net, under the Game View Renders Q8 contract. **Amended on A2's evidence:** 13 GameViewer suites call the context's load and save in their test steps. The test gameplay helper keeps those member names and forwards them to the family. The 38 GameplayContext suites (175 calls) move to the family in their own ticket. |
| Q9 | The save, autosave and load calls leave GameplayContext. It keeps its providers, the restore-failure call and the log's end ref. This amends ADR-0023. **Amended on A10's evidence:** it also keeps the game-state load and save calls the view uses. |
| Q10 | The opening session and the opening ids move from view refs into run control. |
| Q11 | A new ADR, extending ADR-0023, records the load order and the sixth family. |
| Q12 | (A4, A5 evidence, refines Q6) The target world is not open at decode, so it has no In-Play World. A cross-world decode places every entity, as today. Every other world value, stat groups and owner traits included, comes from the target world; owner traits use the library persona bound to that world's stats. The cast re-place after the swap applies the target world's In-Play World. |
| Q13 | (A7 evidence, refines Q5) The dots rebase runs last, after the steps after the load, on every path. Today a load with a pending library persona shows the settle's changes as dots; now no load does. |

## User Stories

1. As a player, I want loading a save from the menu to restore my game exactly as today, so that the refactor changes nothing I see.
2. As a player, I want a load that fails to leave my current game exactly as it was, so that a broken save never costs me my progress.
3. As a player, I want a failed load to keep my background passes running, so that my memory, diary and discovery updates still finish.
4. As a player, I want a failed load to keep my Drawn Opening session, so that the opening I am looking at does not change under me.
5. As a player, I want a failed load of another world's save to leave me in my current world, so that I never play my old game inside a different world.
6. As a player, I want a load in the middle of a turn to land nothing of that turn into the loaded game, so that the loaded save is exactly what I saved.
7. As a player, I want a load during a stat re-roll or a choices re-roll to drop the re-roll, so that nothing from it lands or puts back state into the loaded game.
8. As a player, I want the change dots to start empty after a load, so that they show only what changes from the loaded state on.
9. As a player, I want my traits to settle against the current world after a load, as today, so that a save from an older world version still plays correctly.
10. As a player using a library persona, I want the settle and the Avatar seed to wait for my persona, so that my persona's traits and Avatar are right after the load.
11. As a player, I want the cast placed again under the loaded state's gates, so that characters stand where the loaded state says.
12. As a player, I want loading another installed world's save to open that world and place its entities by that world's In-Play World, so that the right entities show.
13. As a player, I want the load notices, toasts and log lines to read as today, so that I know what the load did.
14. As a player, I want a legacy save to show the same processing toast while it converts, so that I know a large save is still loading.
15. As a player, I want the menu save to wait for my pending panel actions, as today, so that the save holds them.
16. As a player, I want the autosave after each turn to behave as today, so that my autosave slots stay current.
17. As a player starting the game from a save in the main menu, I want the cold load to restore it as today, so that continuing a game works.
18. As a developer, I want one load path for every caller, so that a fix to the load reaches all four.
19. As a developer, I want to test a load without mounting the game view, so that load bugs have fast, focused tests.
20. As a developer, I want the dev-router fixture boot to run the real load, so that fixtures exercise what players run.
21. As a developer, I want the order of the steps after a load in one module, so that I can read it in one place instead of in render order.
22. As a developer, I want the save and load logic out of GameplayContext, so that it has one home.
23. As a developer, I want the load to read the world values itself, so that a new world value is added in one place and not at four call sites.

## Implementation Decisions

**The family.** Save actions is a sixth Game Actions family, built like the page and history actions: a builder over the Playthrough Store, the Game View Store, run control, the play context, outside actions and an effects port. It is built once for the mounted game and stable for its life. The Game Actions object gains the family, and the family shape list gains its members. Its three actions:

- **Load** takes a save id and an optional target world id, and resolves to success.
- **Save** takes the save name and the menu's options (overwrite id, include scene images). It waits for outside actions to go idle, then saves, as the menu save does today.
- **Autosave** saves the turn whose snapshot just landed, under the settings and the world as they stand, as the autosave after a turn does today. It reads the autosave on/off setting and the slot count through the port's settings getter (Game View Renders Q15) and checks the on/off itself; the view calls it with no arguments. (Ticket 01 question.)

The save record build, the write, the autosave queue and the slot trim live in one save writer module. Until ticket 04, GameplayContext's save calls and the family both call it; nothing is copied. Until then the test gameplay helper's save member forwards to the family where a Game Actions host is mounted, and to GameplayContext's call elsewhere. (Ticket 01 question.)

Ticket 04 moves every suite that saves or loads, whole and with its cases unchanged, to save actions test files beside the family, and deletes the old files. One shared harness builds the family over real stores, run control, a play context, a recording port and the in-process flatten. A suite keeps a React mount only where a case needs a rendered hook. The test gameplay helper then forwards save and load to the family only. The mounted game view suites reach the game's own family: the test render mounts the inner game view and the test helper inside one Game Actions host, with no test-only prop. (Ticket 04 question.)

Autosave captures the record of the turn that just landed before it waits for outside actions, so a turn that lands during the wait never takes its place (ticket 04 evidence; fixed in ticket 03). The family's save fixture suite reads its own expected files, recorded under the In-Play World's entity gate, which every load in play already used; the Save Codec's own suite keeps the shared ones. The family suite has no case for a load with no world values, since the family always reads the whole world; the codec suite covers that fixture (user's yes). (Ticket 04 question.)

**The load order (Q4, Q5, Q6).**

1. Read the save record from IndexedDB, by id.
2. Decide its stored form. A legacy form shows the processing toast while it converts.
3. Decode it through the Save Codec against the target world. A load with no target world id, or with the open world's id, uses the open world's values and its In-Play World from the play context. Another world's id reads that world from storage, migrates it and builds its played stat world. Its decode places every entity and takes every other value from that world (Q12). Its owner traits are play reads over the saved state the codec passes in, never the open game's store, with a play world built purely from the migrated target world and the save's own library persona, read from the library by id and bound to that world's stats and Blueprints. The same-world path keeps today's owner traits. (Ticket 02 question.)
4. On any failure, show the notices, the toast and the log line as today, and return false. Nothing else changes: the Save box name is written only on success.
5. If the game has unmounted during the awaits, change nothing and return false.
6. On success, with no wait between these steps (Q4):
   1. Build the loaded store state. A throw here is a failed load, handled as in step 4.
   2. Replace the store. This drops any open draft and its queue (ADR-0023).
   3. End the old play.
   4. Swap the open world when the target differs (port).
   5. Write the Save box name and the log line, show the notices that follow the restore, and bump the save-load counter.
7. Wait until the render that carries the loaded state has refreshed the play context, and the loaded library persona is no longer pending (port). If the game unmounts meanwhile, stop.
8. Run the steps after the load in today's order: end the new playthrough and abandon re-rolls, the trait settle with its history migration, the Avatar seed, and the cast re-place.
9. Rebase the change dots (Q13).

Until ticket 03 moves it last, the dots rebase runs through the port at the end of step 6 on all four paths, the dev fixture included. (Ticket 02 question.)

All four steps of step 8 run after the wait, in the order listed, even where today's cast re-place ran before the settle. The wait resolves on the first committed render that carries the load's count with no pending persona. It stops on unmount or on a later load. The load returns true once the save is applied (end of step 6); steps 7 to 9 run after it returns, so a caller inside React's act does not wait on a render act holds back (ticket 03 evidence). No caller depends on those steps after the load returns. The settle's landing finishes before the rebase. Settle and the Avatar seed become plain functions; their hooks go. (Ticket 03 question.)

React 19 commits the world swap and the store writes of step 6 in one render; no `flushSync` is needed (mediator's experiment, A8). The implementing ticket confirms the order of steps 7 to 9 against the mounted suites before it moves them.

**Ending the old play** is one step that contains every reset any path makes today: the weather change, the scene image cancel, the background pass session bump and queue abort, the unlanded list, the opening session and opening ids, and today's abandon-play list (the play, turn and landing controllers, outside actions, both re-rolls, open script prompts, held writes and changes, the running turn, the Effect time, the told turn, the pending scene image, the live turn id and shows, and the waiting, revealing and request-type flags). A cold load runs it too; nothing is running there, so it changes nothing.

**The port** holds only effects outside the stores: toasts and log lines, the world swap, the wait for the persona and the world, the mounted check, the dots rebase, the stat delta clear, the cast placement, the scene image cancel, the background pass queue abort, and the weather change clear. The legacy-save worker is injected into the builder. The Game Actions provider that builds the family terminates the worker on unmount.

**After the restore** the family calls the live reasoning clear, the gameplay text clear and the content update offer directly; these are module calls, not port members. The placeholder rolls go through the play context's placeholder session.

**Run control (Q10)** gains two handles: the opening session and the opening ids. The view and the seed code read them there. The pending opening turn stays in the view; it belongs to the New Game Seed candidate, which is not this effort.

**GameplayContext (Q9)** loses the save, autosave and load calls, the load notice display and the applied-load step. It keeps its providers, the restore-failure call, the log's end ref, and the game-state load and save calls the view uses.

**Callers.**

- The menu load calls the family's load with the save id and the target world id.
- The cold load in the game view's init calls load with the initial save id, and returns.
- The dev fixture boot keeps its dev-only seeding of the record, then calls load with that id.
- The menu save and the autosave after a turn call the family.

**Kept as is.** The save-load counter stays a Game View Store field: the backdrop swap reads it. The Save Codec, the save shape, the export shape and the version do not change.

**Docs.**

- A new ADR records the load order and the sixth family, and extends ADR-0023.
- ADR-0023 gets a dated amendment: GameplayContext no longer holds the save and load calls.
- The glossary's Game Actions entry and the Game Actions object's code comment name six families once the family lands. A **Save Actions** entry is added.

**Changelog.** Two player-facing (👤) Fixed entries: one for the failed load and the cross-world load, one for the dots after a load. The rest is invisible.

## Testing Decisions

A good test drives the family's interface over real stores and real IndexedDB, and asserts on store state, the Game View Store and the recorded port effects. It never asserts on the order of internal calls except where a ruling fixes the order.

**One seam: the save actions family (unmounted).** Each test builds the family over a real Playthrough Store, a real Game View Store, run control, a test play context, a recording port, and IndexedDB through fake-indexeddb. The legacy worker is the in-process flatten. Cases:

- A failed load (a missing record, a decode failure, a failed cross-world world read, a throw while building the loaded state) leaves the Playthrough Store, run control, the opening session, the pass queue, the open world and the Save box name as they were, and records no world swap.
- A load mid-turn ends the running turn in the same synchronous block as the apply. Nothing of that turn lands into the loaded state afterwards.
- A load during a stat re-roll with an open draft, a queued outside write and a queued land step leaves none of them in the loaded state, the slices a load keeps included.
- A load during a choices re-roll abandons it, and nothing puts back.
- All four paths end the same handles. One table-driven test runs each path and compares the run-control state and the recorded port effects.
- The cross-world load decodes with every entity placed and the target world's stat groups and owner traits, and swaps the world only after the decode succeeds.
- A load whose game unmounts during the read or the decode changes nothing and swaps no world.
- The settle and the Avatar seed do not run until the port's wait resolves, and the dots rebase runs after them.
- Save waits for outside actions to go idle, and autosave writes its slot.

Each guard is proven to bite: restore today's order (reset before decode, swap before decode, end before replace, rebase before settle) and watch its case fail.

The fake port cannot prove the wait's completion condition (Q5 amendment). The mounted departed library persona suite is its proof.

**Parity (mounted).** The existing GameViewer suites keep every test step and assertion, under the Game View Renders Q8 contract: helper modules and mock targets may change, and each ticket lists the ones it touches. Among them: the bundled saves, autosave, departed library persona, drawn opening and settle base suites. The 13 suites that call load or save in their steps go through the test gameplay helper, which keeps the member names and forwards to the family; the world arguments those calls pass are dropped (Q8 amendment).

**Prior art.** The page and history actions tests and the turn landing actions tests: a real store pair, a test port, assertions on store state. The legacy load suite's in-process flatten stub is the worker for the family tests. The 38 GameplayContext suites (175 calls) move to the family and keep their cases, in their own ticket.

## Out of Scope

- The New Game Seed and the opening session orchestration, beyond moving two refs into run control.
- The background passes host.
- The Save Codec, the save shape, the export shape and the version.
- Any visible change other than the three fixes in the Solution.

## Further Notes

- Source: the 2026-12-20 architecture review, candidate "Save Load", and its grill (Q1 to Q11).
- Revised 2026-12-20 from an adversarial review (claims A1 to A12) and a mediator's check. A8 was refuted (React 19 commits both writes in one render). A11 stands as Q3 chose it: the dev fixture now ends the drawn opening turn; the fixture ticket compares frames before and after. The owner settled Q12 and Q13.
- Line counts and paths in the Problem Statement come from 07b1a8f5c and drift as work lands.
