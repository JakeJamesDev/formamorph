# Spec: Save Codec

Status: done
Status note: Closed 2026-12-10. Tickets 01–08, 02 wontfix, last landing a65cfdd21. Review: spec text corrected; Standards fixes in 6ce1057d7. 27 gaps deferred to the backlog (1 spec line, 26 mutant lines). Closed red: eslint.rules.test.ts and src/components/whatsNew/WhatsNewHost.test.tsx timed out under load and pass when run alone.
Spec session: save-codec — spec

One pure module outside React turns playthrough state into a save record, and turns any stored save form back into state fitted to the open world. The gameplay provider keeps storage and React state. This is a move with four ruled fixes (Q15 to Q18). No save shape changes.

## Problem Statement

A player sees nothing wrong today. The cost is in the code, and it shows as faults that reach the player later.

- The gameplay provider holds four hand lists of saved fields: the state snapshot, the save record, the state restore, and the record restore. Each field is in two of them, one for write and one for read. The legacy resets and two callback dependency arrays are further lists.
- A review of the load paths found faults that no test reaches: a nested legacy load overwrites its converted rollback states, and the two legacy forms keep the playthrough before them in several values.
- A stored save has three forms: the flat envelope, the nested legacy form, and a raw best-effort load when the legacy conversion fails. Each load path orders its own migration chain inside one React callback. A code comment records that the nested path had to be told to apply what the envelope path already got.
- Loading also fits the save to the open world: stat backfill, orphan items, the placed cast, held owners, the Avatar remap. These are closures inside the same callback, over ten positional parameters.
- Save file import orders its own shape step, apart from the load.
- Only a test that mounts the provider can reach any of this. A field's round trip needs React and a fake record store.

A developer who adds a save field must edit every list and know every path. A missed one is a field that saves and does not load, or loads from one stored form only.

## Solution

The **Save Codec** becomes one pure module outside React.

- **Write:** it builds the state snapshot and the save record from plain playthrough values.
- **Read:** one decode entry takes a stored record and the open world. It picks the stored form, runs the migration chain, fits the result to the world, and returns one plain loaded playthrough with a list of notices.
- **Import:** save file import calls the codec for its shape step.
- The gameplay provider reads and writes records, calls the codec, applies the loaded playthrough to React state in one function, and turns notices into toasts and log lines.

The player sees four fixes on old saves and on a load across worlds (Q15 to Q18), and no other change. A developer adds a save field in the codec and in the apply function, and tests its round trip with plain objects. The count of places a field is listed does not fall; the gain is that the lists sit in one pure module with a test for each.

## Rulings

- **Q1.** The Save Codec covers both directions: playthrough state to save record, and stored record to playthrough state.
- **Q2.** No behavior change. Every save loads to the same state as today. A gap found on the way goes on the findings list in Further Notes for the user's triage, and no ticket fixes one before its ruling. Amended by Q15 to Q18, which rule four fixes.
- **Q3.** The codec is pure and makes no storage call. The provider keeps the record read and write, the autosave queue and trim, and the Supporter Copy lookup.
- **Q4.** The world fit sits behind the same decode entry. The ten positional load parameters become one world object. Shape decode and world fit stay separate inside the module.
- **Q5.** Decode returns one plain loaded-playthrough object. The provider applies it in one function. No declarative field table.
- **Q6.** The `keepLiveHistory` flag of the state restore stays as it is. Rollback, regenerate and the Action List undo keep their calls.
- **Q7.** Decode returns notices as data: orphans removed with their count, legacy form converted, conversion failed, locked format. The provider decides the toast and the log line for each.
- **Q8.** Decode owns the choice among the three stored forms and the fallback order. The flatten step for the nested legacy form is a passed function: the worker in play, a direct call in tests.
- **Q9.** Two proofs together. The mounted gameplay provider tests stay green and unedited. Captured fixtures of each stored form decode to the state today's code gives.
- **Q10.** The name is Save Codec, in the glossary and in code.
- **Q11.** Save file import calls a codec entry for its shape step. The stored result does not change: a nested legacy file is still stored as it is and converted at load.
- **Q12.** The codec owns the state snapshot build as a pure function. The provider keeps the same stable callback over it, so its callers in the game view do not change.
- **Q13.** No test cut is promised. The mounted files stay. New codec tests cover the three stored forms and the world fit. A sort of the mounted cases is a separate later step, as the Script Landing sort (its Q38) advises.
- **Q14.** Three test seams: the Save Codec's interface with plain objects and a direct flatten function; the mounted gameplay provider tests; the migration tests under the codec.

Rulings Q15 to Q22 follow an adversarial review and a mediator's check of it, both on 2026-12-06 and both read from source with no run.

- **Q15.** Fix. A nested legacy load keeps its converted rollback states; today the state restore overwrites them with the raw nested array. Its own ticket, before the read side moves. The ticket starts with a mounted test that reproduces the fault. If the test shows no fault, the ticket stops and reports.
- **Q16.** Fix, in the Q15 ticket. A nested or raw legacy load resets the per-save values that the envelope load resets, so no value of the playthrough before it stays.
- **Q17.** Fix, named, with its own test. A load of another world's save re-reads stat bindings against that world's stat groups. The world object carries them. Dropped by Q26.
- **Q18.** Fix. A failed legacy conversion dismisses its progress toast.
- **Q19.** The two legacy log lines ("converted" and "failed to convert") stay lost, as today: the load replaces the log after they are written. The provider does not log those two notices.
- **Q20.** The provider's load keeps its positional parameters and builds the world object itself. The mounted tests and the game view's four callers stay unedited. Narrows Q4 to the provider-to-codec call.
- **Q21.** The saved-to-live conversions of the state restore (stat bases, trait copies, weather, visible entities, notes recovery) move into a pure codec function that the state restore calls in both modes. Q6 stands.
- **Q22.** Q11 stays, as the last ticket.
- **Q23.** Eight tickets, as published.
- **Q24.** Tickets 01 and 02 run in parallel. Tickets 03 to 08 are one chain, because each edits the gameplay provider and the codec module.
- **Q25.** The Q17 fix is ticket 02, in the provider, before the fixtures. Parity then has no named exception. The provider's load gains the stat groups as one more optional parameter; the world object takes them from it. Dropped by Q26.
- **Q26.** Ruled by the user on ticket 02's evidence. Ticket 02 closes as wontfix, and Q17 and Q25 drop. Every game view load passes played entities, which carry their own stat groups and no stat links, so the binding refresh returns before it reads the world's groups. A direct call with raw entities does read the stale groups; that case goes on the findings list. The world object takes the stat groups the provider holds, as today.

## User Stories

1. As a player, I want a save written before this change to load to the same playthrough, so that nothing I saved moves.
2. As a player, I want a save written after this change to hold the same record as before, so that an older build of the same version reads it.
3. As a player, I want a flat-envelope save to load with its history, rollback states and Action List snapshots as today.
4. As a player, I want a nested legacy save to convert and load with the same progress toast and the same success message, and with its converted rollback states kept (Q15).
5. As a player, I want a legacy save whose conversion fails to still load best-effort with the same warning, and the progress toast gone (Q18).
6. As a player, I want a save from a locked format to offer the content update as today, and load nothing.
7. As a player, I want a save whose world gained a stat to show that stat after the load, as today.
8. As a player, I want items whose item, owner or location is gone to be removed on load with one log line that states the count, as today.
9. As a player, I want every Unique entity placed for the save's own clock on load, and followers from older saves kept as Following, as today.
10. As a player, I want a save's chosen Avatar remapped against the world's Avatar store, as today.
11. As a player, I want the owned trait state of an entity the playthrough no longer holds dropped on load, as today.
12. As a player, I want an autosave to stay silent and to leave the Save box name alone, as today.
13. As a player, I want a manual save to keep scene images only when I ask for them, as today.
14. As a player, I want a save of a Supporter Copy to keep its marker, as today.
15. As a player, I want an imported save file to be stored exactly as today, so that import and load still agree.
16. As a player, I want an exported save file to be unchanged, so that I can share it as before.
17. As a player, I want rollback, regenerate and the Action List undo to behave as today, with my later edits kept.
18. As a developer, I want one place that lists what a save holds, so that I add a field once for write and once for read.
19. As a developer, I want a per-save value that the apply function does not read to fail the typecheck. State fields pass through the state restore and have no such guard.
20. As a developer, I want to round-trip a field with plain objects, so that the test needs no React and no record store.
21. As a developer, I want one decode entry for every stored form, so that a new migration step reaches all three forms.
22. As a developer, I want the world fit behind the same entry, so that the fit runs wherever it runs today. A part of the fit still skips itself when its world value is absent, as today.
23. As a developer, I want the codec to take the world as one named object. The provider's load keeps its positional parameters (Q20).
24. As a developer, I want notices as data, so that a test asserts what the load reported without a toast mock.
25. As a developer, I want the flatten step passed in, so that a legacy test runs without a worker.
26. As a developer, I want save file import to use the codec's shape step, so that the envelope rule has one home.
27. As a developer, I want the snapshot callback to keep its identity and its result, so that the rewind and replay callers need no edit.
28. As the user, I want every gap found during the move listed with its evidence, so that I rule on each one.
29. As the user, I want no fix before my ruling, so that behavior never changes silently.
30. As a player, I want an old save loaded after another playthrough to show none of that playthrough's memory pins, notes, scene images or placeholder rolls (Q16).

## Implementation Decisions

**The module**

- The Save Codec is one module outside React. It imports no React, no toast, no log and no storage call.
- It builds on the migration module and the existing pure helpers for backfill, orphans, placement and settle. It does not copy them.

**Write**

- One function builds the state snapshot from plain playthrough values. It holds the rules the provider holds today: which fields are left out when empty, the trait copies in the Modifier ledger, the saved forms of weather and cascade state.
- One function builds the save record from a state snapshot, the rollback states and the per-save values. It strips each snapshot's own history, as today.
- The caller passes the clock time and the record id. The codec reads no clock and makes no id, so its output is a function of its input.
- The provider gathers the values from the render and keeps the stable snapshot callback (Q12). The Supporter Copy marker is added by the provider at write time, as today (Q3).

**Read**

- One async decode entry takes the stored record, one world object and the flatten function.
- The world object carries the nine world values the provider's load takes today as positional parameters, plus the stat groups the provider holds, as today (Q26). The provider's load keeps its parameters and builds the object (Q20).
- The flatten function returns the same two parts the worker returns today: the converted data and the flattened states.
- Decode picks the form by shape, as today: a flat envelope is migrated; any other form goes to the flatten function. A throw anywhere in the legacy path's flatten, migration or world fit falls back to the raw best-effort chain, as today.
- Each form keeps the migration and world-fit chain it has today, including the steps the raw form skips (Q2). The module names each step a form skips, as the Turn Landing names the steps a mode skips.
- The world fit applies to the current state, to each rollback state, and to each Action List snapshot under its own persona, as today.
- The result is one plain loaded playthrough: the state to restore, the rollback states, and every per-save value with its default for an older save, for all three forms (Q16). A value the load resets today (pending attachments, the entity image index) is part of the result.
- One value can mean "leave as it is": the dictionaries, when the save holds none. That holds for every form, as it does for the envelope today.
- The Supporter Copy marker is read from the stored record and is part of the result, for every form. The envelope read it before the effort; the two legacy forms read it, and their dictionaries, from ticket 01 on.
- For the nested form, the rollback states are the converted ones (Q15).
- A pure function turns a saved state into live values: stat bases, applied trait values, the Modifier ledger without trait copies, visible entities, weather, and the notes recovery. The state restore calls it in both modes (Q21). The location lookup stays in the state restore.
- A locked format returns a notice and no playthrough.

**Notices**

- A closed set of kinds: orphans removed (with the count), legacy converted, conversion failed, locked format (with what the content update offer needs).
- The provider maps each kind to today's toast and log line, in today's order relative to the "loaded" log line. Texts come from the catalog, with the orphan count as a plural key.
- The "converted" and "conversion failed" notices show their toasts and write no log line (Q19).
- The progress toast for the legacy conversion needs a start signal before the flatten finishes. The ticket picks the smallest form that keeps the toast's timing: a classify call before decode, or a callback on the flatten function supplied by the provider. The provider dismisses the toast on success and on failure (Q18).

**Apply**

- The provider applies the loaded playthrough in one function. It calls the existing state restore for the state part, with no `keepLiveHistory` (Q6), then sets the per-save values.
- The function is written so that a per-save value the loaded playthrough gains and the function does not read fails the typecheck. Prior art: the turn capture's exhaustiveness guard in the game view. The state part goes to the state restore whole and has no such guard; the save type snapshot test already fails on a changed save type.
- Five state fields are written and not restored, on purpose: the stat change record, the timestamp, the world name, the previous state index and the state version.
- The save-load counter, the last save name and the "loaded" log line stay in the provider. The last save name is set before the form is known and stays set when a load fails, as today.

**Import**

- The codec exports the shape step that save file import runs today: a flat envelope is migrated and stamped with the app version; any other form passes through unchanged (Q11).
- The dialog keeps the parse, the readable check, the world rebind and the store call.

**Order of work**

- Not before Catalog Move ticket 22 lands.
- First: the fixes in the provider, each behind a test that reproduces its fault: the legacy loads (Q15, Q16, Q18).
- Then: capture the fixtures and their expected states from the fixed code, before any code moves (Q9).
- Then: the write side.
- Then: the saved-to-live function (Q21), then the read side, one stored form at a time, envelope first.
- Then: the import shape step (Q22).
- Last: the findings triage.

**No export-shape change.** The effort adds no field to a world or a save and changes none. A triage fix that needs a shape change goes to the user first.

## Testing Decisions

A good test here calls the Save Codec with plain objects and reads the returned record, the returned playthrough and the notices. It does not call a codec-internal helper and does not assert the order of migration steps.

- **Seam 1, new:** the Save Codec's interface, with plain objects and a direct flatten function. Prior art: the Turn Landing's interface tests and the unmounted save migration tests.
- **Seam 2, existing:** the mounted gameplay provider tests. They prove the apply function, the storage calls and the notices' toasts.
- **Seam 3, existing:** the migration tests under the codec. They test the layer below and stay.

Rules:

- **Fixtures first.** Before any move, a fixture set is captured: at least one stored record for each of the three forms, and for the world fit a record with an orphan item, a stat the world added later, a deleted entity that owned trait state, a legacy follower list, and an older chosen Avatar. The existing bundled-save fixtures and the long-save fixture are prior art for the envelope. No nested or raw fixture with real state exists, so those two are built by hand, and their expected states are new characterization, not parity with a tested behavior.
- **Capture harness.** The expected state for each fixture comes from one mounted run of the provider after the Q15 to Q18 fixes, stored as data. The nested fixture's run calls the real flatten function, not a canned answer. The harness reads the provider's values through one list, and the ticket shows that list against the save types so that a missed value is seen.
- **Written records.** Before the move, the records the provider writes are captured too: a playthrough with every field set, one with every field empty, an autosave, and a manual save with and without scene images. After the move the codec writes the same records.
- **Parity.** After the move, decode gives the stored expected state for every fixture. A difference is a refactor fault, never an edited expectation.
- **Round trip.** Write, decode, then the saved-to-live function return the live values written, for a playthrough that sets every field.
- **Mounted tests stay green and unedited** for the whole effort (Q9, Q13). A red one is a refactor fault.
- **Each guard is proved to bite:** the ticket reinstates the fault once and reports the red test.
- A new save field added after this effort gets a codec test.

## Out of Scope

- Any change to how a save loads beyond Q15 to Q18. The raw best-effort form still skips the world fit (Q2).
- A change to the positional parameters of the provider's load (Q20).
- The `keepLiveHistory` forks and a named rewind apply (Q6).
- Playthrough state as one store outside React.
- A declarative field table (Q5).
- A storage adapter; the autosave queue and trim (Q3).
- Cutting or rewriting mounted tests (Q13).
- Save export, backup and profile merge, which copy stored records as they are.
- The entity and dictionary migration entry.

## Further Notes

**Known before the start.** None is ruled or ticketed.

- The raw best-effort form skips the world fit. Whether that is intended is unverified.
- Two load calls in the game view pass no owner stat traits: the dev fixture loader and the load of another world's save. The second also passes no entity filter. Whether that is intended is unverified.
- The last save name stays set when a load fails.
- A fault inside the state restore is caught there, so it does not start the raw fallback.
- The faults behind Q15 and Q16 are read from source. No test has run them yet; the fix ticket starts with the test that does.
- Ticket 02 (Q26): a load called with raw entities, which keep their stat links, re-reads linked stat bindings against the stat groups of the world open before. No caller in the game view does this today. Evidence: the ticket 02 session's case A, red; case B through the game view's call, green.

**Findings for the close triage.** Collected from landings; none is ruled or ticketed.

- Ticket 06: a save whose current location is not in the open world keeps the location of the playthrough before it, because the state restore sets the location only when it finds it. Evidence: the numeric-envelope fixture's saved location is not in its world, and its expected state holds the previous playthrough's location; the codec parity test names the case.
- Close review: from ticket 01, a legacy load reads the stored record's dictionaries and Supporter Copy marker, as the envelope load does; before, a legacy load read neither. Q16 asked only for resets. A player sees it only with a legacy save that carries either field, which predates both.
- Ticket 07, by design (as the ticket 06 entry below): after a failed raw load, the rollback states of the playthrough before it stay. The old raw path cleared them before its restore; decode now returns no playthrough, and the apply sets rollback states only after a restore succeeds.
- Ticket 07, from Q19: the "converted" and "failed to convert" log lines are gone in every case. Before, each could survive a load that failed before the log was replaced.
- Ticket 06, by design (Q5): a throw while fitting a rollback state or an Action List snapshot fails the load before any restore. Before, the current state was restored first and the load then failed with the same toast.
- Ticket 03, read from source: the nested legacy path runs the backfill but not the held-owner step. A nested save that holds owned trait state of a deleted entity keeps it; an envelope load drops it. The fixtures record today's behavior.
- Ticket 07: the raw best-effort load keeps the record's own nested array as its rollback states, unflattened and not migrated, so paging back after such a load restores a pre-flat state. Evidence: the raw fixture's expected `gameStates` holds pre-flat turns (`turn`, `playerTraits`, a nested `gameStates`).
- Ticket 07, read from source: a nested save whose rollback states fit and whose current state then throws in its fit shows the "converted" toast, then the "conversion failed" toast, and loads raw. Today's order is kept; no test runs the case.
- Ticket 07: the raw load reports no orphan count. Orphans that a nested fit dropped before it threw are not reported, and the raw form drops none. Evidence: `decodeRaw` in the codec; the raw fixture's log holds only the loaded line.
- Ticket 07, by design (the ticket's classify start signal): the progress toast now closes after the migration and world fit, not right after the flatten. Both are synchronous steps after the worker's answer.

**Ticket 07 ruling, from Q2 and Q7.** A throw inside the raw best-effort chain is caught by decode, which returns no playthrough and two notices: conversion failed, and a new raw-load-failed kind. The provider maps the new kind to today's load-failed toast and log line, so the player still sees both toasts.

**Ticket 06 rulings.**
- Until ticket 07, the codec exports one world-fit function that the provider's legacy branch calls; no copy of the fit stays in the provider. The legacy branch keeps its own migration calls and orphan log line. Ticket 07 makes the function private if nothing outside the codec still calls it.
- The codec exports a classify step (locked with its format, envelope, legacy), and decode uses it too. The provider classifies, sets the last save name unless the record is locked, and keeps its legacy path until ticket 07. Decode given a legacy record throws until ticket 07. The classify step is the start signal ticket 07 uses for the progress toast.
- Decode fits every state before apply, from Q5. So a throw while fitting a rollback state or an Action List snapshot now fails the load before any restore; today the current state was already restored when the load failed. Recorded in Further Notes.
- The parity test compares rollback states and per-save values directly. It compares the state through the saved-to-live function for its six values and by the fixtures' field map for the rest, with an absent field matched against the restore's empty default. Provider-written values (log entries, stat deltas, the selected entity, the stat baseline) are skipped; the orphan count is asserted through its notice.
- The round trip decodes against a world object that holds only the locations, so each world-fit step skips itself, as in the dev fixture loader. The world-fit fixtures cover the fit.

**Ticket 05 rulings.** The saved-to-live function returns only the six converted values: stats with recovered bases, applied trait values, the Modifier ledger without trait copies, visible entities, weather, and notes with the nested recovery. Plain defaults for absent fields stay in the state restore. Its round-trip test asserts those six values, for a playthrough with every field set and for an empty one; ticket 06's round trip covers the rest of the state.

**Ticket 03 rulings.** Fixture inputs are TS data modules, so ticket 04 builds its records from the same values; expected outputs are JSON that only an explicit capture flag writes, and a normal run only compares. The five world-fit records take the envelope form, because the held-owner step runs only there. The raw record is a hand-built pre-flat record loaded through a flatten function that throws. World values that are functions live as code in the world fixture; stat groups enter through the world load, as the bundled-save test does. Written records freeze the clock and pass the id; the Supporter Copy marker is left out, because the provider adds it at write time (Q3).

**Decision record.** An ADR is proposed for the close, if the user agrees: the Save Codec is pure, returns notices as data, and owns the world fit.
