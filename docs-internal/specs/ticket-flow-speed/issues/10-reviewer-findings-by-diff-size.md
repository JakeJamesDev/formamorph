# 10: Reviewer Findings By Diff Size

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Research with a clear method and the transcript reader of ticket 02. No gate checks the result, so it stays on the default model.

## What to build

Research. Count what each of the two review subagents finds, so that the one-reviewer question (Q24) rests on numbers. The review is 31% of ticket cost, and nobody has measured what each reviewer adds.

- Use the transcript reader of ticket 02. Sample: the ticket sessions of 2026-12-04 onward, 80 or more.
- Per ticket: the changed lines outside `docs-internal/` and the changelog; the findings of the standards reviewer and of the spec reviewer; for each finding, whether the fold-in changed code for it.
- Report by diff size band (100 or fewer, 101 to 200, 201 to 400, over 400): tickets, findings per reviewer, findings used per reviewer, and tickets where only one reviewer had a used finding.
- State how a finding and a "used" finding were counted, and check 10 tickets by hand against the script.
- Write the result to `docs-internal/notes/ticket-flow-speed/reviewer-findings.md`. Make no recommendation beyond what the numbers show, and change no workflow file.

## Acceptance criteria

- [x] The notes file holds the table by diff size band for 80 or more tickets. 111 tickets (75 formamorph, 36 server), one table for both repos and one per repo.
- [x] The counting rules are stated, and 10 hand-checked tickets are listed with the script's count and the hand count. Checks 6 to 10 were read after the script was frozen.
- [x] The file says in how many small-diff tickets a single reviewer would have missed a used finding. For 100 lines or fewer, 101 to 200, and both together, from the script and from the hand checks.
- [x] No workflow or hook file changes. The branch adds the notes file and edits this ticket only; the script stays outside the repo.

## Landed

**Not verified**

- None.

**For you**

- Before using the spec-reviewer numbers, read the hand checks in [reviewer-findings.md](../../../notes/ticket-flow-speed/reviewer-findings.md): spec findings are overcounted about 2×, and spec "used" matches the hand count in total but not per ticket.
