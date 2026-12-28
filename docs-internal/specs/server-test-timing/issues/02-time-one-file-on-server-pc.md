# 02: Time One File on server-pc

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the spec names each missing part, and a planted slow test checks the result.
Spec: `docs-internal/specs/server-test-timing/spec.md` (D3, D5, "The timing command on Linux")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

A session can log in to server-pc and time one test file by hand with the existing timing command. It works for a Vitest file, a .NET rules test and a Godot test. The result goes into the server's own record.

This ticket makes the clones of formamorph and StandAndFight, each apart from the gate lane's worktrees and with its own install.

It owns two shared parts that later tickets only use or add a row to:

- **Limits per repo, kind and machine.** The main PC's limits stay as they are. The server has none yet.
- **The setup steps of each repo on the server** (install, build, Godot import), with what makes them stale. Ticket 03 runs them, and ticket 09 adds FormamorphServer.

Without server limits, a run uses the main PC's limits to decide whether a file runs three times.

## Acceptance criteria

- [ ] On server-pc, the command times one formamorph test, one StandAndFight rules test and one Godot test, and stores each in the server's record.
- [ ] An arithmetic test with a planted 2 s delay is over on server-pc, for Vitest and for .NET.
- [ ] A file that uses every core by itself can still settle: its own CPU use does not count as load.
- [ ] A Godot test runs with the Godot of server-pc, though the repo's settings name a Windows path. No tracked file changes.
- [ ] After a run, no .NET build server that it started is alive.
- [ ] A limit can be set for one machine, and the other machine's verdicts stay the same.
- [ ] On the main PC, the command, the first-run hook and the gate comparison act as before. The hook and the comparison do nothing on the server.

For you: nothing.
