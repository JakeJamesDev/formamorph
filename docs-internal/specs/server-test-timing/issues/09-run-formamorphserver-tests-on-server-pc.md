# 09: Run FormamorphServer Tests on server-pc

Status: ready-for-agent
Blocked by: 02 — Time One File on server-pc
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: a run of the suite shows if it works.
Spec: `docs-internal/specs/server-test-timing/spec.md` ("Build order" step 2, US 21)

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

FormamorphServer installs on server-pc, and its test files can be timed there. Nobody has run them on that machine yet.

Its setup steps become a row in the table that ticket 02 made. The tests run against test data only. No `.env*` file, key or production address goes to the server.

If a test file needs a change in FormamorphServer, send the spec session the list and wait. If the repo cannot run there, it leaves this effort: say why, and the user is told.

## Acceptance criteria

- [ ] The clone installs on server-pc, with every native package it needs.
- [ ] The full suite has run there once. Each file that fails there and passes on the main PC is named with its cause.
- [ ] One file of each of its three kinds is timed and stored in the server's record.
- [ ] No test process is alive after a file ends.
- [ ] The spec's time estimate for this repo is replaced by a measured one.

For you: nothing, unless the repo cannot run there.
