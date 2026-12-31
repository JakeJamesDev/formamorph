# 03: Run the Check on server-pc

Status: done
Blocked by: 02 — Report and Log a Check
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because of concurrency: a second lane runs beside the gate lane from the same script. A shared path or a wrong claim can spoil another session's gate run without an error.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q11, Q12, Q13, "Server", "Time limit", "Stop Gate for the First Ticket")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The check runs on server-pc by default, in its own queue, while gate runs go on beside it.

- It uses the gate lane's script and transport under its own root folder, so nothing on the server is shared with a gate run except the Off switch.
- Low CPU priority and 4 workers (Q13).
- Test timing pauses for a check as it does for a gate run.
- "Out of time" lists only lines that the command meant to check. Today it also lists test and doc lines, because the command never says which lines it will check. This needs a small change in Formamorph's `scripts/mutationCheck.mjs` and its test, and one in the runner (spec, "Two parts"). Commit the Formamorph part on its main checkout as one commit, with only those script files, after its gates pass.
- Deploy only while no run holds the claim. The gate lane must work the same before and after.

## Acceptance criteria

- [x] In the tests, a gate run and a check of the same ticket branch hold their claims at the same time. Each tests its own tree, and neither removes the other's worktree or install. *Verified by test `a_gate_run_and_a_check_of_one_ticket_hold_their_claims_at_once_and_keep_their_own_trees`. It also lands the ticket and checks that the sweep of one lane leaves the other alone.*
- [x] A second check waits for the first. After 5 minutes it prints "not run: queue", logs it and exits 0. *Verified by test `checks_wait_in_arrival_order_and_one_gives_up_at_its_limit` with a 1 s limit. No run waited the real 5 minutes.*
- [x] The queue, the checkout and the install do not count toward the 10 minutes. *Verified by test `the_queue_the_checkout_and_the_install_do_not_count_toward_the_limit`: over 3 s in the queue and a 4 s install, with a 3 s limit.*
- [x] At the limit, and when the session is killed, the command on the server ends and the claim is free. *Verified by two tests, and on server-pc: no process and a free claim 4 s after the limit, and at the first look (0.5 s) after a kill.*
- [x] The gate lane's Off switch stops a new check, and "not run" names it. So does an unreachable server. The check never moves to the main PC by itself. *Verified by test `the_gate_lanes_off_switch_or_a_dead_server_is_not_run_and_never_runs_here`.*
- [x] Test timing does not start a file while a check runs, and it stops the file it is timing when a check starts. *Verified by test `test_a_mutation_check` of the timing worker, and on server-pc: the log says `cut (gate)`, and timing resumed after the check.*
- [x] Results print while the check runs, and a stopped run keeps them. *Verified by the kill test and the real runs. Each missed fault prints as it arrives. Every result goes to the log file at once.*
- [x] A stopped run lists no test, doc or other unchecked line as "out of time". *Verified by the limit test, a new test in `scripts/mutationCheck.test.mjs`, and the real run (48 lines out of time, all source lines).*
- [x] One real check of e31f35b8a on server-pc reaches the 10-minute limit. It keeps its results, no process of it stays on the server, and the claim is free. If it finishes in time, the Landed section says so and a shorter limit proves the same. *Verified: it stopped at 600 s with 111 lines checked and 31 findings. See Landed.*
- [x] The gate lane's own tests pass with no change to their assertions. *Verified: 48 tests, 80 s on 5 workers (370 s summed). `test_gate_lane.py` and `test_gate_lane_stall.py` did not change.*
- [x] One real check runs on server-pc beside a real gate run. The Landed section has both times, and the gate run is under 10% slower than a gate run of the same tree alone. It names any finding that differs from a run alone. *Verified: 8.3% slower by median. See Landed.*
- [x] The server notes describe the new root, its queue and how to deploy it. *Verified: section "Mutation-check lane" in `~/.claude/notes/server-pc.md`.*

For you: nothing.

## Landed

Neither commit is pushed.

- `a253ab5` in `~/.claude`: the lane, the runner, the timing check, their tests and the server notes.
- `45adcb5d7` in Formamorph: the command names the lines it will check. Its gates took 78.7 s.

`python ~/.claude/hooks/mutation_check.py [--files <paths>]` now runs on the host of the config's `remoteLane`. `--local` runs it on the PC.

- The lane is a third word for the gate lane's script: `gate_lane.py serve <repo> <branch> mutation-lane`. Its root is `/srv/mutation-lane`.
- The script and the timing scripts were deployed on 2026-12-29 while no run held a claim. Eight real gate runs then ran in the gate lane as before.
- Findings keep the line text from the start of the run, so an edit during the run cannot change them. This also applies to `--local`.
- New "not run" causes: `queue`, `gate lane switched off`, `server unreachable`, `server setup failed`, `no server lane`. A connection that breaks during a run stops it early as `lost the server` and keeps its results.

### CPU priority

`nice` has no effect between two ssh sessions, because each session has its own cgroup. The lane sets `CPUWeight=1` on its own session instead.

| 24 busy loops beside 24 plain ones | Share of the CPU |
|---|---|
| `nice 19` | 48% |
| `CPUWeight=1` | 5% |

Ticket 01 used `nice 10`, so its checks ran at normal priority.

### Real runs (server-pc, 4 workers, e31f35b8a)

| Check | Time | Lines checked | Caught | Findings | Out of time |
|---|---|---|---|---|---|
| alone | 600 s (limit) | 111 | 71 | 31 | 48 |
| beside four gate runs | 600 s (limit) | 93 | 59 | 25 | 66 |

No finding differs on a line that both runs judged. The run beside the gates did not reach six of the findings, all in `turnActions.ts`: lines 574, 575, 612, 842, 932 and 1249.

| Gate run | Seconds | Median |
|---|---|---|
| alone | 101.4, 102.3, 102.6 | 102.3 |
| beside the check | 110.1, 115.8, 105.7, 111.5 | 110.8 (+8.3%) |

- These are the `reviewGates`, which the gate lane really runs. Each run started without its pass record.
- A first run alone took 148.6 s in a new checkout. It is left out.
- One of the four runs beside the check was 13% slower than the median alone.
- The same test failed in all eight runs, alone too: the scratch branch mixes old code with newer test scripts, and `testSelection.test.mjs` names a file that is not there.

### Tests

- `test_mutation_check.py`: 30 tests, 24 s on 6 workers (129 s summed). 31 put-back bugs each fail their test.
- `test_timing_worker.py`: 44 tests, 69 s on 3 workers. 70 of 70 put-back bugs fail their test.
- `verify_gate_lane.py`: all 100 put-back bugs of the gate lane still fail their tests. Two of them needed the new text of the line they break.

### Not verified

- A wait of the real 5 minutes in the queue.
- The real Off switch. Only the tests set it, because it would stop other sessions' gate runs.
- A check from a real ticket worktree. The runs used a scratch clone with its own repo name.
- That checks of one repo keep their arrival order has a test, but no put-back bug.

### For you

- The server's control page says "A gate run has the server" for Test Timing while a check runs.
- The checkout and install have no time limit of their own, as in the gate lane.
