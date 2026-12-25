# Spec: Gate Server Lane

Status: done
Status note: 2026-12-15 · tickets 01–07 · last landing 821a095 (~/.claude). Review: spec text corrected; 3 blocking gaps fixed by 05–07. 4 gaps deferred to the backlog. Gates green on 2026-12-15 (hook suites; no formamorph code landed).
Spec session: gate-server-lane — spec

## Problem Statement

Ticket gate runs (typecheck, changed-file lint, affected tests, build gate) go through one lock per repo, one run at a time. Parallel ticket sessions queue behind each other, and every run loads the main PC's CPU.

Measured from the gate-run log, 2026-12-08 to 2026-12-15 (452 runs):

- Affected tests take 28.3 of 34.7 gate hours (82%).
- Runs waited 7.4 hours in total for the lock. Median wait 0 s, p90 238 s, worst 1,080 s.

server-pc (LAN Linux box, i9-12900K, 24 threads, 32 GB) sits idle most of the day. A full suite there passed all 45,752 tests in 588 s. The main PC's median full suite is 427 s, so the server is about 38% slower per run.

## Solution

server-pc becomes a second gate lane for self-runs. A self-run uses the main PC when the local lane is free. When the local lane is busy and the server is free, the self-run goes to the server instead of waiting. Results, logs and exit codes look the same to the session either way. Prepare and main-checkout loose runs stay on the main PC, under today's lock.

The lane is visible and switchable on the fmctl control page, and it can also be turned off in the repo's ticket config.

## Rulings

| # | Ruling |
|---|---|
| Q1 | Prepare's full-suite runs ("no record of an earlier run") are another session's effort. Out of scope here. |
| Q2 | Only self-runs may use the server lane. Main-checkout loose runs stay local. (Prepare amended by Q13.) |
| Q3 | Local first. A self-run takes the server lane only when the local lane is busy and the server lane is free. (Amended 2026-12-23: formamorph asks the server first, with `"first": true`. The server sat idle while the main PC was full.) |
| Q4 | formamorph first. FormamorphServer joins later through its own config entry. |
| Q5 | One prepare at a time. With Q13, prepare runs only on the local lane, so today's lock already gives this. |
| Q6 | A server-lane failure that is not a gate failure (ssh drop, reboot, sync failure) puts the self-run back in the local queue. A gate's own red exit is never retried this way. |
| Q7 | The lane keeps running while the GPU has work. |
| Q8 | A red result on the server counts the same as a red result locally. The flaky-test log records it as usual. |
| Q9 | The server takes one gate run at a time, across all repos. |
| Q10 | The fmctl page gets a gate-lane tile: state (off, idle, running, stopping) and the running repo and branch. |
| Q11 | Two Off switches: a `remoteLane` entry in the repo's ticket config, and an fmctl button. Either one off means every run goes local. |
| Q12 | Off during a run lets that run finish. The tile shows "stopping", and the server takes no new run. |
| Q13 | Prepare's gates stay on the main PC. Spec review evidence: prepare checks main between gates, can rebase and restart in place, and refuses a gate that changed tracked files. A once-synced server copy breaks all three. |
| Q14 | The ignored `.env*` files never go to the server. Server runs test like CI. |
| Q15 | Four tickets: 01 → 02 → 03, and 04 after 02. All of them edit the gate runner or the server claim script. |
| Q17 | Ticket 01's interim shapes, replaced by 02 and 03: one reused scratch checkout per repo on the server, reset with git's own checkout and clean (its files are copies of local ones, so this is reuse, not a delete); `node_modules` linked from the measurement clone when the lockfile matches, else one kept `npm ci`; a transport failure re-joins the local queue at the back; a busy claim is retried every 10 s while the run waits, an unreachable server is not. |
| Q18 | Ticket 02: arrival order for the server holds within a repo; across repos the first run to ask a free claim gets it. A run re-queued after an outage stays local for the rest of its life. A stream that ends after the last gate's exit frame is complete, not an outage. A runner heartbeat (5 s) lets the server kill a silent run's group after 30 s; no sshd change. |
| Q19 | Ticket 04: Off is the file `/srv/gate-lane/ctl/off` (dir fmctl:ben 2775). The server checks it before the lock and answers a new `F` frame; the runner then waits for the local lane, logs no outage, and prints one line. A held claim finishes (Q12). Ticket 03 adds the `F` frame in `gate_lane.py` and `ticket_gates.py`; 04 owns fmctl only. The tile shows the server flag only, never a repo's `remoteLane.on`. |
| Q20 | Ticket 03: self-runs pass `--project`, so `affectedTests.mjs` skips the record and no self-run narrows today. 03 builds the per-ticket worktree and the kept record and proves narrowing with a record-reading test gate plus one manual full-gate server run; making self-runs narrow is a follow-up in the formamorph repo. A server worktree goes to `/srv/trash` when its `ticket/*` branch is gone locally (each run sends the list) or after 7 idle days. The node_modules cache key hashes the lockfile, `patches/` and the server's Node version; an unlinked entry idle 7 days goes to trash. The Q17 interim shapes (measurement-clone link, `work/<repo>`, `stamps/`) go to trash on deploy. |
| Q21 | Ticket 07: the server sends an `H` heartbeat frame every 5 s from the claim to the end; the runner counts 30 s with no frame after `C` as an outage (06's path). The runner learns `H` first and enforces the limit only when `C` carries `{"beat": 5}`, so an older server never causes a false outage. The claim answers within 15 s of ssh start or counts as down. |
| Q16 | The tickets are built as plain sessions in `~/.claude`, not through `/implement`: that repo has no ticket config. Each session edits and commits there directly. The server-side scripts keep their source in `~/.claude` and are deployed to server-pc by the ticket that changes them. |

## User Stories

1. As a ticket session, I want my self-run to start on server-pc when the local lane is busy, so that I don't wait in the queue.
2. As a ticket session, I want my self-run to use the main PC when the local lane is free, so that the fastest machine runs my gates.
3. As a ticket session, I want my self-run to take a free server lane even when a prepare or a loose run is ahead of me in the local queue, so that runs the server can't take don't block me.
4. As a ticket session, I want the gate output, the per-gate PASS/FAIL lines and the failure tail to look the same on both lanes, so that I read results one way.
5. As a ticket session, I want each gate's real exit code from the server, so that a red gate stops me exactly as a local one does.
6. As a ticket session, I want the gate log file on the main PC to hold the server run's full output, so that I can read a failure without ssh.
7. As a ticket session, I want my uncommitted and untracked (not ignored) files included in a server run, so that the server tests what my worktree holds.
8. As a ticket session, I want consecutive server runs of my ticket to narrow the test selection the way consecutive local runs do, so that a second server run doesn't repeat the full selection.
9. As a ticket session, I want gate notes (selection, failed tests) from a server run copied back, so that the run log and flaky detection work unchanged.
10. As a ticket session, I want a server outage mid-run to put my run back in the local queue at its original place, so that a network problem never shows up as a red gate or costs me my turn.
11. As a ticket session, I want an unreachable server to cost only a short check before my run waits for the local lane, so that a powered-off server does not slow me down.
12. As a ticket session, I want the wait notices to name which lanes are busy and with which branch, so that I know why I'm waiting.
13. As a ticket session running prepare, I want prepare to behave exactly as today, so that the tree I gated is the tree that lands.
14. As a main-checkout session, I want loose runs to stay on the main PC under today's lock, so that my edit-ledger scope and the main checkout stay protected.
15. As a session that is killed mid-run, I want my server run stopped and the server lane freed, so that a dead run never holds the server or shares it with a new one.
16. As the user, I want the server lane to start no new run when I switch it off in the config, so that I can disable it without touching the server.
17. As the user, I want an Off button for the gate lane on the fmctl page, so that I can free the server's CPU for a timed benchmark from my browser.
18. As the user, I want a run that is already on the server to finish when I press Off, so that no session loses its work.
19. As the user, I want the fmctl tile to show "stopping" until that run ends, so that I know when the CPU is free.
20. As the user, I want the fmctl tile to show idle, running (with repo and branch) or off, so that I can see what the server is doing.
21. As the user, I want the gate lane's Off switch to be separate from the GPU Off button, so that turning off the GPU does not stop gates and the other way round.
22. As the user, I want the server lane to take one run at a time across all repos, so that two runs never starve each other into timeouts.
23. As the user, I want the gate-run log to record which host ran each run and any outage, so that I can compare lanes and queue times later.
24. As the user, I want the server's Linux `node_modules` to install once per lockfile change, so that runs don't pay for `npm ci` each time.
25. As the user, I want server-side run directories reused or moved to the server trash, never permanently deleted, so that the disk does not fill up and the delete rules still hold.
26. As the user, I want GPU work (llama-server, InvokeAI, CorridorKey) to keep running while a gate runs, so that one lane does not block the other.
27. As the user, I want a red test that only fails on the slower server to count as red, so that timing-sensitive tests get fixed and not hidden.
28. As the user, I want my `.env` files to stay on my PC, so that keys in them never reach the server.
29. As the user, I want FormamorphServer to be able to join later through its own config entry, so that the design does not assume one repo.
30. As the user, I want the server lane to need no `git push`, so that pushing stays mine through GitHub Desktop.

## Implementation Decisions

**Locks and queue**

- **Today's per-repo lock stays, unchanged in meaning, as the local lane.** It still serializes local self-runs, prepare (rebase, gates, landing, recheck gates), loose runs and the ExitWorktree fast-forward. Prepare and loose runs never leave it.
- **The server lane is a separate claim, held on the server.** One claim for the whole server, shared by every repo (Q9). The claim is an exclusive file lock taken by the run's ssh session and held for the run's life. It is a lease: when the ssh session ends for any reason, the lock drops.
- **A queued self-run may take the server claim from any queue position** when the local lane is held and the server is free and on. Among self-runs waiting for the server, arrival order holds. A self-run that takes the server leaves the local queue.
- **A self-run re-queued after an outage (Q6)** returns to the local queue at its original arrival position.
- **The remote gate runs in its own process group.** When the ssh session drops (the local runner killed, Ctrl+Break, network loss), the server kills that group, so no orphan run keeps the CPU.
- **Wait notices** name the holder of each lane. The lock-wait CLI (`--wait`) keeps its meaning: it waits for the local lane.
- **The graph rebuild** counts only the local queue and local runs, since it loads only the main PC. `graph.pending` stays per repo.

**Transport and the server worktree**

- **One clone per repo on the server, and one persistent linked worktree per ticket**, on a branch with the ticket's own name. This keeps the affected-tests "in a ticket worktree" check true there.
- **Each run starts with one ssh call** that takes the claim, reports the server's refs and the lane state, and exits fast when the claim is busy or the lane is off.
- **The runner then sends** a git bundle of the commits the server lacks (including the merge base for `{base}`), a patch of uncommitted tracked changes, and an archive of untracked files that are not ignored. The ticket worktree is reset to the sent commit, and the patch and archive are applied.
- **Ignored files stay local** (Q14): `.env*`, the local pass record, local caches.
- **The server runs the same gate list** with `{base}` replaced. Output streams back over the ssh channel into the local gate log file as it arrives. Seconds and exit codes are recorded per gate as for a local gate.
- **In-band exit marker.** Each remote gate's exit code travels as a marker line on the stream. A run that ends without the marker for its last gate is a transport failure. ssh's own exit code (255 also covers a remote process killed by a signal) never decides it.
- **Gate notes** are written to a server path and copied back before the runner reads them.

**The pass record**

- **Each lane keeps its own record.** The server's ticket worktree keeps the server's record between server runs, so consecutive server runs narrow. The local record stays local.
- The record's inputs hash differs between lanes by design: Linux packages in `node_modules`, and no `.env*` on the server. A run after a lane switch therefore runs the full selection, with the reason the record already gives. This is accepted.

**Server setup**

- **Linux node_modules cache.** One installed `node_modules` per key (lockfile, `patches/` and the server's Node version, Q20), linked into each ticket worktree. A new key runs `npm ci` once. Node matches the main PC's version (24.18.0 installed 2026-12-15).
- **Cleanup.** A ticket's server worktree moves to `/srv/trash` when its `ticket/*` branch is gone locally or after 7 idle days. An install no worktree links to moves there after 7 idle days. No permanent deletes.

**Config and fmctl**

- The repo's ticket config gains a `remoteLane` entry (host, on/off). No entry or off means local only (Q11).
- fmctl gains a gate-lane tile and an Off/On button (Q10, Q11). The tile probes the claim lock with a shared non-blocking lock and reads the claim's status file (repo, branch, start time) only while the claim is held. The button creates or removes the Off flag `/srv/gate-lane/ctl/off` (Q19). fmctl's source lives in `~/.claude/fmctl/`. Off during a run shows "stopping" until the claim drops (Q12). The gate switch and the GPU switch are independent.
- Vitest keeps its half-the-threads worker setting, which gives 12 workers on the server.
- The gate-run log gains `host` per run, and `outage` (the server host) for a run the server lane failed: a re-queue mid-run, or an unreachable or broken claim (ticket 06). `wait` covers the whole time to the lane that finished it.

## Testing Decisions

- **One seam: the real gate and prepare CLIs**, run against temp git repos with fake gate commands, as the existing hook tests do. The ssh command is replaced by a fake that runs the "server" in a second temp directory, with the real claim and status files.
- A good test drives the CLI and asserts what a session sees: which lane ran, the printed PASS/FAIL lines, the exit code, the log file content, the run-log line, the returned note and record. It never asserts internal calls.
- Cases to cover:
  - Local free → local lane. Local busy and server free → server lane.
  - A prepare or a loose run at the head of the local queue → a waiting self-run still takes the free server.
  - Prepare and loose runs never take the server, even when it is free.
  - A server gate exits red → the run reports red with that exit code, no retry.
  - The fake stream ends without the last exit marker → the run re-queues locally at its original place and ends green there. The log notes the outage.
  - Unreachable server → the run waits for the local lane, after one short check.
  - Config off, and fmctl Off flag → the server is never used.
  - Off during a server run → that run finishes. The next run goes local.
  - The local runner is killed during a server run → the claim drops and the next run can take the server.
  - Two repos → one server run at a time.
  - Uncommitted and untracked files reach the server worktree. Ignored files do not.
  - Two consecutive server runs → the second narrows from the server's record. Proven with a record-reading gate and a manual full-gate run, since self-runs skip the record today (Q20).
  - The gate note comes back to the local path.
- Each guard is proven by a mutation that removes it and makes a test fail (test-bar).
- Existing tests and mutation tables that copy lock lines or wait wording (the prepare and landing verify tables and their tests) are updated with the change, not deleted.
- fmctl's tile state endpoint and the Off flag have tests against a temp state directory.
- The fake runs on Windows, so the Linux shell, the Linux `node_modules` cache and the process-group kill are not reached by the seam. One manual check on server-pc covers them before landing: a real self-run, a killed runner, and an Off press mid-run.
- Prior art: the existing prepare, landing and cross-repo hook tests, which build temp repos and run the CLIs with fake gate commands.

## Out of Scope

- Narrowing prepare's full-suite runs (another session's effort, Q1).
- Prepare and loose runs on the server (Q2, Q13).
- FormamorphServer's lane (Q4; later, by config).
- Pausing the lane for GPU work (Q7).
- More than one run on the server (Q9).
- Sharing the pass record across lanes.
- A self-hosted GitHub Actions runner.
- Playwright E2E runs on the server.

## Further Notes

- Measurement setup on server-pc (2026-12-15): Node 24.18.0 at `/opt/node`, a clone of `main` with `node_modules` in `~/gates`. `npm ci` took 21 s. Sending the repo as a bundle took 9 s.
- Per run, a server result arrives about 2.5 minutes later than a local full suite. The gain comes from no queue wait and a free main-PC CPU, not from faster runs.
- With Q13, the server takes only self-runs, which use the review gate list. Prepare's full gate list stays local.
- A spec review (2026-12-15) found the prepare, record, lock-scope, queue-head, cross-repo, orphan and test-table gaps folded in above.
- formamorph's `.env` is tracked, so it rides in every bundle as committed history. It holds only the public `VITE_API_URL_*` values. Q14 covers the ignored `.env*` files.
- Ticket 03 fixed an empty bundle from ticket 01: a new ticket whose HEAD was an ancestor of refs the server held sent nothing.
- The lane was turned on for formamorph on 2026-12-15 (`remoteLane` in its ticket config).
