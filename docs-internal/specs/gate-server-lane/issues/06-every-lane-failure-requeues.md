# 06: Re-queue the Run on Every Server-Lane Failure

Status: done
Base: c9b4c338990aeb8deae6719ba490398449e436cb
Source: close review 2026-12-15: `run_locked` catches only `LaneFailure`; a file that vanishes before `tar.add`, or a malformed `X` or `C` payload, ends the run with a traceback instead of re-queueing it (Q6).
Blocked by: None
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: medium
Model rationale: medium; the re-queue path exists (ticket 02), and this widens what reaches it.

## What to build

Every failure on the server path that is not a gate's own exit code re-queues the run locally at its original position, records `outage`, and stays local (Q6, Q18). The run never ends with a traceback from the lane. Built in `~/.claude` as a plain session (spec Q16).

- [x] An untracked file removed between listing and archiving → the run re-queues and ends green locally.
- [x] A malformed claim or exit payload from the fake server → the run re-queues, and the log line has `outage`.
- [x] A gate's red exit code still reports red with no retry (Q8).

For you: none beyond the tests; the failures are not reproducible on demand live.

## Landed

- Commit `2140ec4` in `~/.claude`. No server-side file changed, so nothing was deployed.
- A claim failure now logs `outage` too, including an unreachable server. The Off flag still logs none (Q19).
- Tests: `test_gate_lane` 35 green (189 s), run with ticket 05's uncommitted `gate_lane.py`. 12 lane mutations killed (78 s).

For you: none beyond the tests; the failures are not reproducible on demand live.
