# 05: Show Server Times in the Slow List

Status: ready-for-agent
Blocked by: 04 — Send Work and Fetch Results
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it adds a source to a list that exists and has tests.
Spec: `docs-internal/specs/server-test-timing/spec.md` (US 11, 12, 18, 24, 27, 28, "Results")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

`--slow` gives one list for both machines. It fetches the server's results first. For each file it uses the newest settled solo run from either machine. A file without one uses what the list uses today.

This ticket owns the count of files that the list would show from server times. The tile in ticket 06 uses the same count.

## Acceptance criteria

- [ ] A server line says `server` and is compared with the server's limits.
- [ ] A timed test file changes and one of its tests becomes slow. The list then shows that test, also when the main PC has an older, faster time.
- [ ] A test with a recorded reason on the main PC is not listed from its server time.
- [ ] The summary counts the files of each source, gives the age of the server copy, and counts the files that failed on the server.
- [ ] An option lists the failed files with the end of their output. A session can ask for one of them to be tried again.
- [ ] With the server unreachable, the list prints from the last copy and says how old it is.
- [ ] With no server record, the list is the same as today.

For you: nothing.
