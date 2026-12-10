# 05: Recover From A Stuck Rule

Status: ready-for-human
Blocked by: 03, 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: concurrency across the worker boundary (timeouts, restarts, the world mirror reset) and a measured calibration the gates cannot judge.

## What to build

When one rule hangs, the author sees every other finding within seconds, plus a finding that names the check that timed out. The CPU drops back once the stuck check is stopped.

- **Worker client timeout (Q2).** An optional per-request timeout in the shared worker client. Any message for that request (progress or reply) restarts its timer. On expiry the client terminates the worker, drops the instance, and rejects every pending request with a distinct timeout error that carries the last progress value. Calls without the option behave as today.
- **Phase progress.** The Bench worker reports `received` on arrival, `rule:<id>` before each rule, and `bytes` before the byte count.
- **Heartbeat (Q6).** Measure the slowest single rule on a synthetic world with a lot of text at the publish size limit, on the slowest shipped target, and set the heartbeat with a wide margin. Record the measurement and the chosen number in the Landed section. First confirm in a browser that a progress message arrives while the worker is busy; the spec measured this in Node only.
- **Timeout in a rule phase (Q5, Q9).** The runner records that rule as skipped for this world's session, restarts the worker, resets the world patcher so the next request carries the full world, and reruns with the skip set from ticket 03. It repeats while each timeout names a new rule, up to 5 reruns, then fails the whole pass through ticket 04's failed state.
- **Timeout in any other phase:** a whole-pass failure.
- **Check Again** clears the session's skip set and reruns. Ticket 04's `retry()` is the place.
- **Release single flight.** Ticket 04's runner holds single flight until the in-flight pass settles, and `retry()` does nothing meanwhile. A worker that hangs with no `error` event holds it forever today, so the timeout must settle that pass and free the slot.

## Acceptance criteria

- [x] Worker client tests: the timeout rejects after silence, progress restarts the timer, the worker is terminated and the next call builds a new one, and a call without the option is unchanged. (`createWorkerClient.test.ts`, "createWorkerClient timeout"; removing the progress re-arm or the settle-time `clearTimeout` turns tests red.)
- [x] A runner test with a FakeWorker that hangs on rule X gives every other finding and a timed-out finding for X. (`useBenchPass.stuck.test.tsx`, "gives every other finding…": equal to the real pass with X skipped.)
- [x] A runner test with two hanging rules skips both and shows both timed-out findings. A test with six gives the failed state. (Same file; the six-rule test also shows the next edit skips all six. Removing the rerun cap turns it red.)
- [x] A runner test with a hang in the `received` or `bytes` phase gives the failed state and skips no rule. (Same file, `it.each` over both phases.)
- [x] Rule X stays skipped on the next edit, and Check Again runs it again. (Same file; removing `stuck.delete` in `retry()` turns it red. UI: `TestBench.test.tsx`, "the failure row".)
- [x] A runner test with a worker that hangs silently shows the timeout frees single flight: the next edit and Check Again both start a new pass. (Same file, "frees single flight…".)
- [x] The restarted worker gets the full world. (Same file; removing `patcher.reset()` turns it red.)
- [x] Browser check: a progress message posted before a busy loop reaches the page during the loop. Record how in the Landed section.
- [x] The heartbeat measurement and the chosen number are in the Landed section.
- [x] A changelog fragment names the change: a stuck check is stopped and named, and the other checks still show. (`docs-internal/changelog.d/test-bench-containment-05.md`.)

For you: open a world that used to hang the Bench and confirm the Issues list shows the timed-out check within a few seconds and the CPU settles.

## Landed

**Browser check.** Desktop Chromium 156 (the app's Browser pane). A Blob worker posted a progress message, then busy-looped for 2 s. The message reached the page at 3 ms, during the loop, and a 250 ms main-thread interval kept firing on time through the loop.

**Heartbeat: 20 s** (`BENCH_HEARTBEAT_MS`).
- Synthetic world: Emberwatch without images, each text field of 40+ characters repeated until the world held 106 MB of text. The real Bench worker ran it in the dev build.
- Slowest single phase: `placeholder-slot-miss`, 2.47 s. Arrival of the 107 MB patch: 269 ms. Whole pass: 9.3 s.
- 2.47 s × 4 for Android and low-end devices = 9.9 s, then ×2 margin = 20 s.
- A second shape, 10 remapped copies at 107 MB, peaked at 0.74 s (`trait-group-min-unreachable`).

**End to end in the app.** Emberwatch with every record list copied 12× into the same groups makes the trait rules super-linear: `trait-group-min-unreachable` went 13 ms → 4.2 s from 1× to 8×. Opened in the World Editor, the runner skipped one rule per ~21 s, failed the pass at the sixth (129 s), and the next edit skipped all six. That pass hit four more slow trait rules and finished at 242 s with "10 checks didn't finish" and Check Again on the row. Every stopped worker was terminated.

**Not verified**
- The live click on the row's Check Again: the page reload that ended the check cut off its result. The hook and UI tests cover it.

**For you**
- Open a world that used to hang the Bench and confirm the Issues list shows the timed-out check and the CPU settles. With a 20 s heartbeat, one stuck check shows after about 20 s, not a few seconds; six take about 2 minutes.
- Measure the slowest rule on an Android device with a publish-size world, to confirm 20 s covers it.
- The failure row's Check Again placement: `.scratch/test-bench-containment-05/frames/timed-out-row-dark.jpg` and `.scratch/test-bench-containment-05/frames/timed-out-row-light.jpg`. Two buttons squeeze the headline into a narrow column in the popover. The row's button has no icon; the failed-state Check Again has the refresh icon.
- A row Check Again clicked while a pass that skips rules is running takes effect when that pass ends, so the reply can take up to one more heartbeat.
- `spec.md`'s "Heartbeat value" bullet still says "the largest bundled world"; Q6's amendment and this ticket used a synthetic publish-limit world.
- Several trait rules grow faster than linear with traits per group (`trait-group-min-unreachable`, `trait-group-defaults-below-min`, `trait-requirement-*`, `trait-gate-reads-own-stat`, `trait-default-gated`). A world with large trait groups now gets timed-out rows instead of a hang. Making those rules faster is a follow-up.
