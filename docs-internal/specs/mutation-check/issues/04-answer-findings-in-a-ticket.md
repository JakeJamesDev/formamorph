# 04: Answer Findings in a Ticket

Status: done
Blocked by: 03 — Run the Check on server-pc
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because it changes a landing hook: prepare reads the answers, and a mistake there can stop or spoil every ticket's landing.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q1, Q2, Q5, Q12, "Answers", "Docs")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly and stages by name. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The check becomes a step of every ticket. The agent answers each finding in the ticket, retries the findings it fixed, and prepare counts the answers.

- The runner is `mutation_check.py` in the hooks folder. It stores the findings in `<slug>.mutation`, and a landing deletes that file, so prepare reads it before then.
- A retry runs on server-pc like a first run, with the same queue and limit. A retry that did not run, or stopped early, leaves its answers unproven and says so.
- `--again` retries the stored findings only, and proves `test` and `tested-elsewhere` answers.
- The answers are a third list in `## Landed`, **Mutation check**, with the five answer forms of the spec.
- Prepare adds the counts to the log once, after its gates pass. It prints unanswered findings.
- The implement workflow doc and the Implement protocol get the step, in both repos' copies of the protocol. A repo without a `mutationCheck` entry skips it. This is the switch that starts the check for all tickets, so it goes in last.

## Acceptance criteria

- [x] `--again` runs only the stored findings. A fixed test makes its answer proven. (`test_only_the_stored_findings_run_and_a_fixed_test_proves_its_answer`, and the real retry below)
- [x] A `tested-elsewhere` file that catches the fault makes its answer proven. One that does not leaves it unproven, and the report says so. (`test_a_named_file_proves_its_answer_only_when_it_ran_for_the_caught_fault`, and M3 of the real retry)
- [x] A finding whose line changed reads "changed since" and is not retried. (`test_a_finding_whose_line_changed_is_not_retried_and_loses_its_proof`)
- [x] A finding for unreached lines is proven when the tests reach all of them. A fault still missed there becomes a new finding. (`test_unreached_lines_are_proven_once_all_are_reached_and_a_miss_there_is_a_new_finding`)
- [x] Prepare lands a ticket with answered, unanswered and wrongly written answers. It prints the last two and never refuses because of them. (`test_a_ticket_with_answered_unanswered_and_wrongly_written_findings_lands_and_logs_the_counts`)
- [x] When prepare runs twice, or its gates fail first, each answer is counted once. (`test_the_answers_count_once_after_green_gates_and_a_late_answer_makes_a_new_full_line`)
- [x] A broken or missing findings file does not stop a landing. (`test_a_broken_or_missing_findings_file_or_a_log_that_refuses_the_line_does_not_stop_a_landing`)
- [x] A ticket whose code is in another repo reads its answers from the checkout that holds the ticket. (`test_the_mutation_answers_are_read_from_the_checkout_that_holds_the_ticket` for prepare, `test_a_ticket_held_in_another_checkout_is_read_there` for `--again`)
- [x] The log line of prepare has the counts per answer and fault type, and how many are proven. (the same landing test asserts the line, and that it holds no path or code)
- [x] Existing prepare and landing tests pass with no change to their assertions. (the diff of the test files only adds lines; times under Tests)
- [x] The docs tell the session to start the check when the gates are green, start the review, wait for both, and fold in both before prepare. (read in `implement-workflow.md` step 4 and in steps 4, 6 and 7 of both protocols)

For you: the first ticket after this one is the first real use in a ticket worktree. Tell the spec session its number, so that it can read that check.

Also for you: after about 30 tickets, read the log with the spec session: findings per ticket, the share of each reason, and minutes per run.

## Landed

Commit `8f9105b` in `~/.claude`, not pushed. The two protocol files are edited in place, because git excludes them.

- `mutation_check.py --again` retries the stored findings with the lane, queue and limit of a first run. It prints one result per finding, and `proven` or `not proven` per answer.
- `mutation_answers.py` is new. It reads the findings and the answers, and it logs prepare's line.
- Prepare calls it after its gates pass and before the landing. The call is inside a guard, so an error is one printed line. It writes only the findings file and the log, never the ticket's state.
- Prepare's log line has `"kind": "answers"`, with `answers` (answer, then fault type) and `proven`. A retry's line has `"kind": "retry"`.
- It follows the spec's rulings of 2026-12-29: full counts per line with the last line valid, own counts for wrongly written and "changed since", and the named file must have run.
- An answer line can carry a bullet, bold text or a link. A second answer for one finding, or an answer for an unknown number, counts as wrongly written.
- Two findings can be on one line, but the command retries one fault per line. The report then says to run `--again` once more, and the other finding goes first.

### Real retry (server-pc, Formamorph's command, scratch clone)

| Run | Command | Whole run | Result |
|---|---|---|---|
| First check | 4.7 s | 44.9 s, with the install | 3 findings: 1 for an unreached line, 2 missed faults |
| `--again` after the test fix | 4.8 s | 12.0 s | 3 of 3 caught: 2 `test` and 1 `tested-elsewhere`, all proven |

Prepare then landed that ticket in the clone and printed `3 findings: 2 test (2 proven), 1 tested-elsewhere (1 proven)`.

### Tests

- 14 new tests: 10 for the check, 3 for prepare, 1 for a ticket in another repo.
- The prepare, landing, cross-repo, target-branch and check suites: 278 tests, 210 s on 6 workers (1,207 s summed).
- 239 put-back bugs for prepare and 51 for the check each fail their test. The landing and target-branch scripts pass too.
- One pattern in `verify_prepare.py` ("warnings print") matched no text any more and stopped that script. It has its new text.
- **One full run of all hook tests had 3 failures.** It used 12 workers for 286 s, beside the scratch clone and the real check. Two were prepare tests, `test_second_prepare_folds_the_branch_fragment_over_the_saved_one` and `test_second_prepare_after_main_moves_keeps_one_commit`. The third is a speed limit in `test_memory_lint.py`. All three passed alone and in every later run. Load is the probable cause, not proven. Neither prepare test has a findings file, so the new code only looks for one and returns.

### Not verified

- A check, a retry and a count in a real Formamorph ticket worktree.
- `--again` for a ticket whose code is in another repo, on the server. Only the tests cover it.

### For you

- The first ticket after this one is the first real use in a ticket worktree. Tell the spec session its number, so that it can read that check.
- After about 30 tickets, read the log with the spec session: findings per ticket, the share of each reason, and minutes per run.
- A ticket branch that started before `22898a345` has no check command, so its check ends as "not run: tool error". It can land as before.
- The scratch clone's two server folders are in the server's trash, about 1.3 GB, as `mutation-lane-MutationRetryScratch-work` and `mutation-lane-MutationRetryScratch.git`. You can delete them there.
- `CLAUDE.md` and `AGENTS.md` need no new line.
