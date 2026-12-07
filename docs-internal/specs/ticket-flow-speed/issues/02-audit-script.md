# 02: Audit Script

Status: ready-for-agent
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

- [ ] One command prints every measure in the list for a date range.
- [ ] On the run log lines of 2026-12-04 to 2026-12-07 it prints 36 red prepares and 4 main moves, as the spec states.
- [ ] A test feeds a small made-up run log and transcript and checks the outcome counts, the request count per phase and the edit count between two prepares, with a shell edit and an amend in the sample.
- [ ] A run log line without the new fields is reported as missing data.
- [ ] The file holds no absolute user path (a test reads the source for one).
- [ ] The `## Landed` section lists every new file in the hooks folder and gives the script's run time on the December range.
