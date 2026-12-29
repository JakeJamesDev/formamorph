# 04: Answer Findings in a Ticket

Status: ready-for-agent
Blocked by: 03 — Run the Check on server-pc
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, because it changes a landing hook: prepare reads the answers, and a mistake there can stop or spoil every ticket's landing.
Spec: `docs-internal/specs/mutation-check/spec.md` (Q1, Q2, Q5, Q12, "Answers", "Docs")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly and stages by name. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The check becomes a step of every ticket. The agent answers each finding in the ticket, retries the findings it fixed, and prepare counts the answers.

- `--again` retries the stored findings only, and proves `test` and `tested-elsewhere` answers.
- The answers are a third list in `## Landed`, **Mutation check**, with the five answer forms of the spec.
- Prepare adds the counts to the log once, after its gates pass. It prints unanswered findings.
- The implement workflow doc and the Implement protocol get the step, in both repos' copies of the protocol. A repo without a `mutationCheck` entry skips it. This is the switch that starts the check for all tickets, so it goes in last.

## Acceptance criteria

- [ ] `--again` runs only the stored findings. A fixed test makes its answer proven.
- [ ] A `tested-elsewhere` file that catches the fault makes its answer proven. One that does not leaves it unproven, and the report says so.
- [ ] A finding whose line changed reads "changed since" and is not retried.
- [ ] A finding for unreached lines is proven when the tests reach all of them. A fault still missed there becomes a new finding.
- [ ] Prepare lands a ticket with answered, unanswered and wrongly written answers. It prints the last two and never refuses because of them.
- [ ] When prepare runs twice, or its gates fail first, each answer is counted once.
- [ ] A broken or missing findings file does not stop a landing.
- [ ] A ticket whose code is in another repo reads its answers from the checkout that holds the ticket.
- [ ] The log line of prepare has the counts per answer and fault type, and how many are proven.
- [ ] Existing prepare and landing tests pass with no change to their assertions.
- [ ] The docs tell the session to start the check when the gates are green, start the review, wait for both, and fold in both before prepare.

For you: after about 30 tickets, read the log with the spec session: findings per ticket, the share of each reason, and minutes per run.
