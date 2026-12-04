# 02: Reveal Wait Off By Default

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: Timing. A test that relied on the delay fails only in some loaded runs, so one green gate does not show a miss. The change reaches all 92 `GameViewer` test files through one helper.

## What to build

A `GameViewer` test plays a turn without the real-time wait at the turn end, by default. Today a turn holds its choices until the narration's reveal has drained and the action row has opened, both on the real clock, even when the stubbed model answers at once.

Work in this order.

1. **Measure first.** Use the loaded method in the spec's Testing Decisions: one parallel run of the 92 `GameViewer` files under the gate lock, two pairs, order alternated. Arm A is today's setup. Arm B is the shared helper with the narration reveal effects off and the action row's open time at zero.
2. **Apply the stop rule (Q4).** If arm B saves under 10% of `GameViewer` test time, change no default. Report the numbers to the spec session and stop.
3. **List the files that keep the real timing.** These are the test files whose subject is the reveal, its pacing, or the order of the turn end. Each one asks the helper for the real timing by name.
4. **Find the tests that relied on the delay.** Run the 92 files at least three times with the new default. Read each failure and each exit code: a run can exit 1 with every test passed. Per test, decide: it needs the real timing (it joins the list), or it relied on the delay by accident (its wait becomes explicit). Never weaken a test.
5. **Change the default** in the shared helper, with an option for the real timing.

Decisions the spec already made:

- The default uses the settings a player can choose. No app default changes and no setting is added (Q1).
- The action row's open time is one constant in its own module. Choose how the helper sets it: a setter in that module, or one mock in the helper. No test file sets it itself.
- With the effects off the game shows narration through the character crawl. The turn end does not wait for it. Check whether a test's wait for narration text does, and report what you find.

The tools from the first measurement are untracked in the main checkout's `.scratch/reveal-off/`: the lock holder, the per-file comparison, and a mock that skips the wait. The mock is the path Q1 rejects; use it only as the upper limit to compare with.

The test README gains the default, the option for the real timing, and the reason.

## Acceptance criteria

- [x] The `## Landed` section has the two pairs: wall time, test time and exit code per arm, and the saving in percent of `GameViewer` test time. See Measurements.
- [x] The saving is 10% or more, or no default changed and the spec session has the numbers. Arm B 29.9% (the clean pair); final default 26.0% and 27.1%.
- [x] The helper's own test plays one turn with the default and one with the real timing on a fake clock, and checks when the choices release in each. `GameViewer.turnEndTiming.test.tsx`: default releases at 0 ms; real timing settles at ≥ 250 ms and releases 220 ms later.
- [x] That test fails when the old default is put back. The `## Landed` section says how this was shown. Seven mutations, each red; see The guard.
- [x] The `## Landed` section lists each file that keeps the real timing, with one reason per file. Five files; see Real timing.
- [x] Three or more runs of the 92 files with the new default each exit 0. The `## Landed` section names each test that failed on the way and what was decided for it. Six runs exit 0; see Runs.
- [x] No test file sets the action row's time or the reveal settings itself; each goes through the helper. Grep: only `src/test/gameViewer.tsx` sets either among the game view tests.
- [x] The `## Landed` section says whether a wait for narration text waits for the character crawl, with the evidence. See The crawl.
- [x] The test README describes the default and the option. `src/test/README.md`, The game view's turn end.

## Landed

### Measurements

One arm is one parallel run of the 92 `GameViewer` files at the default worker count, under the gate lock. Test time is the sum of test durations. The saving is over the files green in both arms (Q5). Arm A is the app's timing; arm B is the helper default.

**Arm B as written** (before the list):

| Pair | Arm A: wall, test, exit | Arm B: wall, test, exit | Saving | Kept |
|---|---|---|---|---|
| 1 (A first) | 314 s, 2,584 s, 0 | 222 s, 2,192 s, 1 | 15.2% | ❌ a FormamorphServer prepare ran its tests during arm A |
| 2 (B first) | 255 s, 2,187 s, 0 | 170 s, 1,545 s, 1 | 29.9% | ✅ |

Arm B failed 3 tests in each run, in 2 files (2.6% and 3.1% of arm A's test time, under the 10% of Q5). They are below.

**The final default** (with the list):

| Pair | Arm A: wall, test, exit | Arm B: wall, test, exit | Saving | Kept |
|---|---|---|---|---|
| a3/c1 (A first) | 284 s, 2,383 s, 1 | 218 s, 1,662 s, 0 | 30.5% | ❌ a server `npm test` ran during arm B |
| c2/a4 (B first) | 218 s, 1,839 s, 1 | 269 s, 3,062 s, 0 | -66.5% | ❌ two server suites ran at once during arm B |
| c5/a5 (B first) | 280 s, 2,078 s, 0 | 244 s, 2,351 s, 0 | -13.2% | ❌ two client test runs of other sessions during arm B |
| a6/c6 (A first) | 265 s, 2,026 s, 0 | 178 s, 1,608 s, 0 | 20.6% | ❌ a server `npm test` ran during arm A |
| a7/c9 (A first) | 232 s, 2,000 s, 0 | 170 s, 1,479 s, 0 | **26.0%** | ✅ |
| c10/a8 (B first) | 284 s, 2,329 s, 0 | 181 s, 1,697 s, 0 | **27.1%** | ✅ |

- The mean of the two kept pairs is **26.6%**, so Q4 and Q7 pass. The overlaps come from the other sessions' transcripts: test commands run outside the gate lock while an arm ran.
- Arm A of a3/c1 and c2/a4 exits 1 by design: the new helper test ran in arm A too and failed there, which shows the guard. From a5 on, arm A leaves that file out.
- The arm B saving (one kept pair) is not less than the final default's, because the final default gives the real timing back to five files.

### Real timing

Each asks for `realRevealTiming` on its render call (Q8).

| File | Tests | Reason |
|---|---|---|
| `GameViewer.choicesHold` | All | The subject is the order of the turn end: when the choices and the input box release. |
| `GameViewer.steadyNarration` | The three mid-reveal tests | They read the live narration node while the fade reveal still runs. |
| `GameViewer.outputScripts` | "shows the rewrite in the reveal…" | It reads the reveal's live text at the turn end. |
| `GameViewer.scriptPrompts` | "keeps none of a stopped reply's images (Q4)" | An output image shows once the fade reveal has released its sentence. The crawl holds the last sentence back as still typing. |
| `GameViewer.multiHopMoves` | "…when Go is clicked before the turn finishes" | It clicks Go while the turn still reveals. With no reveal that window is a few renders long. |

### Runs and the tests that failed on the way

- **Runs of the final default:** c5, c6, c7, c8 (5 workers, a quieter timing), c9 and c10. Each exits 0, as does each run's second command: `usePresence.sceneTurns` (the 93rd file, Q9) and the helper test. Before the `tellNarrator` fix, c1 to c3 exit 0 and c4 exits 1.
- **`outputScripts` "shows the rewrite in the reveal…"** (arm B, every run) read the live text before the crawl ended. It joins the list.
- **`outputScripts` "leaves the narration as the model wrote it…"** (every run) read the same text but is about the narration, not the reveal. It relied on the delay by accident: it now waits for the text.
- **`scriptPrompts` "keeps none of a stopped reply's images (Q4)"** (every run): it joins the list.
- **`tellNarrator` "keeps the listed actions applied and reopens the list…"** (c4 only) counted the model capability check, a request with no turn behind it. It runs 1.2 s after mount, and the wait used to hide it. It relied on the delay by accident: the stub now answers that check apart from the turn's requests (`isCapabilityCheck` in `src/test/aiTextFixtures.ts`).
- The review found the same counting gap in `lateLanding` (`narrations`), `stoppedTurnList` (`requests`), `turnRead` (`calls`) and `rerollStop` (`calls.narration`), with no failure seen. They take the same stub fix.

### The crawl

A wait for narration text **on screen** does not wait for the crawl once the turn has ended. A read of the **live text store** does.

- Evidence: a probe in the default test of `GameViewer.turnEndTiming.test.tsx`. At the turn end on the fake clock (0 ms), the live store held `""`, `isRevealingNarration` was false, and the page showed the whole narration. The finished turn renders its stored text, not the crawl's.
- `outputScripts` "leaves the narration as the model wrote it…" read the store at the turn end and failed in every arm B run.

### The guard

`.scratch/reveal-off/mut.py` (untracked) put each mutation in, ran the helper test, and restored the source. Each mutation turned the expected test red.

| Mutation | Red test |
|---|---|
| The old default back (`realRevealTiming = true`) | waits on no clock by default |
| The row time never set to 0 | waits on no clock by default |
| The effects never turned off | waits on no clock by default |
| No reset after a test | leaves the app's own timing behind it |
| The option ignored | waits for the reveal, then for the action row… |
| The game view reads the constant, not the seam | waits on no clock by default |
| The game view skips the drain | waits for the reveal, then for the action row… |

Arms a3 and a4 show the same thing on the full run: with the old default the helper test fails.

### Not verified

All criteria are verified. After the review, the stub fix in five files and the helper test's synchronous clock steps ran per file, not in a full run of the 92.

### For you

- **A saved page can hold a cut-off live narration** for a player with every reveal effect off. The turn snapshot stores `gameplayText` (`GameplayContext.tsx:498`) when the turn commits, and the turn end no longer waits for the crawl. Only the TTS default text and the Test Bench fallback read it. This existed before this ticket; the new default only makes the tests run that path.
