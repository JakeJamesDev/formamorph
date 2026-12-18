# 03: First Fixture, Landing Marks and Slice Recorder

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: Pattern work after the layeredPerf dev fixture; the recorder is dev-only and records, gating nothing yet.

**What to build:** A developer can measure the Script Chain on a generated many-runs world. This ticket owns the slice recorder and the fixture generator that ticket 04 extends.

- **Fixture:** a generated dev world shaped like Fantasy Futanari (spec, Testing Decisions, first fixture): 17 **Owners** on a blueprint group of 5 Scripts plus a world Script, 21 runs on send and 52 at the landing. It prints run counts, average program size and average evaluation time per run.
- **Slice recorder:** in the Script Chain's loop, dev builds only, so it sees Before, After and During AI Output runs. It records each uninterrupted stretch and reports host-call time apart from run time.
- **Landing marks:** dev-only performance marks bracket each Before the AI and After the AI Script Landing.
- **E2E record:** a Playwright spec, in its own file, plays two turns and records the longest slice, overlapping long tasks, the largest frame gap and the chain and turn wall times. It does not gate yet.

- [x] The fixture's printed counts match the spec (21 and 52 runs, about 100 KB, about 8 ms per run). The probe's second turn printed 21 and 52 runs, 103.1 and 102.9 KB, 8.3 and 8.2 ms; the probe fails if the counts drift.
- [x] The recorder reports slices for a During AI Output run as well as for the landings. `statCodeTurn.slices.test.ts` runs a During AI Output chain and an After chain through `runStatCodeTurn`.
- [x] The recorder and the marks are absent from a production build. `vite build` output holds no `scriptSlices`, `scriptLanding:` or fixture string.
- [x] The Landed section records the red-on-main number: the longest slice on the second turn (the whole chain, about 230–650 ms).

## Landed

Red on main, second turn, headless Chromium on the dev server: the longest slice is the whole chain. After the AI 526 ms (52 runs, one slice), Before the AI 260 ms (21 runs, one slice). Long tasks over the landings: 630 ms and 274 ms; largest frame gaps 617 ms and 267 ms.

**Not verified**
- Host-call time reads 0.0 ms on this fixture, which makes no host call; a unit test covers the split. Fixture 2 (ticket 04) shows it with prompts.
- A slice that crosses a task break the probe has not seen yet (a timer wins the race with the probe message) would read long. The yield seam in ticket 05 calls `sliceRecorder.broke()` for the breaks it makes.
- Two chains that overlap in time (a During AI Output run and an On Call run) share runs and host time. Not seen on this fixture.
- `avgEvalMs` counts a player's wait on a prompting run. Ticket 04 settles whether to split it.

**For you**
- The fixture splits as 2 Before Scripts on 10 Owners plus one Before world Script (21), 3 After Scripts on 17 Owners plus one After world Script (52). Two world Scripts, not one, because one cannot sit in both Timings.
- `fixture=scriptLandingMany` adds 34 filler world stats to reach the program size; they show in the stat panel.
- Replay landings also get `scriptLanding:*` marks, because they go through the same function.
- Run it: `$env:E2E_PERF = '1'; npx playwright test e2e/perf/script-landing-chain.spec.ts --project=desktop`.
