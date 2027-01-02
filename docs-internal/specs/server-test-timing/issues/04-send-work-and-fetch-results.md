# 04: Send Work and Fetch Results

Status: done
Blocked by: 03 — Time Files While the Server Is Quiet
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, for a named risk: it changes the landing hooks.
Spec: `docs-internal/specs/server-test-timing/spec.md` (D4 to D8, "Sending work and fetching results", "The order")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

One new action of the timing command, run on the main PC, keeps the server supplied. It sends each repo's main branch, the timing scripts, the recorded expectations and the ordered list. It then fetches each repo's server record, the blob ids and the failure list.

It runs by itself after a landing on the main checkout, detached, so the landing does not wait. A session can also run it by hand.

The worker reads the list in the format that the docstring of `~/.claude/hooks/timing_worker.py` gives. This ticket brings each commit into the clone first and writes the list last. It fills in the folder's kind for a file without an expectation.

It handles the repos that have setup steps on the server. FormamorphServer joins with ticket 09's row, without a change here.

Ticket 03 built what this ticket feeds. Its `## Landed` has the details:

- The worker never fetches. It moves the clone's `main` to the commit that the list names, so the commit arrives under another ref.
- The first group is named exactly `calibration`. The worker holds back every other name for a repo without server limits.
- An entry's `after` asks for another run. A new send keeps it until the server has a newer result or failure.
- The scripts come from the last commit of `~/.claude`, not from its working files. A changed script restarts the worker between two files.
- `/opt/gate-lane/gate_lane.py` is the gate lane's own copy. A send does not touch it.
- The service is on the server with its Off flag set. It stays off in this ticket, except for a proof on a temporary root.

## Acceptance criteria

- [x] After one send, the server has each repo at the commit of local main, also when that commit is not pushed.
- [x] Uncommitted work, untracked files and `.env*` files are not on the server after a send.
- [x] The list has the five groups in the order of the spec. A file with a settled server run of its present content is left out.
- [x] A test file that changed or is new enters the last group. A deleted or renamed file leaves the list. A change to product code alone adds nothing.
- [x] The server's clone changes its commit only between two files.
- [x] A send that arrives while a file runs does not make that file fail. No job starts with a mix of old and new scripts.
- [x] The kind, amount, wait and single-test reasons of the main PC's record reach the server. Its times and baselines do not.
- [x] The main PC's record is byte-equal before and after a fetch. The server's copy sits beside it under the server's name.
- [x] A server miss appears in no gate note and in no session's open-miss count.
- [x] A landing works with the server unreachable, waits for nothing, and says so in one line.
- [x] A landing on the main checkout starts one send. A landing in another worktree starts none.

For you: nothing.

## Landed

`~/.claude` commit `d0999b8`, not pushed. Deployed to server-pc on 2026-12-28 while no run held the claim: `/etc/systemd/system/test-timing.service` by hand, the scripts through the first real send. The service is active and its status says `off`; the Off flag stayed. `/opt/gate-lane/gate_lane.py` is untouched.

By hand: `python ~/.claude/hooks/time_test.py --send`. Two real sends by hand took 4.3 s and 3.2 s. The first list has 121 calibration, 327 likely-slow, 311 untimed, 2,380 rest and 0 keep-up files.

**Proof per criterion** ("live" is on server-pc; the rest are tests on the main PC)

1. Live: after one send, `refs/timing/main` in each clone was the commit of local main. formamorph and StandAndFight were ahead of GitHub. The checkout itself moves when the worker runs.
2. Tests with an uncommitted edit, an untracked file and an ignored `.env.local`: none arrived. Live: no `.env.local` in any clone. **One exception to the literal text:** formamorph tracks a `.env` and a `.env.example` in its public repo (three API addresses), so they travel with the commit. The clone had them before this ticket.
3. `test_timing_list.py`: the group order, the order in each group, and a finished file that is left out.
4. The same file: changed, new, renamed and deleted test files, and a change to product code alone.
5. Live on a temporary root with the real unit: a send arrived while a file ran. The checkout stayed on the old commit until the file ended, then moved. Also a test with the real worker.
6. The same live run: the file ended with a time, and the worker process stayed the same until then. 14 processes loaded scripts, and none had a mix of two sets. The send used under 0.1 s of CPU on the server, so it cut nothing.
7. A test with the real worker: kind, amount, wait and a single-test reason are in the server's record. A marked time from the main PC is not.
8. Live: the main PC's three records had the same sha1 before and after a send. The copy is `.git/test-timing-server-pc.json`.
9. A test with a miss in the fetched copy: no gate note names it, and the open-miss count does not change.
10. Tests with a landing whose send hangs: the landing ended while the send still ran. Live: a send to an address that does not answer ended after 3.1 s with one line, `server-pc did not answer: …`. **That line is in the send's log**, `~/.claude/hooks/timing-state/send.log`, because the landing waits for nothing. The landing itself prints a line only when the send cannot start.
11. Tests: one landing on the main checkout starts one send, also when the landing completes at the exit. A landing on a feature worktree starts none, and neither does a refused one. No real landing has happened since the code exists. The same code path, called for the real checkout, returned after 21 ms and its send arrived.

**Tests:** `test_timing_list.py` 11 tests, 4.2 s. `test_timing_send.py` 17 tests, 31.9 s. Both are stamped. One worker test was over its 10 s limit at first; it timed a third file that proved nothing more, and now it does not. `test_timing_send.py` keeps an open miss, "over 10 s alone", with its cause named: its 17 tests start real git processes, and no single test is over its limit. The 14 other affected suites are green, among them `test_gate_lane.py` (45 tests, 245 s), `test_prepare.py` (127, 572 s), `test_landing.py` (76, 577 s) and `test_timing_worker.py` (37, 159 s); five suites ran at a time. Mutations that bite: `verify_timing_send.py` 52 of 52 (85 s), `verify_timing_worker.py` 58 of 58 (209 s), and `verify_landing.py` 102 of 102 (654 s, six of them new).

**For later tickets**

- Fetched copies, in each repo's shared git folder on the main PC: `test-timing-server-pc.json` is the server's record in the shape of the main PC's. `test-timing-server-pc.worker.json` is `{"fetched", "timed", "failed", "setup"}` with the worker's rows and their blob ids. Only a send writes them.
- The copies are as old as the last send. A tile or list that needs fresh numbers can run `--send` first.
- The group names are `calibration`, `likely-slow`, `untimed`, `rest` and `keep-up`. The list's `first` is the time of the first list. A file added after it is new and goes to `keep-up`.
- To ask for another run, write `after` on the file's entry in the server's `list.json`. Each send keeps it in its group until a newer result or failure exists. A send that runs at the same time can overwrite a hand-made edit.
- Every group but `calibration` waits for approved server limits, so 3,018 of the 3,139 files wait for them.
- "Finished" comes from the worker's `timed.json` and `failed.json`. The runs that tickets 02 and 09 did by hand have no row there, so the worker times those files again.
- New scripts wait in `hooks.next` until the worker ends between two files. The unit's `ExecStartPre` swaps the folder.
- Direct commits on main start no send. The next landing or a send by hand brings them.
- The clones run no git cleanup, so `refs/timing/main` adds small objects over time. Nothing needs that now.
