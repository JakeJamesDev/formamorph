# Spec: View Test Cost

Status: done
Status note: Closed 2026-12-04. Tickets 01 to 04, last landing df0005f77. Review: one comment fixed in 592af228c; 5 gaps deferred to the backlog. Closed red: electron/llmEngine.test.mjs, eslint.rules.test.ts, scripts/runTests.test.mjs, scripts/shipBundledWorlds.test.ts, src/components/ui/date-time-field.lazy.test.tsx, src/components/whatsNew/WhatsNewHost.test.tsx.
Spec session: view-test-cost — spec

## Problem Statement

The test gate is the cost of every gate run, and the view tests are the cost of the test gate.

- A prepare's test gate takes 302 s at the median when green. It is 86% of prepare's gate time (1,007 prepares, 2026-11-01 to 2026-12-03).
- A main-checkout gate run takes 291 s at the median, and its test gate is 84% of the gate time (207 runs in 84 sessions, same dates). The Prepare Speed effort did not change these runs: its narrowed rerun works only in a ticket worktree.
- The `GameViewer` and `WorldEditor` view tests (182 files) hold 59% of all test time. A median commit selects 12% of the test files but 69% of the test time, because those tests import most of the app.

Prepare Speed ticket 04 measured where a slow view test spends its time. The note is `docs-internal/notes/view-test-cost/notes.md`.

1. **A `GameViewer` test waits for the turn end in real time.** A turn holds its choices until the narration's reveal has drained and the action row has opened. Both waits run on the real clock, so a turn waits even when the stubbed model answers at once. With the wait skipped, test time fell 45% in one file and 68% in another, each run alone. Under load the share is smaller, because CPU work grows with load and a timer does not: in one parallel run of all 92 `GameViewer` files, wall time fell from 264 s to 192 s and test time fell 21% (one clean pair, 2026-12-03, with a mock that skips the wait).
2. **React records a stack trace for each element in tests.** With that off, test time fell 9% to 17% in three files.
3. **Role queries read computed style, and the test setup makes each read cost more.** A stub in place of computed style cut 14% in one file. Most of that query time is inside the turn-end wait, so the share that stays after item 1 is not known.

Two things are not known at all.

- How often a main-checkout gate run is red. Most runs left no output in the session transcripts, and most commands hide the exit code.
- What a change to the test setup saves on a real gate. One loaded pair exists for the reveal wait, and none for the other changes.

The target is stated for a loaded gate: about 20 s off a median green test gate, and about 70 s when a commit selects every `GameViewer` test. Those numbers are for the mock. The chosen path (Q1) may save less.

## Solution

Four changes. Each stands alone.

1. **`GameViewer` tests play a turn without the real-time wait, by default.** The shared helper that renders the game view starts with the narration reveal effects off. That is a state a player can choose. The time the action row takes to open is one constant in its own module, and the helper sets it to zero for tests. A test whose subject is the reveal or the order of the turn end asks for the real timing by name.
2. **Tests run with no stack trace per element.** The shared test setup turns the recording off.
3. **A measurement of computed style after change 1.** It says how much query time is left and what a cheaper read would save. It builds nothing. The user decides from the numbers.
4. **The gate runner keeps a line per run.** Scope, each gate's time and result, the wait for the lock, and the exit. The file stays after the run. It gives the red rate of main-checkout runs and the before and after numbers of this effort.

## Rulings

- **Q1. The reveal wait leaves through a player setting, not through a test-only switch.** Tests run real app behavior. The measured lever skipped the wait while the reveal still ran, which is a state no player has. The saving of the chosen path is not measured yet, so the ticket measures it before it changes the default (Q4).
- **Q2. All four changes are in this spec:** the reveal wait, element stack traces, the computed style measurement, and the gate outcome log.
- **Q3. The effort goes ahead on the loaded target,** about 20 s per median green test gate, not the note's 35 to 80 s.
- **Q4. The reveal ticket stops under 10% of test time.** It measures the setting path with the loaded method below. If the saving is under 10% of `GameViewer` test time, the session changes no default and reports the numbers to the spec session, which brings them to the user. The mock saved 21%.
- **Q5. Q4 decides on the files that are green in both arms of a pair.** A failed wait costs up to 10 s and would hide a saving. The ticket reports the raw totals and lists the excluded files. If the excluded files hold more than 10% of the baseline arm's test time, the result is not a decision: the session reports both numbers and waits.
- **Q6. Q4 decides on the mean of two pairs.** When the pairs are on opposite sides of 10%, a third pair runs and the mean of three decides. An overlapped pair is discarded and run again.
- **Q7. Q4 is checked twice:** on the fast setup for all files before the default changes, and on the final default, with the files that keep the real timing, before the landing.
- **Q8. The real timing is an option on one render call,** not on a file. A file with mixed subjects asks for it only in the tests that need it.
- **Q9. Every file that renders through the helper gets the new default.** One file outside `GameViewer` does. It stays out of the measured arms and runs with the three green runs.
- **Q10. A run writes its line once it reaches the gate lock step.** That includes a prepare that stops on a conflict and a config error found under the lock: no gates, exit 1, and its wait is counted. A run refused earlier writes none. The lock wait command and the landing run no gates and write none.
- **Q11. A recheck after main moved is part of the same line.** Its gates carry a recheck mark.
- **Q12. A gate's name is the config's command with the base unreplaced.** An absolute path in a command keeps only its last part.
- **Q13. Each gate keeps its exit code, and the run's exit is the process exit code.** A prepare line also holds one outcome word from a fixed set that names how prepare ended.
- **Q14. The total is wall seconds from start to end,** with the lock wait and, for prepare, the landing.
- **Q15. A self-run and a prepare name their branch. A main-checkout run gives a file count,** no names.
- **Q16. A stopped run may have no line.** A run that can catch its stop writes the gates so far. A hard kill writes nothing, so the red rate misses a run that a session killed. The workflow doc says so.
- **Q17. The stack trace ticket has no saving threshold.** Q4 belongs to the reveal ticket only. The ticket lands with its kept pairs and its discarded pairs, and states a result within noise as no saving measured.
- **Q18. The three computed style options.** Without the wrapper: jsdom's plain read, one snapshot per call. Cache per render: the wrapper stays live, and a DOM change clears a snapshot per element. Narrower read: role queries skip the hidden check, which is the upper limit; a read of display and visibility only is its variant. What an option breaks comes from the red tests of its arm.
- The file is one per repository, beside the gate lock. Times are UTC.

## User Stories

1. As a ticket session, I want a `GameViewer` test to play a turn without a real-time wait, so that my test gate ends sooner.
2. As a main-checkout session, I want the same saving on my scoped gates, so that a quick change does not wait five minutes for its tests.
3. As the user, I want tests to run a state a player can choose, so that a green test still says something about the game.
4. As a test author, I want the shared helper to give the fast setup with no extra code, so that a new test is fast by default.
5. As a test author, I want to ask for the real reveal timing by name, so that a test about the reveal still tests it.
6. As a reviewer, I want the list of files that keep the real timing, with the reason for each, so that I can check none was missed.
7. As a ticket session, I want a test that depended on the delay to be found and named before the default changes, so that no test changes meaning without notice.
8. As a test author, I want a test that needs the choices held until the turn end to still see them held, so that the order of the turn end stays covered.
9. As the spec session, I want the saving of the setting path measured on all `GameViewer` files in one parallel run, so that the number is the one a gate sees.
10. As the spec session, I want each measurement to have a baseline from the same batch, so that machine load does not pass as a saving.
11. As the user, I want to hear when the setting path saves much less than the measured lever, so that I can choose the other path with numbers.
12. As a session, I want tests to run with no stack trace per element, so that mount and render cost less in every view test.
13. As a session that reads a React warning in a test log, I want to know that the owner stack is off in tests and how to turn it on for one run, so that I can still find the component.
14. As the user, I want a measurement of what computed style costs after the reveal change, so that a build is decided on numbers.
15. As the spec session, I want that measurement to say what the setup's wrapper costs and what a cheaper read would save, so that the choice is between named options.
16. As the user, I want one line per gate run in a file that stays, so that the next measurement does not depend on transcripts.
17. As the spec session, I want that line to hold the scope, each gate's time and result, the lock wait and the exit, so that the red rate and the time per gate come from one place.
18. As the spec session, I want the line to say where the run was (main checkout, ticket self-run, prepare), so that the three kinds are counted apart.
19. As the user, I want that file to hold no personal path and no file content, so that it is safe to read and to quote.
20. As a session, I want the log write to never fail a gate, so that a full disk or a locked file does not turn a green run red.
21. As the spec session, I want the effort's result stated as measured test time before and after on the same files, so that the close does not rest on an estimate.
22. As the user, I want no full test suite run for this effort outside the close, so that the machine stays usable.

## Implementation Decisions

### Reveal wait off by default

- The shared `GameViewer` test helper is the one place that sets the default. All 92 `GameViewer` test files render through it. It gains an option that asks for the real reveal timing.
- The default uses the settings that turn the narration reveal effects off. No default in the app changes, and no setting is added.
- The action row's open time is already one constant in its own module, read by the game view and by the row's CSS transition. The app's value does not change. The ticket chooses how the helper sets it (a setter in the module, or one mock in the helper). No test file sets it itself.
- The ticket first lists the test files whose subject is the reveal, its pacing, or the order of the turn end. Those files ask for the real timing. The list goes in the ticket's Landed notes with one reason per file.
- **A test that relies on the delay fails only sometimes.** Two loaded runs with the wait off each failed one test, a different one each time, and one run exited 1 with every test passed (an unhandled error). So the ticket runs the 92 files at least three times with the new default, reads each failure, and reads the exit code, not only the failed-test count.
- A test that fails with the wait off is not fixed by weakening it. The ticket decides per test: the test needs the real timing (it joins the list), or it relied on the delay by accident (the wait it needs becomes explicit in the test).
- The ticket measures before it changes the default, with the loaded method under Testing Decisions, and applies the stop rule in Q4.
- With the effects off, the turn end does not wait for the character crawl: it goes straight to the action row's timer. Not checked: whether a test's wait for narration text then waits for the crawl to show it. The ticket's first measurement answers that.

### No stack trace per element

- The change is in the shared test setup, so it covers every project that uses it.
- One documented switch turns the recording back on for a run. The test README names it.
- The ticket measures before and after with the loaded method, on the `GameViewer` files and on the `WorldEditor` files.

### Computed style measurement

- Research only. It runs after the reveal ticket lands. A profile needs one file alone; a saving is stated from the loaded method.
- It answers three things: the query time that is left, the share of it that the setup's wrapper adds, and what each cheaper option would save. The options are the setup without its wrapper, a cache per render, and a narrower read for the role queries.
- The result is a section added to the existing note, with a recommendation. A build, if any, is a new ticket on the user's word.

### Gate outcome log

- The code is in the hooks repository, as ticket 03 of Prepare Speed was. The ticket session does not commit there; the spec session reviews and commits.
- One JSON line per run, appended to a file beside the gate lock. Fields: start time, kind (main checkout, self-run, prepare), branch or scope size, the lock wait in seconds, each gate's command name with seconds and result, the total, and the exit.
- The line holds no file content and no absolute path.
- A write that fails prints one line and does not change the run's result.
- The file is not rotated in this effort. A line is under 1 KB, and a month of runs is about 2,500 lines.

### Order

The reveal ticket and the stack trace ticket both change the shared test setup area, so they do not run at the same time. The computed style measurement waits for the reveal ticket. The gate outcome log is independent and can start first; an early start gives a "before" for the other three.

## Testing Decisions

- A good test here checks what a session can see: a turn's choices appear without a real-time wait, a test that asks for the real timing still gets it, a log line has the fields and a failed write does not fail the run.
- **Reveal default.** The helper's own test plays one turn with the default and one with the real timing, on a fake clock, and checks when the choices release. Prior art: the fake clock helper and the existing reveal tests of the sentence reveal hook.
- **The guard must bite.** The ticket shows the helper test fails when the default is put back.
- **Stack traces.** One test in the setup's own test file checks that an element made in a test carries no recorded stack, and that the switch brings it back.
- **Gate outcome log.** Tests beside the gate runner's tests in the hooks repository: a green run, a red run, a run that waited, and an unwritable log. The mutation list for the runner gains entries for the new lines.
- **Measurements use the loaded method.** A gate is the loaded case, and an alone-file run overstates a timer saving. One arm is one parallel run of the 92 `GameViewer` files (or of the `WorldEditor` files) at the default worker count, with the gate lock held for the whole arm. Each change gets two pairs of arms in one batch, baseline and change, with the order alternated. An arm takes about 4 to 5 minutes. A pair that a peer's gate run overlapped is discarded. The ticket reports wall time, test time and the exit code of each arm.
- No ticket runs the full suite. The close's own test run gives the suite total.
- The fork that measured the mock left its tools untracked in `.scratch/reveal-off/`: the lock holder, the per-file comparison, and the mock as an extra setup file. A ticket may reuse them.

## Out of Scope

- A narrowed rerun for the main checkout. The gate outcome log gives the red rate that decides it.
- Module import, mount cost in `WorldEditor`, and file splits. Ticket 04 found no lever for them.
- Fake timers across the view tests.
- A change to any app default, to the reveal itself, or to test selection.
- A build for computed style. This effort measures it only.

## What the tickets built and found

- **Reveal wait (02).** The helper turns the reveal effects off and sets the action row's open time to zero through a setter in the row's timing module. The game view reads the time through that module. `realRevealTiming` on a render call gives the real timing back; five files use it. Measured saving: 26.6% of `GameViewer` test time (two kept pairs). A stub that counted turn requests now leaves out the model capability check, which the wait used to hide.
- **The crawl.** A wait for narration text on screen does not wait for the crawl once the turn has ended. A read of the live text store does.
- **Stack traces (03).** The setup replaces React's element stack counter, so no stack is recorded. `FORMAMORPH_ELEMENT_STACKS=1` turns the recording on for a run. Measured: 21.7% less `WorldEditor` test time (three kept pairs); no saving measured on `GameViewer` under load. Warnings read the same; only `captureOwnerStack()` returns empty.
- **Computed style (04).** The per-element cache broke no test and has an estimated saving of about 10 s per median green test gate, within noise under load. Two option and file group arms have one kept pair, not two. The user decided not to build it now; it is in the backlog.
- **Gate outcome log (01).** The file is `gate-runs.jsonl` beside the gate lock. Ctrl+C is the one stop the runner catches.
- **Measurement.** Most pairs were discarded: other sessions run tests outside the gate lock, so the lock does not make an arm quiet. Ticket 03 recorded peer CPU per arm to show it.
- **Found, not fixed (02).** For a player with every reveal effect off, the turn snapshot can store a cut-off live narration, because the turn end does not wait for the crawl. Only the TTS default text and the Test Bench fallback read it. It is in the backlog.

## Further Notes

- The note's saving per prepare (about 35 to 80 s for the reveal) came from files run alone. The loaded pair gives about 20 s: `GameViewer` holds 35% of cached test time, times 21%, on a 302 s gate. This effort replaces both with measured numbers for the setting path.
- The loaded pair is one pair. An earlier pair showed the opposite and was discarded, because a peer's gate run overlapped it. `ticket_gates.py --wait` returns without the lock, so a measurement must hold the lock itself.
- With the reveal effects off the game uses its other narration path, the character crawl.
