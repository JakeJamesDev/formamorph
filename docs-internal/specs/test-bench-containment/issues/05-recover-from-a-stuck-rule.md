# 05: Recover From A Stuck Rule

Status: ready-for-agent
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

- [ ] Worker client tests: the timeout rejects after silence, progress restarts the timer, the worker is terminated and the next call builds a new one, and a call without the option is unchanged.
- [ ] A runner test with a FakeWorker that hangs on rule X gives every other finding and a timed-out finding for X.
- [ ] A runner test with two hanging rules skips both and shows both timed-out findings. A test with six gives the failed state.
- [ ] A runner test with a hang in the `received` or `bytes` phase gives the failed state and skips no rule.
- [ ] Rule X stays skipped on the next edit, and Check Again runs it again.
- [ ] A runner test with a worker that hangs silently shows the timeout frees single flight: the next edit and Check Again both start a new pass.
- [ ] The restarted worker gets the full world.
- [ ] Browser check: a progress message posted before a busy loop reaches the page during the loop. Record how in the Landed section.
- [ ] The heartbeat measurement and the chosen number are in the Landed section.
- [ ] A changelog fragment names the change: a stuck check is stopped and named, and the other checks still show.

For you: open a world that used to hang the Bench and confirm the Issues list shows the timed-out check within a few seconds and the CPU settles.
