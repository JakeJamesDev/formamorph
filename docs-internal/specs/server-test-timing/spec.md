# Spec: Server Test Timing

Status: done
Status note: 2026-12-28, tickets 01–09. Last landing `~/.claude` `e8fc3ee`. Review: spec text corrected, fixes in `5ffcd2b`; 2 gaps deferred to the backlog. Gates green on 2026-12-28.
Spec session: server-test-timing — spec
Rulings: Q1 to Q4 settled by the user on 2026-12-28, with the four decisions in the request itself (R1 to R4). D1 to D8 are technical decisions made in this spec. Revised the same day after an adversarial review and a mediator check.

server-pc times our test files one at a time, whenever it has nothing else to do. It builds on [Test Timing](../test-timing/spec.md), which left timing on server-pc for a later version, and on the [Gate Server Lane](../gate-server-lane/spec.md). The code lives in `~/.claude`. The spec and tickets stay in this tracker, because `~/.claude` has none.

## Problem Statement

Most of our test files have never been timed alone, so we do not know which ones are slow.

Counted on 2026-12-28:

| Repo | Test files | Timed alone | Suite time only | No time |
|---|---|---|---|---|
| formamorph | 2,747 | 177 | 2,569 | 1 |
| FormamorphServer | 227 | 6 | 0 | 221 |
| StandAndFight | 162 | 72 | 0 | 90 |

- **A suite time is a weak clue.** One test was listed at 5,145 ms and took 481 ms alone.
- **Formamorph's suite times point to 369 files** with a test over its limit. Of those, 327 have never been timed alone.
- **A few files hold most of the time.** The worst 100 of the 369 hold about 92% of the time over the limit.
- **Timing by hand does not get done.** A session times the files it writes, and nobody works through the old ones. A pass on the main PC also takes the CPU that the user and the gates need.
- **server-pc is mostly idle.** Its gate lane was busy for under 2 hours on each of the 13 days from 2026-12-16 to 2026-12-28.

## Solution

A background worker on server-pc takes the next test file from a list, times it alone with the existing timing command, and stores the result. It then takes the next one.

It has the lowest priority on that machine. It runs a file only while no gate, no GPU work and no other CPU work is running. When a gate or other work arrives, the worker drops its file and repeats it later.

The user sees the progress on the server-pc control page and can turn it off there. A session gets the slow tests from the same `--slow` list as today. Nothing is fixed automatically.

## Rulings

| # | Ruling |
|---|---|
| R1 | Tests run on server-pc only while nothing else runs or waits there. |
| R2 | One test file at a time. |
| R3 | Order: formamorph's likely slow files first, then the untimed files of FormamorphServer and StandAndFight. |
| R4 | The run only reports. It fixes no test. |
| Q1 | After the first list, it times formamorph's other files. Then it keeps up: it times a file again only when that test file changes. |
| Q2 | The server-pc control page gets a Test Timing tile beside Gate Lane. It shows the current file, the progress and the count over their limit, and has its own on/off button. |
| Q3 | The server first times files that already have a main PC time. The user sees the difference and approves the server's limits. The long list does not start before that. |
| Q4 | A session times about 60 more files on the main PC before calibration, so that each kind has enough files to compare. |

**Technical decisions**

| # | Decision | Why |
|---|---|---|
| D1 | The worker is a service on server-pc. It does not depend on an open session or on the main PC being on. | Most idle time is when nobody works. |
| D2 | The worker does not take the gate lane's claim. It holds a lock of its own, and the gate lane stops it. | A gate must never find the lane busy because of timing. The runner would then use the main PC. |
| D3 | Each repo gets an ordinary clone on the server, apart from the gate lane's worktrees. | The lane sweeps its worktrees. The timing command also finds its repo by the clone's folder name and needs a main branch. |
| D4 | The main PC sends work, and fetches results. The server never connects to the main PC or to GitHub. | Local commits are often not pushed: 20, 8 and 145 in the three repos on 2026-12-28. |
| D5 | The server keeps its own record. The main PC holds a read-only copy of it. | Test Timing Q6: each machine has its own numbers, and two machines are never compared as one history. |
| D6 | The timing scripts travel with the work. | A server copy would otherwise go stale without a sign. |
| D7 | A timing miss on the server never reaches a gate note or a session's open-miss count. | R4. The list is the report. |
| D8 | "Changed" in Q1 means the test file itself, compared by content. The worker stores the file's git blob id with each result and each failure, and compares it with main. That id is the same on Windows and Linux. | That is what the user chose. A slowdown caused by product code alone is a known gap. |

## User Stories

**Never in the way**

1. As a ticket session, I want my gate run to get the server lane as if no timing ran, so that timing never costs me a wait.
2. As a ticket session, I want a running timing test stopped before my first gate starts, so that my tests do not share the CPU or a Godot window with it.
3. As the user, I want timing to wait while a model answers, an image renders or a training job runs, so that it does not slow my work on that machine.
4. As the user, I want a model that is only loaded, and answers nothing, not to count as work, so that timing can still run.
5. As the user, I want Gate Lane's Off button to stop timing too, so that Off still frees the CPU for a benchmark.
6. As the user, I want timing to start again by itself after a reboot or a gate, so that I do not have to look after it.

**A number I can trust**

7. As the user, I want each file to run alone, so that its time is its own.
8. As the user, I want a run that a gate cut short thrown away, so that half a run never becomes a number.
9. As the user, I want a slow result repeated before it counts, as on the main PC, so that one bad moment flags nothing.
10. As the user, I want to see how the server's times differ from the main PC's before the long list starts, so that I approve limits that fit that machine.
11. As a session, I want the kinds, amounts and reasons that sessions already recorded used on the server, so that a test with a good reason is not flagged again.
12. As a session, I want a server time marked as a server time, so that I do not compare it with a main PC time.
13. As a session, I want the main PC's record unchanged by the server, so that its baselines stay correct.

**The order of work**

14. As the user, I want the likely slow files first, worst first, so that the useful results come on the first day.
15. As the user, I want the repos with no times next, so that no repo stays unknown.
16. As the user, I want the rest timed after that, so that in the end every file has a solo time.
17. As the user, I want a changed or new test file timed again by itself, so that the list stays correct.
18. As the user, I want a deleted or renamed file to leave the list, so that the counts stay true.

**When a file does not work**

19. As the user, I want a file that fails on the server listed as failed with its output kept, so that a Linux-only failure is visible and does not stop the run.
20. As the user, I want a file that hangs stopped after a time limit, so that one file cannot hold the queue.
21. As the user, I want a repo that cannot be set up skipped with a reason, so that the other repos go on.

**See and control it**

22. As the user, I want a tile with the current file and the progress, so that I can see at a glance that it works.
23. As the user, I want the tile to say what it waits for, so that a quiet server does not look broken.
24. As the user, I want the count of files over their limit on the tile, so that I know when a review is worth it.
25. As the user, I want an on/off button that acts within seconds, so that I can take the machine back.
26. As the user, I want Off to survive a reboot, so that it stays off until I turn it on.
27. As a session, I want server results in the `--slow` list, so that I use one command for every machine.
28. As a session, I want the list to work when the server is off, from the last copy, and to say how old that copy is.

## Implementation Decisions

**The worker**

- A system service that starts at boot, runs as the lane's user, and restarts after a crash.
- Its loop: check that the machine is quiet, take the next file, run the timing command on it, store the outcome, repeat.
- One file, with its up to three runs, is one unit. A file that is cut short goes back to its place. After it is cut three times in a row, it goes to the end of its group.
- Each file and each setup runs in the worker's job control group (cgroup), under the service. The group is empty before the next one starts. It holds every process that the file starts, also one that moves to another process group. The worker or the gate lane can kill all of it.
- After every file, whatever its result, the worker kills what is left in the control group.
- .NET build servers are off for these runs. No file leaves one behind or uses one from a gate.
- A file stopped for a gate, for other work or by Off counts as cut, never as failed.
- Setup follows the same rules as a file. Setup is the install, the build, the Godot import and the move to a new commit. It starts only when the machine is quiet, and a gate stops it. A setup that was cut starts again from a clean state.
- A file is stopped after 10 minutes. The longest of the 204 stored main PC runs took 54 s, so the limit leaves room for three slow runs. The number is a starting value.

**Quiet**

- The worker starts a file only when all of these hold. It checks before each file and during it.
  - Timing is not off, and Gate Lane is not off.
  - No run holds the gate lane's claim.
  - The GPU is idle. A loaded model that answers nothing counts as idle.
  - The CPU use outside the timing service has averaged under 3% for 10 s.
- The timing service's own use does not count, so the worker needs no pause between two files.
- 3% is less than one busy core of the 24. On 2026-12-28, two leftover Godot processes used 8% together. A gate that usually takes 40 to 50 s took 159 s beside them. They are the likely cause, not a proven one.
- When GPU or CPU work starts during a file, the worker stops the file, as a gate does. It repeats the file later.
- The GPU and CPU numbers are starting values. The calibration run checks them.
- "In the queue" (R1) needs no view of the main PC's gate queue. With formamorph and StandAndFight set to ask the server first, a waiting run takes the claim as soon as the lane is free, and that stops the worker.

**The gate lane's part**

- After a gate run takes the claim, it kills a running timing file or setup and waits until its processes are gone. Its first gate starts after that.
- The two sides cannot miss each other. The worker names its control group once, when it starts. For each file it starts the process held, inside that group. Then it looks at the claim, and lets the process go only when no run holds it. The gate run takes the claim first, and only then looks for processes in that group.
- The worker reads who holds the claim and never takes a lock on it. Otherwise a gate that asks in that moment would find the lane busy.
- When the timing processes do not end within a few seconds, the gate run goes on, and the log says so. Timing must never fail or block a gate.
- The gate lane's claim, frames, worktrees and sweeps do not change. Its tile still shows Idle while only timing runs.

**Sending work and fetching results**

- One new action of the timing command on the main PC does both. It first fetches each repo's server record, the blob ids and the worker's failure list, because the list depends on them. It then sends each repo's main branch, the timing scripts, the known expectations and the ordered list.
- It sends commits only. Uncommitted work, untracked files and `.env*` files never leave the main PC.
- It runs by itself after a landing on the main checkout, detached, in the way the graph rebuild does. `--slow` also fetches results before it prints. A session can run it by hand.
- An unreachable server costs a short check and one line. It never fails a landing or the list.
- The worker changes a clone's checkout only between two files.
- **Expectations** are the kind, amount, wait, and single-test reasons of each file in the main PC's record. Its times and baselines are not sent. A file with no expectation gets its folder's kind, as `--slow` does today.
- Each clone has its own install, apart from the gate lane's cache. It is made again when the lockfile, the patches or the Node version change.

**The order**

| Group | Files | Order inside |
|---|---|---|
| 1. Calibration | Files with a settled main PC time that did not change since, and the files added for calibration (Q4) | By repo |
| 2. Likely slow | formamorph files with a test over its limit by suite time, and no solo time (327 today) | Most time over the limit first |
| 3. Untimed | FormamorphServer (221), then StandAndFight (90) | By path |
| 4. The rest | Every other tracked test file of the three repos (about 2,340) | By path |
| 5. Keep up | A test file whose content differs from its last timed run, or that is new | Oldest change first |

- The list is made on the main PC, because only it has the suite times. Each send replaces the list. A file that already has a settled server run of its present content is left out.
- Until the user approves the limits, only group 1 runs.
- Group 5 comes last, as Q1 says. About 170 test files change on main each day.

**Calibration and limits**

- Today 241 files have a settled main PC time. Only 116 of them are known to be unchanged since that run. The others join group 4.

| Repo | Known unchanged, by kind |
|---|---|
| formamorph | logic 72, component 21, screen 10, script 2, scan 1 |
| StandAndFight | logic 3, scene 3, fights 1 |
| FormamorphServer | logic 2, server 1, script 0 |

- Each kind needs 10 files, or all its files when it has fewer. A session times the missing ones on the main PC, just before the server times them (Q4). Today that is about 60 files and 15 to 40 minutes.
- Calibration uses the main PC's limits to decide which files run three times.
- The report shows, for each repo and kind: the median server time against the main PC time for later tests, first tests and startup, the spread, and each file whose verdict would change.
- It also times 20 of the files twice, and shows how often the verdicts agree. Test Timing's trial reached 95.6% on the main PC.
- It proposes limits for the server. The user approves them, changes them, or stops the effort. A limit never changes without the user's yes (Test Timing's rule).
- After the user's yes, a session adds the server's limits to the timing scripts' table of repos, which travels with the work. The worker times a repo's later groups only when that repo has server limits.
- No calibration run is repeated after that. The list compares stored times with the limits of the day.
- Expect the server to be slower. A full formamorph suite took 588 s there and 427 s on the main PC, about 38% more. Tests that start processes can differ the other way on Linux.

**The timing command on Linux**

- It reads the CPU load through a Windows call today, so it cannot run on server-pc. The Linux reading counts only the use outside the timing service. A file that uses every core by itself can then still settle.
- StandAndFight's Godot tests need three more things:
  - The run settings of its game tests name a Windows path for Godot, and that path wins over `GODOT_BIN`. The run uses a corrected copy, as that repo's Godot gate script does.
  - A clone needs a Godot import after its checkout changes.
  - The run needs `dotnet` on its PATH. The timing command adds it.
- Limits become a value per repo, kind and machine. The main PC's limits stay as they are.
- The hook that refuses an untimed first run, and the comparison of gates with their past, stay on the main PC only.

**Results**

- The main PC keeps the server's record beside its own, in the shared git folder, under the server's machine name. Only the fetch writes it.
- `--slow` uses one source for each file: the newest settled solo run from either machine. A file without one uses what the list uses today. A server line says `server` and uses the server's limits.
- For a server time, the list shows the latest settled run, not the lowest number stored. A test that became slow then shows.
- The list's summary counts the files of each source, names the age of the server copy, and counts the files that failed on the server.
- An option lists the failed files with the end of their output.
- A file that fails is tried again when its test file changes, or when a session asks for it.

**The tile**

- States: Off, Waiting with the reason (gate run, GPU busy, CPU busy, Gate Lane is off, the first seconds of measuring, processes that do not end, a GPU or list that cannot be read, or a setup that failed), Setting Up or Timing with the repo and file, Needs Approval after calibration, Up to Date, and Not Responding when the worker's last sign of life is old. CPU busy names the process that uses the most CPU.
- Below the state: the group's progress, such as "84 of 327", then the number of files that `--slow` would list from server times, and the count of failed files. A repo whose setup failed comes first in that line, with the reason. Files that are over only in setup, startup or load are in neither number.
- Off stops the current file at once. This differs from Gate Lane, which lets a run finish, because a file costs little to repeat.
- The page reads a small status file that the worker writes. It never reads the records.
- The page's copy follows its present tiles.

**How long it takes**

These are estimates. They use stored main PC times plus 38%: 8 to 15 s per file. The table adds room for files that run three times. FormamorphServer is measured on server-pc (ticket 09): 23 files took 6.9 s each on average, repeats included, with a median of 1.0 s and a longest of 119.8 s.

| Group | Idle time |
|---|---|
| 1. Calibration, about 176 files | 1 hour |
| 2. Likely slow, 327 files | 2 to 4 hours, because an over file runs three times |
| 3. Untimed, about 290 files, because some join calibration | About 1 hour |
| 4. The rest, about 2,340 files | 7 to 13 hours |
| 5. Keep up, about 170 files a day | Under 1 hour a day |

The approval of this spec is the go-ahead for these runs on server-pc.

**Build order**

1. The timing command runs on Linux, by hand, in a clone of formamorph and of StandAndFight. This includes one Godot test.
2. FormamorphServer installs and its tests run on server-pc. Nobody has run them there yet. If they cannot run, that repo leaves this effort and the user is told.
3. The worker, its quiet check, and the gate lane's stop. It lands turned off.
4. Sending work and fetching results, with the server source in `--slow`.
5. The tile.
6. The missing main PC times (Q4), then the calibration run and its report. **The user decides here.**
7. The long list starts. The effort closes when group 2 is done and its slow files are listed for the user. Groups 3 to 5 go on by themselves.

## Testing Decisions

A good test here checks what the user or a gate would notice: which file runs next, what stops it, and what is stored. It uses a stand-in for the timing command and short time limits, and it never waits for a real quiet period.

**Seams.** All of them exist today.

1. **The gate lane's server script, on a temporary root.** Its tests already run it as a real process with a fake ssh. The worker gets the same kind of root, so one test can run both against each other.
2. **The timing command, with a stand-in runner.** This covers the machine's limits, the sent expectations and the list's sources.
3. **The control page's state and button calls,** on a temporary root, like the Gate Lane tile's tests.

The proofs that need a control group run on server-pc, because Windows has none.

**Required proofs**

- A gate run that starts during a timing test finds the lane free, and no timing process is alive when its first gate starts. This is also checked live on server-pc with a real Godot test.
- The same holds when the gate run arrives between the worker's check and the start of its file.
- A timing process that refuses to end does not stop the gate run.
- A gate run that arrives during an install, a build or a Godot import stops it before its first gate. The setup is complete before the next file runs.
- A file that leaves a child process behind, green or red, leaves none after the worker moves on. That includes a child that started its own session.
- A timed test file changes and one of its tests becomes slow. `--slow` then lists that test, also when the main PC has an older, faster time.
- A cut run stores no time, and the file runs again later.
- With the GPU or CPU busy, no file starts. One other process that fills a single core is enough. Work that starts during a file stops it. When the machine is quiet again, the next file starts.
- Off, and Gate Lane's Off, stop the current file and keep the next from starting, also after a restart of the service.
- A file that fails or hangs is listed, and the next file runs.
- No group after calibration starts before the approval.
- The main PC's record is byte-equal before and after a fetch.
- A test with a recorded reason on the main PC is not listed from its server time.
- An arithmetic test with a planted 2 s delay is over on server-pc, for Vitest and for .NET.
- A landing and `--slow` both work with the server unreachable.
- Each guard is shown to fail when its bug returns, per the test bar.

## Out of Scope

- **Fixing slow tests.** The user picks from the list, and that is separate work.
- **Finding weak tests.** Time says nothing about what a test checks. That needs mutation runs, which break the code on purpose. An idle server could do that later with the same worker.
- Adding FormamorphServer to the gate lane.
- The hook tests in `~/.claude`. 19 of their 21 files have no stored solo time, but they test hooks that run on Windows. The main PC should time them.
- Playwright tests, prompt probes and GPU runs.
- Timing two files at once.
- A new timing run when only product code changed (D8).

## Further Notes

- The user chose on 2026-12-28 to keep FormamorphServer on server-pc, although 226 of its files ran alone on the main PC in 412 s on 2026-12-26 (Test Timing ticket 13, times not stored).
- **FormamorphServer runs on server-pc (ticket 09).** One test file, `tests/hostedAiDrain.test.js`, failed there because its 2 MB reply did not fill a Linux socket. FormamorphServer `3e2f480` fixes it.
- The counts in this spec are from 2026-12-28 and move with every landing. The list is made fresh at each send.
- **Needed before the worker is turned on:** StandAndFight's Godot gate script must stop Godot on every exit. Today it does so only when its own time limit is hit. Two failed gate runs on 2026-12-28 each left a Godot process that filled a core, and the worker would wait for such a process forever. That fix belongs to StandAndFight. **Landed 2026-12-28** as `da4fc70` there (ticket 01). A StandAndFight branch that does not have this commit yet can still leave a Godot process behind.
- **Ruling for ticket 01 (2026-12-28):** "no process that it started" includes .NET build servers, so the gate turns them off for its own commands. Only the `test` and `windows` gates change, not the other tools that share their code. The `windows` gate is proven on Windows only, because server-pc has no Godot export templates.
- **Rulings for ticket 02 (2026-12-28):**
  - The clones are in `/srv/test-timing/repos/<repo>` and the timing scripts in `/srv/test-timing/hooks`, both owned by the lane's user.
  - The server's limits are a table of machine, repo and kind that holds only the changed fields. A repo has server limits when it has a row, also an empty one.
  - The setup table comes with one function that runs the stale steps. The worker calls the same function. A step counts as done only after it succeeded, a cut step starts again from a clean state, and its processes stay in the caller's cgroup.
  - The Linux load leaves out one cgroup, which the caller can name. The default is the command's own. The worker names the timing service's.
- **Rulings for ticket 03 (2026-12-28):**
  - The service lands enabled and running, with its Off flag set. The flag is `/srv/test-timing/ctl/off`, in a folder that the control page can write.
  - When timing processes do not end within 5 s, the line about it is the first output line of the first gate. The lane's frames do not change.
  - The worker moves a clone to the commit that the list names, between two files. It sets up a repo only when the next file needs it. Ticket 04 only brings the commit and writes the list.
  - The list is `/srv/test-timing/list.json`, replaced as a whole. Each file entry carries its expectations, and its kind is required. A group's `done` counts the files that were finished before this list. An entry's optional `after` makes earlier results not count as finished, for a retry or a second run.
  - A setup that fails or runs over 30 minutes is listed as failed, and the other repos go on. It is tried again after an hour, at most three times in a row, and then only for a new commit, new scripts or an `after`.
  - A `not settled` result counts as cut. After three in a row at the same content, the file is listed as failed with that reason. A real cut has no such limit.
  - CPU use outside the service leaves out kernel threads. A GPU that cannot be read counts as busy, and the status says so.
- **Ticket 03 landed 2026-12-28** as `~/.claude` `ca0fae1`. The service `test-timing` is on server-pc, enabled and off. The docstring of `timing_worker.py` owns the formats of the list, the results, the failures and the status.
- **Rulings for ticket 04 (2026-12-28):** "It sends commits only" also holds for the timing scripts, so they come from the last commit of `~/.claude`. A retry or second run that a session asked for stays in the list through later sends, until the server has a newer outcome.
- **Ticket 04 landed 2026-12-28** as `~/.claude` `d0999b8`. `time_test.py --send` fetches the results and sends the work. A landing starts it detached, and its line is in `~/.claude/hooks/timing-state/send.log`. The first list has 121 calibration, 327 likely slow, 311 untimed and 2,380 other files.
- formamorph tracks `.env` and `.env.example` in its public repo, with API addresses only. They travel with the commit. Untracked `.env*` files, such as `.env.local`, never leave the main PC.
- **Ruling for tickets 05 and 06 (2026-12-28):** the server makes the tile's count of files over their limit, from its own record and the list. It equals the count of `--slow` right after a send. When the main PC times a file later, the two can differ until the next send.
- **Ticket 05 landed 2026-12-28** as `~/.claude` `a7b9311`. `--slow` lists both machines, `--failed` lists the failed files with their output, and `<test file> --retry` asks for another run through a send. The list carries what the main PC's record says about each file (`mine`), because a finished file has no entry.
- **Ticket 06 landed 2026-12-28** as `~/.claude` `0fc2355`. The Test Timing tile is live on the control page. A sign of life older than 20 s shows as Not Responding. Off after a reboot is not tried; the flag is a file on the disk and held after a restart of the service.
- **Ticket 07 reported 2026-12-28.** 181 files have a time on both machines, and none failed on server-pc. The user approved the proposed server limits on 2026-12-28: formamorph `logic` 38 / 75 ms and `screen` 1,250 / 2,000 ms, FormamorphServer `logic` 125 / 250 ms, all others as on the main PC.
- An old `over` of the main PC can be out of date although the file did not change. Of 10 files that were over on the main PC only, 7 were fine when timed again.
- **Ticket 08 landed 2026-12-28** as `~/.claude` `e8fc3ee`. The 327 likely slow files took about 2 hours, and none failed. 316 are over a limit, by 330 s together. The worst 20 files hold 53% of that and the worst 100 hold 87%. The worker went on to the untimed files.
- "Over a limit" alone is a weak sign in this group. In 94 of the 316 files only the first test is over (23 s together). At least 6 of the 20 worst tests wait for the script sandbox's 1 s deadline on purpose. The `App.*.shell` files render the whole app but are judged as `component`. Sort by the time over the limit, then find the cause of each file.
- **The tile counted elapsed times from the browser's clock** and showed `-1m` when that clock was behind. `~/.claude` `77a74ca` counts from the server's clock.
- **The first list finished on 2026-12-28,** all five groups. In formamorph, 2,750 of 2,753 test files have a solo time, and 411 are over a limit by server time. Four files have no server time: `scripts/affectedTests.test.mjs` and `src/managers/StatManager.test.tsx` were red on server-pc, and `mentionReading.gold.test.ts` and `planning-parser-probe.test.ts` skip all their tests.
- **Fixes outside this effort (R4), on the user's word:** formamorph `8250db075` and `45085ec57` stop long waits in slow tests, `4ce182a8f` moves to jsdom 31, and `e99f6099d` opens the Settings routes once in a game.
- `~/.claude` has no ticket config, so tickets there run as plain sessions, as in the Gate Server Lane effort (its Q16).
- The server notes need the new service, its folders and its Off switch when it is deployed.
- Test Timing's Q6 stays in force. This spec adds a second machine's numbers beside the first and never mixes them.
