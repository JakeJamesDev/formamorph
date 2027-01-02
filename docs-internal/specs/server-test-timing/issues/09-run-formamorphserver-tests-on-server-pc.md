# 09: Run FormamorphServer Tests on server-pc

Status: done
Blocked by: 02 — Time One File on server-pc
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a run of the suite shows if it works.
Spec: `docs-internal/specs/server-test-timing/spec.md` ("Build order" step 2, US 21)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

FormamorphServer installs on server-pc, and its test files can be timed there. Nobody has run them on that machine yet.

Its setup steps become a row in the table that ticket 02 made (`SETUP_STEPS` in `timing_repos.py`), and its clone goes beside the other two. The tests run against test data only. No `.env*` file, key or production address goes to the server.

If a test file needs a change in FormamorphServer, send the spec session the list and wait. If the repo cannot run there, it leaves this effort: say why, and the user is told.

## Acceptance criteria

- [x] The clone installs on server-pc, with every native package it needs.
- [x] The full suite has run there once. Each file that fails there and passes on the main PC is named with its cause.
- [x] One file of each of its three kinds is timed and stored in the server's record.
- [x] No test process is alive after a file ends.
- [x] The spec's time estimate for this repo is replaced by a measured one.

For you: nothing, unless the repo cannot run there.

## Landed

`~/.claude` commit `d090f3d`, not pushed. Deployed to `/srv/test-timing` on server-pc (`hooks/timing_repos.py`, `repos/FormamorphServer` at `9de7568`). Verified 2026-12-28.

**Proof per criterion**

1. `timing_setup.py repos/FormamorphServer`: 397 packages in 16 s. `better-sqlite3`, `sharp`, `onnxruntime-node` and `@huggingface/transformers` load.
2. One full `npm test`: 51 s wall, 226 of 227 files and 6,239 of 6,243 tests passed. The one failing file:
   - `tests/hostedAiDrain.test.js`, 4 of 4 tests. It passes on the main PC (4 of 4).
   - Cause: its 2 MB reply does not fill the player socket on Linux. With no reader, loopback takes 2.62 MB on server-pc and 0.33 MB on the main PC. The proxy finishes the call, so the row is `ok`, not `open`.
   - A temporary copy with an 8 MB reply passed 4 of 4 on server-pc. FormamorphServer is unchanged.
3. Stored in `test-timing-server-pc.json`: `authorPayload` (logic, 4 ms), `accountStatus` (server, 90 ms), `summaryScript` (script, 1,524 ms).
4. 23 files timed under a subreaper: no process was left after any of them. None was left after the full suite.
5. Wall time per command, 3 kind files plus a random sample of 20, repeats included: mean 6.9 s, median 1.0 s, longest 119.8 s (`tests/watermark.test.js`). Without that file the mean is 1.8 s.

`test_timing_server` and `test_time_test`: 116 tests, 51 s, passed. No test was added for the one data row.

**Estimate for the spec**

227 files at the 6.9 s mean is about 26 minutes. The sample holds one slow image file, so the mean is uncertain.
