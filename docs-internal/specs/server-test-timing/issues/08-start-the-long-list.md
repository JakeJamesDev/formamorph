# 08: Start the Long List

Status: ready-for-agent
Blocked by: 07 — Compare the Two Machines
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it enters approved numbers and reads the result.
Spec: `docs-internal/specs/server-test-timing/spec.md` (R3, R4, Q1, "Build order" step 7)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The approved limits go in, and the worker starts on formamorph's likely slow files. When that group is done, the user gets the first list of tests that are slow by a solo time.

Start only with the user's approved limits in the spec. The group needs 2 to 4 hours of idle time. The session may end and come back to it. Groups 3 to 5 go on by themselves afterwards.

## Acceptance criteria

- [ ] The server's limits equal the ones that the user approved. The main PC's limits did not change.
- [ ] The worker goes on after calibration without another step, in the order of the spec.
- [ ] Every file of the likely slow group has a settled time or is listed as failed.
- [ ] The list of its slow tests is in `## Landed`, worst first, with the count of suspects that turned out fine and the failed files.
- [ ] Gate runs that used the server lane during this time are not slower than before. The numbers are in `## Landed`.

For you: choose from the list what is worth fixing. Each fix is work of its own.
