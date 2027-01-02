# 05: Show Server Times in the Slow List

Status: done
Blocked by: 04 — Send Work and Fetch Results
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it adds a source to a list that exists and has tests.
Spec: `docs-internal/specs/server-test-timing/spec.md` (US 11, 12, 18, 24, 27, 28, "Results")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

`--slow` gives one list for both machines. It fetches the server's results first. For each file it uses the newest settled solo run from either machine. A file without one uses what the list uses today.

This ticket owns the count of files that the list would show from server times. The tile in ticket 06 uses the same count.

Tickets 03 and 04 built what this ticket reads. Their `## Landed` sections have the details:

- `~/.claude/hooks/timing_send.py` fetches first and then sends. The server's half ends cleanly after the fetch, so `--slow` can fetch without a send.
- The fetched copies are in each repo's shared git folder: `test-timing-server-pc.json` (the server's record) and `test-timing-server-pc.worker.json` (`fetched`, `timed`, `failed`, `setup`). Only `timing_send.py` writes them.
- A retry is the `after` of a list entry, and each send keeps it. This ticket asks for one through the send. An edit of the server's list by hand can be lost to a send that runs at the same time.
- The count for ticket 06 is made on the server, from the server's record and the list. The main PC's record is not there. Right after a send it equals the count of `--slow`.

## Acceptance criteria

- [x] A server line says `server` and is compared with the server's limits.
- [x] A timed test file changes and one of its tests becomes slow. The list then shows that test, also when the main PC has an older, faster time.
- [x] A test with a recorded reason on the main PC is not listed from its server time.
- [x] The summary counts the files of each source, gives the age of the server copy, and counts the files that failed on the server.
- [x] An option lists the failed files with the end of their output. A session can ask for one of them to be tried again. The request survives the next send.
- [x] A repo whose setup failed on the server is named with its reason, because none of its files run.
- [x] With the server unreachable, the list prints from the last copy and says how old it is.
- [x] With no server record, the list is the same as today.
- [x] A file that is no longer in the repo is in neither the list nor the counts. The server's record holds three such files now, the planted tests of ticket 02 (`zzPlanted`, `zzCores`, `ZzPlantedTest`).

For you: nothing.

## Landed

`~/.claude` commit `a7b9311`, not pushed. Deployed to server-pc with `--send` on 2026-12-28. The service stayed Off.

**Proof per criterion** (tests are in `test_timing_merged.py`; "live" is the real repos and server-pc)

1. A server line says `server` and takes a changed server limit. The main PC line keeps its own.
2. The newer settled run of either machine wins. An older, faster main PC time does not hide a slower server time. A `not settled` server run counts as none.
3. A test with a reason in the main PC record is not listed from its server time.
4. The summary gave `187 solo, 1 server, 2,561 suite` live, with the copy's age and the failed count.
5. `--failed` prints the last 10 output lines (`--lines N`). `<test file> --retry` sends and sets `after`. A later send keeps it until a newer outcome exists.
6. The list and `--failed` name the repo and the reason.
7. A send address that does not answer gives one line, and the copy stays. A hung fetch ends after its limit (60 s).
8. A copy with no data leaves the output unchanged. The old `test_timing_slow.py` tests pass.
9. Live: the server record holds `zzPlanted`, `zzCores` and `ZzPlantedTest`. None is in the list or a count.

**The count, live:** `server_over` on server-pc gave 8 (0.03 s). `--slow` gave 0, 8 and 0 for formamorph, FormamorphServer and StandAndFight.

**Tests:** `test_timing_merged.py` 19 tests, 11.6 s, stamped. Its miss "over 10 s alone" has its cause named. Eight affected modules ran 214 tests in 294 s, with one failure in `test_timing_send.py` (my session-limit bug). After the fix, `send`, `merged` and `list` ran 47 tests in 57 s, green. Mutations that bite: merged 30 of 30, send 52 of 52, slow 35 of 35, server 19 of 19.

**For later tickets**

- **06:** call `timing_slow.server_over(ROOT, time_test.expectation)` in the worker and write the number to `status.json`. This ticket did not add it to the status. Cache it until `list.json` or a record changes.
- The list now has `mine`: the main PC expectations and measure dates of each repo. A finished file has no list entry, so the count needs them.
- **07:** ask for a second run with `python ~/.claude/hooks/time_test.py <test file> --retry`. Each call is one send. The file stays in its natural group, so a file outside `calibration` waits for approved limits.

