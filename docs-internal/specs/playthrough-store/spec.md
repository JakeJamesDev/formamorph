# Spec: Playthrough Store

Status: ready-for-agent
Spec session: playthrough-store — spec
Status note: 2026-12-16 · adversarial review and mediation folded in; Q1, Q5, Q9, Q10, Q11, Q12, Q14, Q15 and Q17 revised on its evidence.

## Problem Statement

A playthrough's runtime state lives in GameplayContext as about 81 React states with about 80 bare setters. The context is a shallow module: its interface is its implementation. Everything that needs the latest value outside a render works around it.

- The game view keeps a second copy of the state in refs: about 120 render-time mirrors and about 500 ref reads.
- Port adapters write a ref and a setter as a pair, so two copies must agree.
- Field lists are kept by hand in many places. The save snapshot and the load each list about 40 fields. The trait fan-out of five setters appears four times. The stat re-roll lists one slice three times (read 17, put-back 19, reset 14).
- The four landing modules (**Turn Landing**, **Script Landing**, **Turn Replay**, **Action List Runner**) take wide effects ports: about 47, 22, 40 and 65 members. Most members are state reads and writes, and several repeat across ports under different names. The Effect time is written from six sites under three names.
- Landings wait for React renders. Derived values (the trait state, the gated world, live items, script memories, met entities) are computed in render. So a landing that writes must wait for a render before the next step can read. ADRs 0019, 0020 and 0021 each name "pure landing" as the best test surface and defer it for this reason.
- Restore for each **Listed Action** kind, the stat re-roll's put-back and the **Running Turn**'s put-back are hand-kept lists of fields.
- 110 test files mount the whole game view, because only a mount reaches the adapters and the render waits.

## Solution

A **Playthrough Store** module outside React holds one playthrough's runtime state as named slices. GameplayContext becomes a React view of it. The Save Codec reads and writes it whole.

Landings become pure over the store. The store is synchronous, so a step reads an earlier step's write at once and no landing waits for a render. Derived values become pure functions over the store, the authored world and a small named play context. Each landing's port keeps only effects outside the playthrough.

A draft is used where it replaces a real put-back or makes a land atomic (Q10): the stat re-roll holds one draft for the whole re-roll, and each run's land step uses a short draft with no await inside it. The live Turn Landing writes the store directly.

Players see no change (Q12). Saves keep their exact bytes (Q18).

## Rulings

| # | Ruling |
|---|---|
| Q1 | (revised after review, wording correction) The store holds every field the save records: the state fields and the per-save values (the Action List, the sent actions, memory pins, scene images, turn text edits, memory notes, mention readings, script tells and the like). It also holds the unsaved runtime state the four ports touch: the bar deltas and the before box's share, the held writes and the player's changes, the trait cascade, the Effect time, the context memory ids and the waiting-for-AI flag. The first ticket lands a slice table that classes every field as saved state, per-save value, unsaved runtime state or UI state. UI state (the open tab, the input box, the flash, the edit mode, the selected entity) stays React state. |
| Q2 | The effort goes through pure landing: the store, the adapters, and the four landings working on the store. |
| Q3 | Migration goes slice by slice. GameplayContext keeps its values and setters, backed by the store, while consumers move to slice hooks one ticket at a time. Each ticket ships on its own. |
| Q4 | The store is hand-rolled over `useSyncExternalStore`. No new dependency. |
| Q5 | (revised after review) A draft is a transaction over the store. Every step reads the draft, so a later step sees an earlier write. Commit applies the draft once. A drop discards it. The stat re-roll's draft replaces its capture and put-back. A draft that is not the stat re-roll's never stays open across an await. |
| Q6 | One store for each mounted GameplayProvider, made at mount and disposed at unmount. Tests and the **Test Bench** make their own. No module-level store. |
| Q7 | Each mounted test whose subject now lives in a module moves to an unmounted test at that module's entry. One mounted smoke test stays for each landing mode and for each Listed Action kind. |
| Q8 | The module is named **Playthrough Store** in GLOSSARY.md. |
| Q9 | (revised after review) The values a landing reads that are computed in render today become pure functions: the trait state, the gated world, live items, script memories and met entities. Their inputs are the store state, the authored world and a named play context. The play context holds what is neither: the persona and the trait library, the Drawn Opening, the calendar, the Options a Running Turn was sent with, the verbatim-turns setting and the translator for log lines. The context memory ids move into the store (Q1). The settle moves into the module. React memos call the same functions. `useLandedWrites` and the settle effect go. |
| Q10 | (revised after review) Draft units are these. (a) The whole stat re-roll holds one draft. A Stop or a failure drops it; an abandon drops it too. (b) Each run's land step (a run between turns, a Before the AI run, an item or Effect run) uses one short draft with no await inside it, so nested and parallel runs never wait for each other. A run still writes nothing before its land, as today. (c) The live Turn Landing opens no draft. It writes the store step by step, so stat changes, regen, the clock and the chips show at the same points as today, also while an After the AI script waits on the player. Named change: during a stat re-roll the panels keep the state from before the re-roll until it commits; today they show the reset and the replay as they land. |
| Q11 | (revised after review) Only the stat re-roll's draft can be open across an await, so only it has a queue. A write from outside it waits and applies right after the draft commits or drops. A queued write does not show to its writer until then. A queued write that sets a slice whole lands over the draft's write to that slice. `replace` (a loaded save) drops the open draft and empties the queue first; it never waits. |
| Q12 | (revised after review, example corrected) Behavior stays as it is today. Any change in what the player or a script sees is a named ruling in this spec. Invariant: the After the AI batch is assembled from the stats before the regen tick and folds the tick in itself, so its scripts read stats with regen applied once. The landing must keep assembling from that base and not from the store's ticked value, or regen applies twice. A stat the batch moved lands as the batch's value; an unmoved stat keeps the tick. |
| Q13 | Each landing takes the store (or a draft) plus a small effects port. The port holds only effects outside the playthrough: AI requests, read-aloud, toasts, reveal timing, scene image requests, player prompts. Fake ports become effect recorders. The scene image map is store state (Q1); asking for an image is the effect. |
| Q14 | (revised after review) The effort folds in shared port capabilities (each port names only its own effects) and the Action List restore: the handler table and restore move out of the view. A Listed Action's state stays today's snapshot shape: a state snapshot plus the persona. It is a named projection of the store, built by the Save Codec's one field list. It never holds the per-save values, so it never holds the Action List. Undo restores that projection and keeps the named kept slices: the live history, the discovered entities, the suppressed names, the look, the notes, the gameplay text, the stat deltas and the merged hides, as today. The live turn's order stays in the view; it is a later effort. |
| Q15 | (revised after review) The Save Codec reads the store whole on save and replaces it whole on load. Autosave fires when a completed turn's page snapshot is placed, as today. It does not fire on other store commits. |
| Q16 | ADR-0023 records Q2, Q5, Q9, Q10, Q11 and Q13. ADRs 0019–0022 get amend lines that point to it. |
| Q17 | (revised after review) The Running Turn records the value of each slice from before its runs first wrote it. A discard puts those slices back, drops a lone unpaired user message and restores the last landed choices. Everything else stays: what the player wrote during narration, a partly streamed reply, and what background passes landed. This replaces the Running Turn's field-by-field put-back, the Item Instance put-back included. |
| Q18 | The saved shape of Listed Actions and sent actions stays byte-equal. A snapshot loaded from a save is kept as loaded and written back as it is; the codec does not rebuild it from the store. No export-shape change. |
| Q20 | (ticket 02 question) The store applies an updater at call time, where a setter ran it at the next render. The move offer's Go handler read followers in its scene updater after the come-along; ticket 02 re-runs the scene update after the come-along, with a test, and no other context updater depends on the late run. The bar deltas stay React state until ticket 06 moves them, and the box bars no later than ticket 08. The held writes, the player's changes, the trait cascade, the Effect time and the script book get no slices until the ticket that moves each. The slice table adds a fifth class, "derived or action, not state". The provider exposes `usePlaythroughStore()`. `draft()` throws while a draft is open. `commit()` and `drop()` return the written-slice record, and `written()` reads it while open. `store.land(fn)` runs a synchronous fn on a short draft and commits it, or queues it as an outside write while another draft is open; every run's land step uses it. |
| Q21 | (ticket 02 review, for ticket 08) After `replace` drops an open draft, that draft's reads, writes and `commit()` throw "closed"; only `drop()` is a no-op. Ticket 08 treats that throw in a stat re-roll as the abandon. A queued outside write that throws does not stop the queue: every queued write runs, then the first throw reaches the caller of `commit()` or `drop()`. |
| Q22 | (ticket 02 landing; refines Q4) The provider reads the store through a setState bridge, not `useSyncExternalStore`. A sync render for each write passed React's nested-update limit in chained effect writes, and landing tests read renders from mid-landing. Slice hooks (tickets 10, 11) use the same bridge. The engine is the slice store, and the playthrough slices are defined beside it. |
| Q23 | (ticket 03 question) Every reader of the playthrough, the save, the Listed Action projection and the regenerate baseline included, reads `snapshot()`, not the last render. Each site that writes and then reads in one handler is audited and named in the landing. A load replaces the store with the decoded slices plus one named list of the slices a load keeps live, each with its reason. A test fails when a store slice is in neither list. The rollback load (`keepLiveHistory`) writes the same field list minus one named kept list, through store writes. The Q18 test compares against the stored record's text. The autosave trigger stays in the game view, with one mounted test. |
| Q24 | (ticket 10 question) Ticket 10 is `src/components/game/` only. Ticket 11 takes the modals and the lib hooks. Tickets 10 and 11 move store slices only. Derived values (the view values, the page counts, the corrected readings) and the playthrough calls stay on GameplayContext until ticket 12 moves them. A component re-renders only on its own slices once it has no GameplayContext read left. Ticket 10 owns `usePlaythroughSlice(key)`, and writes go through the store's setters. A test that mocks GameplayContext may gain a seeded store mock from one shared test helper, as long as no assertion changes. |
| Q25 | (ticket 04 question) The gated world computes everything that depends on the store inside the function: the in-play verdicts, the characters added from the discovered entities, and the persona. The play context carries only the loaded library persona entity and the name resolver. The translator joins the play context with ticket 06. A derived value becomes pure when a run, a landing or the stat re-roll reads it, through any path. A value that only the UI reads stays a render memo. Pins, presence and the chip scene are outside ticket 04. They go to ticket 13, which blocks ticket 08, because the stat re-roll's draft is the first reader that needs them pure. |
| Q26 | (ticket 05 question) The Script Landing entries take a `LandTarget` with `land(fn)` and `afterLand(fn)`. In play, it is the store's `land`, and `afterLand` starts detached runs after the short draft commits. Ticket 08 passes the open re-roll draft and decides what `afterLand` does there. Every script run lands through one short draft, the After the AI batch and the During AI Output run included. The held writes and the player's changes become unsaved slices that a load resets. This is a named change: before it, held writes from before a load landed on the loaded game. The Test Bench and the bundled-world harness land runs through the same entry over their own store. Runtime state with no slice yet stays a port member until its ticket. A run's writes to the latest turn (weather, pins, memory notes, the message) go through `target.land`, so the run's written-slice record is complete. The game view's mirrors of those slices follow the committed store until ticket 06 removes them. A landing takes `{ target, reads, context, port }`. Run control, authored data and helpers go in `context`. The port holds only effects. A run reads the code state (code pins, lore, media, chosen and disabled traits, stat traits) as the last render held it, the same as before. So a start script's or the before box's code writes stay hidden from the next run of the same turn, and the live turn matches the re-roll. The user decided (2026-12-16) that ticket 08 makes runs see those writes at once, in the live turn and in the re-roll. This is a named change with a changelog line, and the tests that asserted the old order get new expected values. |
| Q27 | (ticket 13 question; revises Q25) The play context carries the placeholder session's rolls and placeholder set, not a ready name resolver. The pure reads build the pin set, the pins for an owner and the names from the state, so a draft resolves names under its own pins. The play context also carries the reading-names setting and the time and weather display switches. `statCodePlaceholders` is pure. `liveMediaOverrides` stays a render memo, because only the audio reads it. Ticket 13 wires the game view's readers after ticket 05 lands. Every turn-flow reader goes through the pure scene and code-view functions with a state source: the stat re-roll's request, the live turn's prompts, the inventory owners and the stat item names. `contextValues` takes the scene as an argument. In ticket 13, the source stays the render-held state. Ticket 08 switches the runs, the prompts and the code read to the snapshot or draft together, as the one named change of Q26. |
| Q28 | (ticket 06 question) Ticket 06 removes the render wait from the Turn Landing only. Tickets 08 (the Turn Replay) and 09 (the Action List Runner) each remove their own render wait, and the ticket that drops the last user deletes the hook. The re-roll mode keeps one re-roll-only member for its render wait and its render-held stats and weather until ticket 08. In the live mode, store reads must give the same values that the render wait gave, and the existing landing tests prove it. The bar deltas become one unsaved slice, and the view's timers write it. The trait cascade and the Effect time become unsaved slices. Each behaves on load exactly as it does today. The script book is not a store slice. It belongs to one turn and stays on the Running Turn's read record beside the location, scene and clock. One global slice would let an older landing that runs after a Stop pass its book to a newer turn's runs. This corrects Q1's list. Mounted tests move by subject, not by file name. A test of the Turn Landing (the per-turn settle, Each Turn, regen once, the clock-edit land) moves to an unmounted test at the entry. A mounted case is deleted only when an unmounted test asserts the same outcome. A case that also covers a re-roll or a list undo stays mounted for ticket 08 or 09. One smoke test stays for the live mode and one for the clock edit. |
| Q29 | (ticket 06 evidence) Two live-mode reads change value without the render wait. The first is an After the AI batch with no base: its entity read misses a During AI Output Effect's settle. The second is the Each Turn ticks: they read the store's flags but the render's pins. Both are the change that Q26 moves to ticket 08. Ticket 06 keeps both render-held, with one render wait before the Each Turn ticks. Ticket 08 removes both, and fixes the re-roll's After base to include the output run's Effect settle. |
| Q30 | (ticket 07 question) The live turn's runs land through a per-turn target. It merges each land's written-slice record into the Running Turn, and the first value wins. A discard puts back whole slices, as today, so a player's write to a slice the turn's runs also wrote is erased. A discard clears the bar deltas and the before box's share when the record holds any slice, as today. A captured between-turns item run drops only when a discard put back an item slice. Runs the player starts during narration land through the view-wide target, and a discard keeps their writes. |
| Q31 | (ticket 08 question; refines Q11) No run starts outside the replay during a stat re-roll, because the Action List refuses while the AI runs. Every run that starts while the re-roll's draft is open, the replay's detached runs included, reads and lands through the re-roll's target. A detached run that lands after the commit lands on the latest store, and after a drop it lands nothing. An outside write queues only when the open draft has written its slice. Any other outside write applies at once, because a queued keystroke in the Notes box would lose all but the last character. A commit applies only the draft's written slices. Q26's "see writes at once" covers code state, not World Options. Turn Landing Q44 still holds: the before box, the After batch and item scripts read the Options the turn was sent with. A Running Turn's own Option write moves its record's sent baseline, so the turn's own flips do not count as a player's change. |
| Q32 | (ticket 09 question) Every Action List handler family moves into the landing module and reads the store: trait switch, Option set, persona hand-over, travel, inventory and the hand stat edits. Only true effects stay on the port. Lands in one burst read each other's writes (Q23, Q26). The seven inventory kinds share one mounted smoke test. Each kind gets its own unmounted land, re-land and undo test. |
| Q33 | (ticket 09 evidence) The follower book writers key on a provider ref of every runtime character id seen this session, so they cannot move without a new slice. Ticket 09 takes them from GameplayContext as store writers. The clock handler takes the Turn Landing as one dependency, `clockLanding(signal)`. Ticket 12 makes the ids a slice, moves the writers into a store module, and makes the Turn Landing's view helpers read the store. |
| Q34 | (ticket 12 question) GameplayContext keeps UI state and the save and load calls. The store-only calls move to store modules with thin hooks. Page and view values become hooks over the slices they read. The library persona and the stat deltas each keep one owner in a small context of their own. The runtime character ids become an unsaved slice, kept on load and fed through a store subscription. The follower writers move to a follower book module. The early Go becomes an unsaved slice. Only the four Q33 helpers leave the Turn Landing's context. Run-control members stay view-supplied. Plain slice mirrors go. Refs that hold a semantic snapshot, a turn-local accumulator or a derived render value stay. The mounted-test sweep covers only cases that earlier landings named as moved. The game panels still re-render on every write through their parent, because GameViewer reads about 50 slices and renders them unmemoized. This was true before the effort. Panel memoization is a separate effort, not part of this spec. |
| Q19 | (ticket 01 question) The byte test goes through the mounted GameplayProvider: load, then save, then compare the stored record text. It does not mount the game view. Exactly one trailing "loaded" log line may be new; the test removes only that line. Fake timers pin the snapshot timestamp, and no moment field is stripped. Save A = load(record), then save. Save B = load(A), then save. A must equal B, and A is a golden file that today's code writes once. The bytes compared are the export's, `JSON.stringify(record, null, 2)`; the order of undefined keys in IndexedDB carries no meaning. A and B also have the same sorted own keys, undefined-valued ones included. The 3.9.0 record is built by hand in v3.9.0's saveGame shape. It holds Listed Actions, sent actions and legacy item-effect rows, because v3.9.0 saved them. |

## User Stories

1. As a player, I want every turn to land exactly as it does today, so that the refactor changes nothing I see.
2. As a player, I want a stat re-roll's Stop to put the game back exactly, so that a stopped re-roll leaves no trace.
3. As a player, I want a discarded turn to put back every write its Before the AI scripts made, so that a discard is exact.
4. As a player, I want the panels to show Before the AI script writes during narration, as today, so that what I see does not lag.
5. As a player, I want a background pass that finishes during a landing to still show its result, so that no discovered entity or memory is lost.
6. As a player, I want a script's question to me to pause the landing without losing other work, so that answering late is safe.
7. As a player, I want undo of every Listed Action kind to restore the state from before the entry, so that undo stays exact.
8. As a player, I want undo to keep what I wrote by hand since the entry, so that my own text survives.
9. As a player, I want the Action List to re-land after a stat re-roll as it does today, so that my panel actions survive the re-roll.
10. As a player, I want saves to load the same as before, so that my old saves still work.
11. As a player, I want a save, load and save to give the same file, so that nothing drifts across sessions.
12. As a player, I want autosave to capture each landed turn, so that a crash loses at most the turn in flight.
13. As a player, I want autosave not to capture a half-landed turn, so that a crash never leaves a broken save.
14. As a player, I want regen and starvation to tick at the same point in the landing as today, so that stats move the same way.
15. As a player, I want the settle (items, Effects, Bodies) to read every write before it in the landing, so that equipment and Effects stay correct.
16. As a player, I want Each Turn ticks to see the weather, clock and items the landing just wrote, so that ticks act on the current turn.
17. As a player, I want scripts that read memories to see the turn the landing just stored, so that memory reads stay current.
18. As a player, I want a clock edit to land as it does today, so that time corrections behave the same.
19. As a player, I want a page change, effect expiry and the runs between turns to behave as today, so that play between turns is unchanged.
20. As a world author, I want the Test Bench to run a Script Chain over the same store shape as play, so that its findings match play.
21. As a world author, I want the bundled-world tests to land runs as play does, so that a passing test means the world works.
22. As a developer, I want to test a landing by giving it a store and a recording effects port, so that I need no mount.
23. As a developer, I want to assert on the committed store, so that a test reads the outcome, not the calls that made it.
24. As a developer, I want each field list to exist once, so that a new field is one edit.
25. As a developer, I want no ref mirrors of playthrough state, so that there is one copy to trust.
26. As a developer, I want the derived values to be pure functions, so that I can test the trait state and the gated world alone.
27. As a developer, I want a Stop to drop the stat re-roll's draft, so that its put-back is not a list I keep by hand.
28. As a developer, I want a discard to put back the slices the turn's runs wrote, so that the Running Turn carries no put-back list.
29. As a developer, I want each port to hold only effects outside the playthrough, so that a fake port is a short recorder.
30. As a developer, I want the Effect time and the stored turn written through one store slice each, so that one name means one write.
31. As a developer, I want each Listed Action kind's land, re-land and undo tested without a mount, so that a kind's protocol is in one place.
32. As a developer, I want GameplayContext consumers to move one slice at a time, so that each ticket ships on its own.
33. As a developer, I want each test to make its own store, so that tests never share state.
34. As a developer, I want writes from outside the stat re-roll's draft to apply in a fixed order after it, so that a race cannot change the result.
35. As a developer, I want a save round-trip test that compares bytes, so that the save shape cannot drift.
36. As a developer, I want one mounted smoke test for each landing mode and each Listed Action kind, so that the wiring in the view stays proven.
37. As a player, I want what I write during narration (a note, a pin, a text edit) to survive a discarded turn, so that a Stop never eats my own work.
38. As a player, I want a save I load while a script waits on my answer to load at once, so that a pending question cannot block a load.

## Implementation Decisions

**The Playthrough Store module**

- Named slices. Each slice has a read and a write. A write takes a value or an updater. A write applies at once and a read after it sees it.
- Subscribe and a snapshot read, for `useSyncExternalStore`. Slice hooks select one slice, so a component re-renders only when its slice changes.
- `snapshot()` returns the whole state as an immutable value. `replace(state)` sets it whole. `replace` drops an open draft and empties its queue first (Q11).
- `draft()` opens a transaction. The draft has the same reads and writes as the store. `commit()` applies it once and notifies subscribers once. `drop()` discards it.
- A draft records which slices it wrote and their values from before. The Running Turn's put-back reads this record (Q17).
- One draft at a time. Only the stat re-roll holds a draft across an await. A land-step draft opens and commits with no await inside it, so it can never meet another open land-step draft. A land step that starts while the stat re-roll's draft is open is an outside write: it is queued and runs right after that draft commits or drops (Q11).
- The store holds no authored world. Hard constraint 5 stands: gameplay never writes GameDataContext.

**Slice table (Q1)**

Every GameplayContext field, by class. The store holds the first three classes; the slices are `PlaythroughState` in `src/lib/playthroughState.ts`.

| Class | Where | Fields |
|---|---|---|
| Saved state | Store | `characterData`, `visibleEntities`, `discoveredEntities`, `suppressedCharacterNames`, `logEntries`, `gameTime`, `startHour`, `weather`, `playerStartLocationId`, `openingPlacement`, `currentLocation`, `globalStats`, `globalTraits`, `disabledTraitIds`, `appliedTraitValues`, `cascadeOffTraitIds`, `ownedTraits`, `entityStats`, `entityPositions`, `uniqueStates`, `genericStates`, `entityHides`, `metEntities`, `seededOwnerIds`, `playedLibraryPersonaIds`, `strangerAliases`, `codePins`, `loreToggles`, `mediaOverrides`, `worldOptionValues`, `itemInstances`, `itemEffects`, `modifiers`, `bodies`, `runtimeItems`, `choices`, `isGameStarted`, `fullMessageHistory`, `gameStates`, `playerNotes` |
| Per-save value | Store | `runtimeDictionaries`, `carriedSupporterCopy`, `memoryPins`, `entityVisualPreference`, `personaRef`, `milestoneSelection`, `turnTextEdits`, `memoryNotes`, `sceneImages`, `actionAttachments`, `scriptTells`, `mentionReadings`, `mentionCorrections`, `actionList`, `sentActions`, `openingAction`, `drawnOpening` |
| Per-save value | PlaceholderSessionContext | `placeholderRolls` (the session opens before this provider) |
| Unsaved runtime state | Store | `contextMemoryIds`, `rehydratedMemoryIds`, `entityStatBaseline`, `itemRedos`, `isWaitingForAI` |
| Unsaved runtime state | React, until its ticket | `statDeltas` (the bar deltas: ticket 06; the before box's share: ticket 08) |
| UI state | React, in the provider | `activeTab`, `traitsView`, `selectedEntityId`, `isFlashing`, `isEditMode`, `playerInput`, `pendingAttachments`, `userPage`, `entityImageIndex`, `locationImageIndex`, `displayedMessages`, `isRevealingNarration`, `narrationSettled`, `lastSaveName`, `saveLoads`, `playerLookStats`, `viewEntityStatEnabled`, `viewEntityLookTraits` |
| Derived or action, not state | Provider | `calendar`, `currentPage`, `totalPages`, `isViewingPast`, every `view*` value, `correctedReadings`, `entityFollowers`, `entityWaiting`, `playthroughDictionaries`, `runtimeDictionary`, `libraryDictionaries`, `libraryPersona`, `personaPending`, `ttsPlayback`, `logsEndRef`, and the calls: `addLogEntry`, `addSystemLogEntry`, `changeLocation`, `resetEntityStats`, `currentBook`, `currentFollowers`, `applyFollowerState`, `placeCast`, `setEntityHidden`, `setViewNotes`, `commitManualStatEdit`, `commitManualEntityStatEdit`, `revertManualStatEditPage`, `saveGame`, `autosaveGame`, `loadGame`, `saveCurrentGameState`, `loadGameState` |

Q1's unsaved runtime state outside GameplayContext stays in the game view until its ticket moves it: the held writes and the player's changes (ticket 05); the trait cascade and the Effect time (ticket 06). The script book stays on the Running Turn (Q28).

**Derived reads**

- The trait state, the gated world, live items, inventory reads, script memories and met entities become pure functions of (store state, authored world, play context). They run over a draft or the committed store alike.
- The play context is a plain value the view builds: the persona and trait library, the Drawn Opening, the calendar, the Running Turn's sent Options, the verbatim-turns setting and the translator (Q9). A test passes its own.
- The settle (item, Effect and Body) becomes a step inside the landing over the store, not a React effect.
- GameViewer's memos call the same functions over the committed store.

**GameplayContext**

- It becomes a React view of the store during migration: its values come from the store and its setters write the store.
- Consumers move to slice hooks one ticket at a time (Q3). The context's setter list shrinks as they move.
- UI state stays React state inside the provider (Q1).

**The four landings**

- Each landing entry takes a store or a draft plus an effects port with only effects outside the playthrough (Q13).
- A shared set of effect capabilities is defined once. Each port composes it and adds only its own effects (Q14).
- The **Script Landing** runs each script over a read of the store and lands the result through one short draft. Detached runs (the switch runs, the item event runs) and parallel runs each land through their own short draft, in the order they finish, onto the latest state, as today.
- The **Turn Landing** in live mode writes the store directly, step by step. The regen tick writes at today's point. The After the AI batch is assembled from the stats before the tick (Q12). A throw mid-landing leaves the writes so far, as today.
- The **Turn Replay** opens one draft for the whole stat re-roll. The Turn Landing in stat re-roll mode writes that draft. A Stop, a failure or an abandon drops it. Its capture and put-back go. The Action List re-land runs after the draft commits, outside it, as ADR-0022 says.
- The **Action List Runner** builds its handler table and restore from a module over the store, not from the view. A Listed Action's state keeps today's snapshot shape. Undo writes the projection's slices back and keeps the named kept slices (Q14).
- The Running Turn records the values from before its runs' writes. A discard puts those slices back (Q17).

**Save and autosave**

- The Save Codec saves from `snapshot()` and loads through `replace()`. Its field lists become one list, which also builds the Listed Action projection.
- A Listed Action or sent action snapshot loaded from a save stays as loaded and is written back as it is (Q18). The moment fields (the timestamp, the gameplay text, the page) ride in the snapshot as today.
- Autosave fires when a turn's page snapshot is placed (Q15).

**ADR**

- ADR-0023 records the store and draft landings. ADRs 0019, 0020, 0021 and 0022 get an amend line each.

## Testing Decisions

A good test gives a module real inputs at its entry and asserts on what comes out: the committed store and the effect calls. It does not assert on private steps or on how many writes happened.

**Seams (no new ones)**

1. **Each landing's entry.** The main seam. A test makes a Playthrough Store with a state, passes a recording effects port and the real sandbox, runs the landing, and asserts on the committed store and the recorded effects.
2. **The Playthrough Store's interface.** Draft, commit, drop, queued outside writes, snapshot and replace, with subscriber notification counts.
3. **The Save Codec round trip.** Save, load, save gives today's bytes, including Listed Actions and sent actions.
4. **The mounted game view.** One smoke test for each landing mode and each Listed Action kind.

**Required cases**

- The save round-trip byte test on a 3.9.0 save and a current save with Listed Actions and sent actions lands first, against today's code, before any codec change.
- A Stop at each stage of a stat re-roll leaves the store equal to its state before the re-roll.
- An abandon of a stat re-roll followed by `replace` leaves the store equal to the replaced state.
- A discard puts back every slice the turn's runs wrote and keeps a note, a pin and a text edit written during narration.
- A discard keeps a partly streamed reply and drops a lone user message.
- An outside write during the stat re-roll's draft applies after commit and after drop.
- `replace` during an open draft drops the draft and the queue.
- Two runs between turns that finish in either order land the same as today.
- A detached run that finishes after its parent landed lands onto the latest state.
- The regen tick and the After the AI batch compose as today, at the same values, with regen applied once.
- An After the AI script that waits on the player leaves the stat changes, regen and clock already in the store.
- The settle and the Each Turn ticks see earlier writes in the same landing.
- Undo of each Listed Action kind keeps each named kept slice and every per-save value.
- Autosave fires once for a completed turn and not for a run between turns or a Before the AI run.
- Each derived-read function matches the value today's render memo gives for the same state and play context.

**Prior art**

- The landing tests with fake ports: the Turn Landing tests, the Script Landing tests, the Turn Replay stat re-roll tests and the Action List Runner tests with their fake port.
- The runner parity test, which compares two orders with fake adapters.
- The Save Codec tests and the save type-hash snapshot test.
- The mounted re-roll parity test, which becomes a smoke test.

Every test follows the `test-bar` skill.

## Out of Scope

- The live turn's order (sending, before-AI runs, plan, `runTurn`, commit) stays in the game view. That is the Live Turn candidate, a later effort with its own ADR.
- The scene-image module and the middle panel's props.
- One settings schema.
- Any change in what the player or a script sees, unless a ruling names it. Q10 names one.
- Any change to the save or world export shape.

## Further Notes

- Source: the architecture review of 2026-12-16 and its grill. The review found 81 `useState` calls in GameplayContext and 110 mounted GameViewer test files.
- Regen means the hourly stat regen tick and the starvation loss. Only the Turn Landing and the clock edit fire it.
- The Action List Runner guards while the AI runs. Any panel write that skips the Runner writes the store like any other writer.
- A script's `player.ask` or `confirm` in a stat re-roll can hold the re-roll's draft open for a long time. Queued writes wait for it. A loaded save does not (Q11).
- Open for the stat re-roll ticket: runs that start outside the replay during a re-roll read the re-rolled turn from the Running Turn record today. The ticket must say whether they read the draft or the committed store. UNVERIFIED which reads they make.
- Ticket order (review claim 12): the store behind GameplayContext; the codec over the store with the byte test first; the derived functions and the play context; the ref mirrors slice by slice; the live Turn Landing and the Script Landing over the store; the Running Turn's put-back record; the stat re-roll's draft; the Action List restore. Q7's test moves are sized per ticket.

## Review outcome

An adversarial review made 12 claims. Each was checked against the code. A ruling reopens only on verified evidence.

| # | Claim | Verdict | What changed |
|---|---|---|---|
| 1 | Whole-store undo drops what undo keeps today | WINS | Q14: a Listed Action stays a named projection; undo keeps named slices. Evidence: `GameViewer.tsx:6012-6025`, `GameplayContext.tsx:533-563`, `saveCodec.ts:103-121`. |
| 2 | Discard from the send snapshot erases writes made during narration | WINS | Q17: put back only the slices the turn's runs wrote. Evidence: `GameViewer.tsx:4877-4920`, `turnPipeline/runningTurn.ts:40-48, 97-103`. |
| 3 | One draft per run fails on nested and parallel runs | WINS | Q5, Q10: a run's land step uses a short draft with no await. Evidence: `scriptLandingBetweenTurns.ts:184, 296, 303, 311-312`, `GameViewer.tsx:6055-6058`. The review's fix (a root draft that nested runs inherit) was not taken: runs already write nothing before their land. |
| 4 | The live Turn Landing's draft buys nothing and hides writes | WINS | Q10: the live Turn Landing writes the store directly. Evidence: `turnLanding.ts:146-149, 212, 438-440`, `scriptLandingTurn.ts:193-197`, `GameViewer.tsx:4694` (prompts at every timing). |
| 5 | Autosave on every commit is wrong | WINS | Q15: autosave on the placed page snapshot. Evidence: `GameViewer.tsx:2118-2137`. |
| 6 | Derived reads are not pure over store and world | WINS | Q9: a named play context. Evidence: `GameViewer.tsx:1071-1090, 4612-4617, 2740-2741, 2977`. |
| 7 | Queued writes: load waits, writers read stale, order flips | PARTLY | Q11: `replace` drops the draft; the order is stated; the queue exists for the stat re-roll only. The load order is verified (`GameViewer.tsx:7385-7392`). A deadlock is not: `abandonPlay` cancels open prompts. No `listBusy` guard was found on the send path. |
| 8 | Store snapshots break the byte-equal Listed Action shape | WINS | Q14, Q18: snapshots stay as loaded. Evidence: `saveCodec.ts:92-100, 136-184, 436-442`, `GameViewer.tsx:6012`. |
| 9 | Q1 calls saved values unsaved and names no real unsaved state | WINS | Q1 wording; Q13 scene images; a slice table in ticket one. Evidence: `saveCodec.ts:103-121`, `turnReplay.ts:151-168`. |
| 10 | The Q12 example misstates the regen mechanism | WINS | Q12 example replaced by the invariant. Evidence: `scriptLanding.ts:343-347`, `statCodeTurn.ts:396-415`, `scriptLandingTurn.ts:197`. |
| 11 | The re-roll's abandon and the re-land are not specified | WINS | Q10 and the Turn Replay decision: abandon drops; the re-land runs after commit. Evidence: `turnReplay.ts:265-270, 350-359, 899-903`, ADR-0022 line 31. |
| 12 | Do less: a draft for the stat re-roll only | PROPOSAL, accepted | The facts support most of it. Runs write only at their land. The live landing is never dropped. The Before the AI put-back happens at discard, not at a drop. Only the stat re-roll has a put-back a held draft replaces. Q10 as proposed keeps the stat re-roll's draft and short land-step drafts, and drops the rest. Q2 still holds: every landing is pure over the store. |
