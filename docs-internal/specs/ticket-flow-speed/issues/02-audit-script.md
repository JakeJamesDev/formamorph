# 02: Audit Script

Status: ready-for-human
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A clear-scope port of working scripts in `.scratch/ticket-flow-speed/`. No gate checks its numbers, so it stays on the default model.

## What to build

One script prints the measures of the spec for a date range, so the repeat audit (Q20) is one command.

- **Inputs, all as arguments:** the gate run log, the folder of session transcripts, and a date range. The script holds no user path and no user name.
- **Measures:** prepare outcomes; prepares per ticket; red cost in gate and queue minutes; failed tests ranked; queue waits by holder kind; time per gate with the count over 60 s; main moves and restarts; spec files given back; wall time per ticket phase; requests and tokens per phase with the review subagents apart; conflicts by file; the flaky list.
- It reads the run log fields of ticket 01 and needs no gate log and no prepare output file. A field that an older line lacks is reported as missing, not as zero.
- Ticket sessions are found by their `/implement` prompt, and a request is counted once per request id.
- The working scripts of the first audit are in `.scratch/ticket-flow-speed/` (`audit.py`, `report.py`, `deep.py`, `flaky.py`, `conf.py`, `last.py`). Port what they measure. One known fault to fix: `flaky.py` counts only Edit and Write calls as edits, so it misses shell edits and amends.
- The script's header says how to run it.

This ticket owns the transcript reader. Ticket 10 uses it.

**Where the code lives.** The script and its test are new files in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

## Acceptance criteria

- [x] One command prints every measure in the list for a date range. Ran on the December range; each measure has its section in the output.
- [x] On the run log lines of 2026-12-04 to 2026-12-07 it prints 36 red prepares and 4 main moves, as the spec states. With `--to 2026-12-07T08:25Z` (Q42): 159 prepares, 75 landed, 36 red, 35 conflict, 7 not landed, 4 main moved; red cost 393 gate min and 257 queue min.
- [x] A test feeds a small made-up run log and transcript and checks the outcome counts, the request count per phase and the edit count between two prepares, with a shell edit and an amend in the sample. `test_counts_outcomes_requests_and_edits`: a `sed -i` and a `git commit --amend` count, a scratch redirect and `git status` do not.
- [x] A run log line without the new fields is reported as missing data. `test_a_line_without_the_new_fields_is_missing_data`, in the JSON and in the printed line.
- [x] The file holds no absolute user path (a test reads the source for one). `test_the_source_holds_no_absolute_user_path`.
- [x] The `## Landed` section lists every new file in the hooks folder and gives the script's run time on the December range.

## Landed

**Hooks folder files added** (not committed there; the spec session commits them):

- `~/.claude/hooks/ticket_audit.py`: the audit script and the transcript reader (`ticket_sessions`, `Session`, `requests`, `is_edit`) for ticket 10.
- `~/.claude/hooks/test_ticket_audit.py`: 8 tests, 1.8 to 2.7 s (3.0 s wall).

**Run:** `python ~/.claude/hooks/ticket_audit.py --log <repo>/.git/ticket-worktrees/gate-runs.jsonl --transcripts <claude projects folder> --from 2026-12-04 --to 2026-12-07T08:25Z`, and `--json` for the measures as JSON. The December range runs in 12 to 19 s.

**How it counts**

- A ticket session is a transcript whose first `/implement <path>.md` prompt falls in the range. The window has 74, not the spec's 88: the first audit also took sessions claimed on 2026-12-03 that ran into the window.
- Phases: explore to the first edit, build to the first gate command, review to the first prepare, prepare to the session end. A request counts once per request id, in the phase it was sent in. A subagent is a review subagent when the review phase started it or its description says review.
- An edit is an Edit or Write call outside the scratchpad, or a shell write: `sed -i`, a redirect outside `.scratch`, `cp`/`mv`/`rm`, `recycle.py`, and the git forms that change files (`commit`, an amend included, `apply`, `restore`, `checkout --`, `rebase --continue`).
- Queue waits go to the kind of run that held the lock meanwhile; time no line covers is `no line`.
- Gate entries with `restart` count apart as time lost to restarts, out of the gate time and the red cost (Q46). `restarts` and `specGivenBack` are missing on lines without them (Q43). `firstMove` is missing only on lines without `restarts`; on a newer line its absence means main did not move.
- Each gate's share of gate time is printed (the two test gate commands are 64% and 10%, the spec's 74% together). An `all` row gives requests and tokens per ticket: 173 requests, 39 M cache-read (the spec's 189 and 45 M came from 88 sessions).
- A line without `kind` counts as kind `missing`; an unparseable line or a flaky-list line without a date is counted, never fatal.
- Conflicts come from the prepare output a session read, inline or in its spilled tool results: 28 distinct stops in the window, against 35 `conflict` outcomes in the log. The gap is not traced. Known causes: stops in sessions claimed before the window, and two stops on the same file list in one session, which count once because sessions read the same output more than once.
- The transcript flaky table marks a row `main moved` from the main checkout's committer dates between the red prepare's end and the next prepare. Its ranking takes only rows whose next prepare landed with no edit and no main move.

**Mutations:** 14, each red: no `sed -i`, no git commit, a scratch redirect counted, quotes not stripped before the redirect check, requests not deduplicated, missing counted as zero, `firstMove` absence counted as missing, conflict stops not deduplicated, restart time in the gate time, restart time in the red cost, the no-edit ranking taking any next outcome, a time offset ignored, a null `gates` crash, the `all` row dropped.

**Not verified**

- Failed-test ranking on real lines: every red line in the window predates ticket 01, so all 80 red gate entries print as missing names. The test covers a noted line.
- The flaky list: `flaky-tests.jsonl` does not exist yet. The test covers a made-up one.
- `firstMove`, `restarts`, `specGivenBack` and restart entries on real lines: tickets 03 and 04 have not landed.
- Line coverage: `coverage` is not installed, so it was not measured. The 14 mutations stand in for it.
