# 07: Compare the Two Machines

Status: ready-for-agent
Blocked by: 01 — Stop Godot on Every Exit; 05 — Show Server Times in the Slow List; 06 — Test Timing Tile; 09 — Run FormamorphServer Tests on server-pc
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it runs finished tools and reports numbers. The user makes the decision.
Spec: `docs-internal/specs/server-test-timing/spec.md` (Q3, Q4, "Calibration and limits")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The user gets a report that compares the two machines, with a proposed limit for each repo and kind on the server.

1. Time the missing files on the main PC, so that each kind has 10 files, or all of its files when it has fewer. This is about 60 files and 15 to 40 minutes. Say when you start and give the time.
2. Turn the worker on. It runs the calibration group, about 1 hour of idle time.
3. Write the report and stop. The user decides.

No server limit is set in this ticket, so the long list cannot start.

## Acceptance criteria

- [ ] Each kind of each repo has 10 files, or all of them, timed on both machines at the same file content.
- [ ] For each repo and kind, the report gives the median server time against the main PC time for later tests, first tests and startup, and the spread.
- [ ] The report names each file whose verdict would change.
- [ ] 20 files are timed twice on the server, and the report says how often the verdicts agree.
- [ ] The report says how often a file was cut, and why. It says whether the GPU and CPU limits for a quiet machine need a change.
- [ ] The report proposes a limit for each repo and kind. It is in `## Landed`.
- [ ] After calibration the tile shows Needs Approval, and no other group has started.

For you: read the report. Approve the limits, change them, or stop the effort.
