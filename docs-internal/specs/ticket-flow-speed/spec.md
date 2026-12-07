# Spec: Ticket Flow Speed

Status: done
Status note: Closed 2026-12-07. Tickets 01 to 11, last landing c4292c2f1. Review: spec text corrected, 2 fixes in the hooks repository. Closed before the Q20 repeat audit on the user's word. 3 gaps deferred to the backlog. Gates green on 2026-12-07.
Spec session: ticket-flow-speed — spec

## Problem Statement

A ticket takes too long to land, and much of that time is spent on runs that could not succeed. Measured from the gate run log and 88 ticket session transcripts, 2026-12-04 to 2026-12-07:

| Measure | Result |
|---|---|
| Ticket wall time | median 58 min (37 min in the October audit) |
| Prepares | 159: landed 75, red 36, conflict 35, not landed 7, main moved 4 |
| Tickets that need two or more prepares | 49 of 88 |
| Red prepares | all red in the test gate; 393 gate minutes and 257 queue minutes |
| Test gate share of gate time | 74% |
| Requests per ticket | 189 (mean), 45 M cache-read tokens |

Five causes are proved.

1. **Prepare keeps running after main moved.** Prepare reads main once, when it takes the lock. In all four `main moved` refusals a main-checkout commit landed 13 to 86 s after the lock. Prepare still ran 1 to 10 minutes of gates, refused, and the session ran it again.
2. **Three tests race.** Ten red prepares were rerun with no edit and then passed. All ten are assertion failures, not timeouts. Three test files cause seven of them: `GameViewer.uiLanguage`, `GameDataContext.saveFailure` and `SortableTree`.
3. **The review run skips two guard tests.** Ten real red prepares came from `scripts/testSelection.test.mjs` (8) and `scripts/buildDecision.test.mjs` (2). The review gates run the `node` test project only, and `*.test.mjs` files belong to the `dom` project. So prepare is the first run that sees them.
4. **The entry copy of spec edits conflicts with main.** A ticket worktree starts with a copy of the spec session's pending edits. When another ticket lands a newer version first, the rebase stops on a file the ticket never edited. Seven of eight traced spec-file conflicts were of this kind.
5. **The workflow doc is loaded whole.** Every ticket reads 33 KB of workflow text. Two thirds of it is refusal tables that a ticket needs only when that refusal happens.

Two more costs have no proved cause yet: reruns after a red that stay full length, and typecheck runs over 60 s. The run log cannot answer either today, because it does not record what failed, why the selection was full, or when main moved.

## Solution

- **Prepare looks at main before each gate.** When main moved in a way that can change a verdict, prepare rebases and starts its gates again by itself, under the lock it already holds.
- **The three racing tests are fixed at the cause.** No test gets a second chance to pass.
- **The review gates run the two guard tests by name.**
- **Prepare gives back the carried spec files the ticket never touched,** so they cannot conflict.
- **The workflow doc holds the usual path only.** Each refusal prints its own next step.
- **The run log records what an audit needs,** and the audit becomes a kept script.
- **Two text rules:** ticket planning gives each ticket its own registry file, and the Implement protocol tells a ticket to batch its reads.

The effort closes with a repeat of the audit after 50 or more tickets.

## Rulings

| # | Ruling |
|---|---|
| Q3 | No commit lease after a main-checkout gate run. The check before each gate is enough. |
| Q8 | The session baseline (about 100k tokens at the start of every session) is out of scope. |
| Q10 | A test that fails and then passes with no edit goes to a kept list beside the run log, outside git. The audit prints it, and the spec session brings it to the user for triage. Nothing is ticketed by itself. |
| Q14 | The workflow doc shrinks to the usual path. The command that refuses prints the next step. |
| Q15 | Prepare Speed ruling Q3 stands: a moved main voids the pass record. The run log records the selection reason first, and the question reopens only on that data. |
| Q16 | A protocol rule tells tickets to batch reads in one call. No hook enforces it. The repeat audit measures it. |
| Q18 | Prepare restarts in place at most 3 times in one run. The next move refuses with `main moved`. |
| Q20 | The effort closes with a repeat audit after 50 or more tickets. No numeric target is set now. The run log carries a counter per mechanism. |
| Q21 | No rerun for a failed test beyond the timeout rerun. Test Sweep ruling Q35 stands. The three racing tests get fix tickets. |
| Q22 | Prepare checks main before each gate. It kills no running gate. A move during the test gate still refuses at the landing step, as today. |
| Q23 | No merge rule for add-only conflicts. Ticket planning gets a rule: one registry file per ticket. The next effort outside translation work is counted for conflicts before anything is built. |
| Q24 | The review keeps two reviewers for every diff. Settled on the count of ticket 10: on diffs of 200 lines or fewer, 20 of 24 tickets had a used finding, and the spec reviewer had one in 9. The numbers are in `docs-internal/notes/ticket-flow-speed/reviewer-findings.md`. |
| Q25 | No lint ticket: a ticket that edits a file the lint config imports correctly lints everything. The typecheck runs over 60 s get a research ticket. |
| Q26 | No second gate lane now. The queue is measured again in the repeat audit. |
| Q27 | Prepare restores only the carried spec files the ticket never touched, and resets their kept text. A file the ticket also edited stops on a conflict as today. |
| Q28 | The review gates add `scripts/testSelection.test.mjs` and `scripts/buildDecision.test.mjs` by name, after their run time under the lock is measured. |
| Q29 | Tests use three existing seams: the prepare command on temp git repositories, the gate run log line, and the test gate on a temp vitest project. |
| Q32 | The test gate takes a repeatable `--also <file>`. The named files run in a second vitest call after the selection run, with no project filter, and the gate is red when either call is red. A named file the selection run already ran is not run again; the gate reads that from the first run's report, with no extra listing pass. A named file is never skipped by a narrowed rerun. The final failed-test block and the gate note cover both calls. `--plan` appends the named files; `--list` refuses `--also`. A branch without the option exits 2 on that gate, with no fallback. (Ticket 06 question) |
| Q33 | "Measured under the lock" in Q28 means measured with no other gate run active: wait for the queue with the gate command's `--wait`, time 5 runs of each file, and say whether a gate run started meanwhile. The runs hold no lock. The seconds the option adds to a real review run come from the run log after the landing. (Ticket 06 question) |
| Q34 | The gate note is one JSON object in a file the runner names through the environment, and it sits under a `note` key in that gate's entry. A note that is missing changes nothing. A note that is unreadable or over 16 KB is dropped, and the entry says so with `noteDropped`, so an audit reads it as missing data. The runner shortens every path in a note to its last part. (Ticket 01 question) |
| Q35 | Note fields. Test gate: `failed` (at most 20 `file > test` names) and `failedCount` on a red run, `selection` (the line the gate prints), `rerunGreen`. Lint gate: `lintAll` when it ran on every file. (Ticket 01 question) |
| Q36 | A run log line gains `tree`, the tree of the gate's checkout, only when that checkout was clean at the start. A main-checkout run has none. A test goes to the flaky list when the latest earlier line of the same branch has the same `tree` and the same gate command, noted the test as failed, and the gate is green now. A test the timeout rerun turned green is not listed. The list is `flaky-tests.jsonl` beside the run log, one line per test with the UTC date, the branch and the test. (Ticket 01 question) |
| Q37 | For the racing tests, "load" is the gate's own condition: the file in one vitest run with its neighbor test files at the repo's worker limit. Another load, such as parallel copies of the one file, counts only when it turned the test red before the fix; the 50 green runs then use that same load. No CPU burner. (Ticket 07 question) |
| Q39 | A race that load does not reproduce may be reproduced by timing set inside the test process, such as a delayed reply. That counts as the reproduction, and the same setup proves the fix. (Ticket 07 question) |
| Q40 | Measured: each guard test file takes 20 to 24 s alone, of which about 15 to 18 s is vitest startup; one cold run took 30.2 s. The 30 s limit was there to keep expensive tests out, and these are not, so the ticket goes on. It records the seconds of the two files in one vitest call, which is the cost a review run pays. (Ticket 06 question) |
| Q41 | A racing-test ticket first checks whether a commit after the recorded reds already fixed the race. When it did, the ticket lands as a record: the cause, the fixing commit, the pre-fix copy red under the reproduction, and the current test green under it. The reproduction stays in the test as a permanent case when it adds little run time, so the test goes red if the race returns; the ticket states the seconds. `GameViewer.uiLanguage` was fixed by 7dbf323ef on 2026-12-06, and every recorded red is older. (Ticket 07 question) |
| Q42 | Prepare's own run log fields are named `firstMove` (seconds from the lock to the first move of main, absent when main did not move), `restarts` (a count, 0 included) and `specGivenBack` (a count, 0 included). Tickets 03 and 04 write them and the audit reads them. (Ticket 02 question) |
| Q43 | The audit takes a date or a UTC time at each end of its range. It prints the flaky list file, and beside it the transcript measure: a red prepare followed by another prepare with no edit, shell write, commit or amend in between. Conflicts by file come from the prepare output in the transcripts. (Ticket 02 question) |
| Q44 | A move seen after a gate of the same pass went red causes no restart. The pass finishes and refuses on the red gate, as today. (Ticket 03 question) |
| Q45 | At a check, the move probe runs on the ticket's commit replayed onto the new main, because the probe reads the import graph from disk. When the probe clears the move, the old head goes back and the rest runs as today; when the old head cannot go back, prepare restarts on the new main. A replay conflict counts as a move that needs a restart. Prepare looks once per main commit. A cleared move prints nothing at the check. (Ticket 03 question) |
| Q46 | The gate entries of a pass that a restart left stay in the line with `restart`, the number of that restart from 1. The flaky list ignores them. `tree` is the tree of the last pass. `firstMove` uses the time main's ref moved, from its reflog, and falls back to the time prepare saw the move. It counts every move seen under the lock, cleared or not, the one seen at the landing included. (Ticket 03 question) |
| Q47 | `GameDataContext.saveFailure` showed a product fault: a save that starts before the world's Supporter Copy marker is read stores the world but skips the library write-back. The fix is in the product: the save reads the marker itself when it is still unread, for the world the save started on, and a failed read means a plain world, as the load does today. The delayed-reply case stays in the test. A changelog entry is written only when the fault is in a released build. (Ticket 08 question) |
| Q48 | Details of Q27. A carried file is "carried only" when its text at the branch head equals its kept text; any other text keeps the file as today, so a wrong verdict never drops an edit. Giving a file back drops its kept entry, so the carry after the rebase treats it as a file never taken. The conflict check before the queue leaves carried-only files out of the commit it replays, and the branch itself changes only where prepare squashes: under the lock before the squash, before each restart's squash, and on the conflict stop that the check before the queue starts. `specGivenBack` counts distinct files over the whole run. A move seen only at the landing step is not covered: a spec conflict there refuses with `main moved`, and the next prepare gives the file back. (Ticket 04 question) |
| Q49 | Details of Q14. Each refusal prints its own next step, and that step is what the doc's row says today: where the doc and the printed text disagree, the doc wins. So a peer's staged edit, an untracked file the commit adds, an overlapping edit, a claim file with other changes and a detached main HEAD print "Stop and ask the user" with the path, and never tell the session to commit, unstage, move or delete a peer's file. The exit hook no longer adds the same `Recover:` steps to every `Not landed`; only `main moved` keeps the steps through prepare. A git failure at the exit prints its own `Recover:` line: fix what git names, enter the worktree, and exit again with no new prepare. A fixed next step is allowed when it joins a line that names a path, sha or branch; a constant line alone is not added. The second file is `implement-reference.md`. The claim output names it for a target-branch ticket and an other-repository ticket, and so does each refusal whose next step is in that file; usual-path lines do not. Test-gate rows and rows that only say "nothing to do" leave the doc with no new output, and the test gate's code does not change. The rule to edit a carried file only when the ticket needs to stays in the doc, in the step rules. (Ticket 05 question) |
| Q50 | Typed catalog keys stay in the gate's typecheck. The key check does not move out, so a full recheck after an edit to the English catalog or `@/types` is correct work. A TypeScript 7 spike is a finding for the triage at the close. (Ticket 11 result) |
| Q38 | A racing-test fix adds no product code that exists only for a test. When a test reads too early, it waits on what a player can see. When the wait is wrong because the product shows a control as ready while a turn runs, that is a product fault, and the product is fixed. (Ticket 07 question) |

## User Stories

1. As a ticket session, I want prepare to notice a moved main before it starts a gate, so that I do not wait for gates whose result cannot land.
2. As a ticket session, I want prepare to rebase and start its gates again by itself, so that a moved main costs no turn of mine and no second wait in the queue.
3. As a session in the queue, I want a prepare to restart at most 3 times, so that one ticket cannot hold the lock without limit.
4. As a ticket session, I want the output to say that prepare restarted and over which commits, so that a longer prepare is explained.
5. As the author, I want a move that only touches inert paths, or that the move probe clears, to cause no restart, so that harmless commits cost nothing.
6. As the author, I want a restart to fold the changelog fragment and carry the spec edits correctly, so that a restarted prepare lands the same commit a fresh prepare would.
7. As the author, I want prepare to kill no running gate, so that no orphaned test process holds worktree files or starves the next run.
8. As the author, I want the three racing tests fixed at their cause, so that a red test always means a real fault.
9. As the author, I want each race proved by a test that goes red when the race is put back, so that the fix is not a guess.
10. As the author, I want no test to pass on a second try that the gate grants by itself, so that load and order stay part of what a test proves.
11. As a ticket session, I want the review run to include the two guard tests, so that I see a missing list entry before prepare.
12. As a session in the queue, I want the review run to stay short, so that the added tests do not lengthen every wait.
13. As a ticket session, I want a spec file I never edited to stay out of my rebase, so that the spec session's later edits cannot stop my landing.
14. As the spec session, I want my pending edits to land once and whole with the next ticket, so that no ruling is dropped or doubled.
15. As a ticket session, I want my own edit to a spec file kept and a real conflict in it shown, so that my work is never thrown away.
16. As a ticket session, I want to read only the usual path of the workflow, so that I spend fewer tokens on every request.
17. As a ticket session, I want each refusal to print what to do next, so that I need no table to recover.
18. As a ticket session, I want a rule to batch my reads, so that I make fewer requests.
19. As the spec session, I want ticket planning to give each ticket its own registry file, so that parallel tickets of one effort do not conflict.
20. As the author, I want the run log to name the failed tests of a red run, so that an audit can rank them without transcripts.
21. As the author, I want the run log to say why a test run used the full selection, so that the full reruns after a red can be explained.
22. As the author, I want the run log to say when main moved and how often prepare restarted, so that the main check can be judged.
23. As the author, I want the run log to say when lint ran on every file, so that a slow lint is not mistaken for a fault.
24. As the author, I want a test that failed and then passed with no edit on a kept list, so that I can triage it.
25. As the author, I want the audit as a kept script with the same measures as this spec, so that the repeat audit is one command.
26. As the author, I want to know what each reviewer finds by diff size, so that a one-reviewer rule rests on numbers.
27. As the author, I want to know why some typecheck runs take over 60 s, so that the cause can be fixed or accepted.
28. As a maintainer of the hooks, I want every new prepare rule proved by a test that goes red when the rule is removed, so that the rules stay honest.

## Implementation Decisions

Two repositories change. The prepare command, the gate runner, the landing, the spec carry and the workflow doc live in the global hooks folder, which is its own repository with its own tests. The audit script is a new file there too, so it serves every repository that uses the workflow. The test gate, the review gate list, the three tests and the Implement protocol live in this repository. Each ticket names its repository.

### Main check before each gate

- Before prepare starts each gate, it reads the main branch again.
- A move by commits on inert paths only changes nothing: the landing step rebases over it, as today.
- A move that the move probe clears changes nothing either: the landing step rebases and reruns the review gates, as today.
- Any other move makes prepare rebase the ticket's commit onto the new main and start its gate list again from the first gate. It keeps the lock and its place.
- A restart reads the unit's state again. The changelog fragments an earlier pass folded in, and the carried spec text, come from the state as it is at the restart.
- A rebase conflict at a restart stops as a conflict does today.
- Prepare counts restarts. After 3, the next move that needs one refuses with `main moved`.
- Prepare prints one line per restart: the commit count and the new main.
- A move during a gate is seen before the next gate, or at the landing step after the last one.

### Racing tests

- One ticket per test file: `GameViewer.uiLanguage`, `GameDataContext.saveFailure`, `SortableTree`.
- Each ticket finds the race from runtime state, not from the source alone. The fix goes where the race is, in the test or in the product code.
- A fix adds no retry, raises no timeout, and removes no assertion.
- `GameViewer.uiLanguage` counts AI requests and sees 5 to 7 where it expects 7 to 8. The ticket says whether the product sends a different number of requests under load. That would be a product fault.

### Guard tests in the review gates

- The review gate list runs the two guard test files by name. The `node` project filter stays for the affected tests.
- The ticket measures both files under the lock first and records the seconds. A file over 30 s goes back to the spec session before it is added.
- The gate list in the main checkout is untracked, so the spec session flips it after the landing.

### Spec carry

- At prepare, a spec file is "carried only" when every change to it on the branch came from the entry carry.
- Prepare puts each carried-only file back to its text on the base, and resets the kept text for that file to match. The carry after the rebase then brings in the current pending edits.
- A file the ticket also edited is left as it is and can stop on a conflict, as today.
- The landing's merge of pending spec edits uses the same kept text, so it must see the reset.

### Workflow doc

- The doc keeps the six steps, the rules for every step, the shell limits and the commit forms.
- Each refusal in the claim, the worktree setup, prepare and the exit prints its next step in its own output. The text varies with what happened and names the exact command.
- The refusal tables leave the doc once every row's next step is printed by the code. The run log reference moves to a second file that a ticket does not load.
- Target-branch and other-repository mechanics move to that second file too. The hook output names it when it applies.

### Run log

- A gate can hand the runner a small note for its log entry. The test gate notes the failed test names (capped at 20, with a count), the selection reason or the narrowed counts, and each test that the timeout rerun turned green. The lint gate notes when it ran on every file.
- A prepare line gains the seconds from the lock to the first move of main, the restart count, and the count of spec files given back.
- A line still holds no file content and no absolute path.
- A test that fails in one run and passes in the next run of the same branch on the same tree is appended to the flaky list beside the run log, with the date, the branch and the test name. The list is outside git, so it never leaves the main checkout dirty.

### Audit script

- One script reads the run log and the session transcripts of a date range and prints the measures of this spec: outcomes, prepares per ticket, red cost, queue waits, gate time per gate, wall time per phase, requests and tokens per phase, conflicts by file.
- It needs no gate log and no prepare output file, because the run log now carries those facts.

### Text rules

- Ticket planning: when two or more tickets of one effort add entries to the same registry file, each ticket gets its own file, or the tickets are ordered. The rule goes in the ticket planning doc.
- Implement protocol: a ticket reads several files or ranges in one call.

### Research tickets

- **Reviewer findings.** Count the findings of the standards reviewer and the spec reviewer in the 88 transcripts, by diff size and by whether the fold-in used them. The result goes to the user as one table.
- **Typecheck over 60 s.** Find what the 55 slow runs share. Four ran on the main checkout.

## Testing Decisions

A good test here checks what a session or a landing can observe: printed lines, the commit that lands, a run log line, an exit code. It does not check internal helpers.

- **Prepare, on temp git repositories,** as the prepare and landing tests in the hooks folder do today. Cases:
  - main moves before the second gate by a commit that reaches the ticket: prepare restarts and lands on the new main;
  - an inert move and a probe-cleared move cause no restart;
  - a fourth move refuses with `main moved`;
  - a restart after a changelog fold lands the entry once;
  - a carried-only spec file never conflicts, and the pending edit lands once;
  - a spec file the ticket edited keeps the ticket's edit and still conflicts when it should;
  - the landing merges a later pending edit against the reset kept text without loss or duplicate;
  - each refusal's output names its next step.
- **Run log line.** Prior art: the gate runner tests. Cases: a red test run carries its failed names; a full selection carries its reason; a restart count and a move time appear; a line holds no absolute path.
- **Test gate, on a temp vitest project,** as the runner's tests do today. Cases: the note holds the failed names and the selection reason; a failure that is not a timeout gets no rerun.
- **Racing tests.** Each fix is proved by putting the race back and seeing the test go red, then by repeated runs under load on the fixed tree. The ticket records the run count.
- **Every new prepare rule** has an entry in the hooks' mutation lists.
- The research tickets and the text rules ship no test.

## Out of Scope

- **A rerun for failed tests.** Test Sweep Q35 stands (Q21).
- **Killing a running gate** to restart sooner (Q22).
- **A commit lease** for main-checkout sessions (Q3).
- **A merge rule for add-only conflicts** (Q23). 26 of 35 conflicts came from the translation efforts, and October had none in 31 landings.
- **A one-reviewer review** for small diffs (Q24). The findings were counted, and two reviewers stay.
- **A second gate lane** (Q26).
- **Narrowing the lint** after a lint config edit (Q25).
- **Keeping the pass record across a moved main** (Q15).
- **The session baseline context** (Q8). A separate look covers it.
- **The size of the test selection and the view test cost.** Those belong to Test Sweep and View Test Cost.

## Further Notes

**How the claims were checked.** An adversarial review and a mediator checked the first plan against the code, the run log and the transcripts. Three first claims did not hold and are not in this spec: that most red prepares were flaky (10 of 34 were), that slow lint was a cache fault, and that an add-only merge would resolve the measured conflicts.

**Not verified.**

- The harm from orphaned test processes after a killed gate was not tested. Q22 avoids the question.
- The risk to the landing's spec merge comes from reading the code, not from a replay. The spec carry ticket adds the test.
- The times of the main moves use committer dates.
- The cause of the full-length reruns after a red is unknown. Four of them had no main commit in between.

**Expected saving.** The main check removes the 1 to 10 minutes of gates after a move in 3 of the 4 measured cases, and the rerun and second queue wait in each. The three test fixes remove about 7 red prepares in 3.5 days, at about 10 minutes of gates and 7 minutes of queue each. The guard tests remove about 10. The spec carry removes about 13 conflict stops. The doc split saves about 5k tokens on each of about 170 requests per ticket.

**What building learned.** The rulings table holds each decision. These facts changed after the sections above were written, and the sections were left as first written.

- **Audit numbers.** The kept audit script counts a ticket session by a stricter rule than the first audit. For the same window it finds 74 ticket sessions, and 44 of 79 tickets need two or more prepares. The prepare outcomes are the same.
- **Racing tests.** Two of the three were fixed before this spec: `GameViewer.uiLanguage` by 7dbf323ef and `SortableTree` by 73e4cac48. Ticket 07 landed as a record with no permanent timing case, because the case costs 4.9 s per run and proves little. Ticket 09 added a file-level cleanup and one guard case. The request-count lead for `GameViewer.uiLanguage` in "Racing tests" was wrong. Only `GameDataContext.saveFailure` was a live fault, and it was a product fault (Q47), present in v3.9.0.
- **Guard tests.** The two files add about 10 s to a review run (43 s against 33 s).
- **Spec carry.** Prepare drops the kept text of a file it gives back; it does not reset it to the base's text (Q48).
- **Workflow doc.** The doc was 36.6 KB when ticket 05 started and is 10.5 KB now. `implement-reference.md` holds the rest.
- **Gate note limit.** 16 KB, not the 4 KB first proposed: 20 long test names and the selection line can pass 4 KB.
- **Typecheck over 60 s.** The slow runs are full rechecks after an edit to a hub file: the English catalog with its typed keys, or `@/types`. The trigger of each run is inferred, because the log held no tree before 2026-12-07. Q50 keeps the typed keys.
- **A move during a gate.** Q22 says a move during the test gate refuses at the landing step. The test gate is the third of four gates, so prepare sees that move before the build gate and restarts. Only a move during the last gate refuses at the landing step.
- **Repeat audit.** The user closed the effort before the Q20 audit. It is a backlog line, and it also measures Q16 and Q26.
- **Main check.** No real prepare met a moved main between the landing of ticket 03 and the close. The restart is proved by tests only.
- **Full-length reruns after a red.** Still open. The first noted run says the recorded run had a different base.
- **Hook tests.** This repository's gates do not run them. Each hooks ticket ran them by file, and the spec session ran them again before each commit in the hooks repository. The full mutation runs were not repeated after tickets 01, 03 and 05. The close review found 7 mutation anchors that ticket 05 left stale, and repointed them; each is killed by its test.

**Findings for triage.**

- A TypeScript 7 spike for the typecheck time. The saving was not timed.
- The spec reviewer's used-finding rate is low (107 of 870 findings), and its findings are overcounted about 2 times.
- Ticket 03: a move the check cannot replay for a reason that is not a conflict goes to the landing's `main moved` refusal. And the landing's rebase reads a held file as removed, the blind spot the check's step back fixes for itself.
- Ticket 05: no test reads the next step of the refusals that need git itself to fail.
- Ticket 08: the fallback marker read for a save whose world id differs from the in-flight read has no test.
- The audit prints 28 conflict stops from transcripts against 35 in the run log. The gap is not traced.

- A docs-only commit (`GLOSSARY.md`, `docs/adr/`, specs) caused one `main moved` refusal. Whether those paths can be gate-inert is open: some tests read docs.
- `App.surfaceRoutes.shell.test.tsx` caused 3 real red prepares. It is a `dom` test, so the review run cannot see it.
- The evidence window is 3.5 days, and five efforts make up 86% of its prepares.
