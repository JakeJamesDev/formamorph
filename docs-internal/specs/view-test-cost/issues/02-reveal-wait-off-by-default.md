# 02: Reveal Wait Off By Default

Status: ready-for-agent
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

- [ ] The `## Landed` section has the two pairs: wall time, test time and exit code per arm, and the saving in percent of `GameViewer` test time.
- [ ] The saving is 10% or more, or no default changed and the spec session has the numbers.
- [ ] The helper's own test plays one turn with the default and one with the real timing on a fake clock, and checks when the choices release in each.
- [ ] That test fails when the old default is put back. The `## Landed` section says how this was shown.
- [ ] The `## Landed` section lists each file that keeps the real timing, with one reason per file.
- [ ] Three or more runs of the 92 files with the new default each exit 0. The `## Landed` section names each test that failed on the way and what was decided for it.
- [ ] No test file sets the action row's time or the reveal settings itself; each goes through the helper.
- [ ] The `## Landed` section says whether a wait for narration text waits for the character crawl, with the evidence.
- [ ] The test README describes the default and the option.
