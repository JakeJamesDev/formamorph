# 05: Limits From a Solo Sample

Status: ready-for-human
Blocked by: 04
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a measurement with a stated method, and one more entry of the kind ticket 03 made.
Spec: `docs-internal/specs/test-timing/spec.md` (Kinds and starting limits; Build order, step 2; Q16, Q19, Q22)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and then writes this ticket's `Status:` and `## Landed` here.

The limits rest on files that ran alone, not on suite times. FormamorphServer joins, with its own kinds and limits.

The sample takes at least 10 files of each kind in formamorph, or all of them where fewer are left. It takes none from the trial's files or from its check group. Before the run, the session gives a time and waits for the user's go-ahead.

## Acceptance criteria

- [x] The command works on a FormamorphServer test file, and no file in that repo changes.
  - Real run of `tests/scramble.test.js`: stamped, 23 tests, startup 519 ms. `git status` in the server repo was the same before and after.
- [x] A table in `## Landed` shows, for each kind and repo: the files sampled, the solo times beside the suite times, the limit before and after, and how many sampled files are over.
  - The table below.
- [x] The startup limit is set from the sample, for each kind.
  - The "Startup" column below.
- [x] A 2 s wait at the top level of a test file is over. Ticket 03 counts it as startup, so it is stamped until this limit exists.
  - Real run of a scratch file with a 2 s top-level wait: startup 2,023 ms, over for all three server kinds. For formamorph, `test_a_two_second_top_level_wait_is_over_for_every_shipped_kind` checks each limit against the smallest sampled startup plus 2 s.
- [x] The CPU use that means "not settled" is set from at least 5 files that ran on both a quiet and a busy machine. The busy runs come from real work on the machine, not from a stress tool.
  - 68 files ran quiet and 56 pairs ran at 80-89% CPU from other sessions' work. The data places no number between 40% and 79%, so 60% stays, by ruling 6.
- [x] The final limits are replayed over formamorph's history, scaled to solo times, and the number of tests and files over is reported.
  - The "History over" column below.
- [x] The user has approved the final limits, and the spec's table holds them.
  - Approved in the build session on 2026-12-23. The spec table holds the same numbers as `hooks/timing_repos.py`.

## Landed

`ea9b5bd` in `~/.claude`: Set Timing Limits From Files That Ran Alone.

**Results** (ms; limits are later test / first test in a file)

| Repo, kind | Files | Test time of the sample, solo / suite | Solo / suite ratio | Limit before | Limit after | Startup | Sampled files over | History over: tests, files |
|---|---|---|---|---|---|---|---|---|
| formamorph logic | 10 | 861 / 1,644 | 0.56 | 50 / 100 | 30 / 60 | 2,100 | 3 | 2.0%, 180 of 986 |
| formamorph script | 5 | 4,836 / 9,648 | 0.48 | 250 / 250 | 150 / 150 | 300 | 5 | 6.9%, 19 of 60 |
| formamorph scan | 10 | 4,162 / 6,417 | 0.76 | 500 / 500 | 400 / 400 | 800 | 3 | 3.9%, 4 of 25 |
| formamorph component | 10 | 7,223 / 10,519 | 0.63, first 0.81 | 300 / 700 | 200 / 600 | 2,500 | 3 | 8.1%, 173 of 883 |
| formamorph screen | 10 | 41,887 / 73,897 | 0.51 | 1,500 / 2,500 | 800 / 1,300 | 3,400 | 6 | 5.9%, 63 of 271 |
| server logic | 10 | 28,464 / 45,353 | 0.55 | none | 100 / 200 | 800 | 2 | 12.5%, 2 of 10 |
| server server, per 10 requests | 10 | 3,161 / 22,556 | 0.22 | none | 50 / 70 | 900 | 3 | 4.4%, 61 of 213 |
| server script | 3 | 5,100 / 16,974 | 0.30 | none | 350 / 350 | 800 | 0 | 2.6%, 1 of 3 |

**Sample**

- 68 files: every Nth free file in path order (formamorph), with the replay's `levelOf` for the kind.
- Two passes, plus a third run of the 26 files that had no quiet run. The solo number of a file is its fastest quiet run.
- Of the 5 formamorph script files, 3 start a child process.
- Server has no scan kind: no server file has source scanning as its main work.
- Startups left out as over 3x the kind's median: `artHarness.test.ts` (script), `localEngineImageDrop.test.ts`, `eslint.literal-guard.test.ts` and `useResolvedWorld.playerName.test.tsx` (scan).
- The file list, raw results and scripts are in the spec session's shared notes folder, in `t05-sample/`. It is outside the repo and may not last.

**Choices the user approved**

- **Screen startup 3,400.** Healthy screen files start in 1,411 to 4,837 ms, so 5 of 10 sampled files are over. A 2 s top-level wait stays caught.
- **Server logic 100 / 200.** The spec's 5% rule gives 500 / 500, because one image file (`watermark`) holds the slow tests.

**Change beyond the ticket.** When every run is over, a run inside the startup limit now counts over a faster one outside it. A file total holds no startup, so a cold first run could hide a slow test. The spec's "lowest file total" line does not say this yet.

**Checks**

- `hooks/run_tests.py test_time_test`: green in 11 s on 4 workers, 41 s summed.
- `MUTATION_ALL=1 hooks/verify_time_test.py`: all 108 planted bugs caught. The run took about a minute. Coverage is 532 of 542 lines in `time_test.py` and 94 of 95 in `timing_misses.py`.
- One reviewer read the diff. Its code defect and test gap are fixed. No second review followed.

**For the next tickets**

- **Ticket 06.** Screen files will often be over on startup alone. New screen files will open startup misses.
- **Ticket 06.** A server `--amount` counts tens of requests. `--amount 20` for a 20-request test gives 10 times the right limit, and the help text does not warn of it.
- **Spec text.** Under "Kinds and starting limits", the bullets still name a server `scan` kind, give "900 ms / 1,300 ms" for 3 renders, and say startup has no limit. "Further Notes" still lists startup and busy CPU as not checked.

