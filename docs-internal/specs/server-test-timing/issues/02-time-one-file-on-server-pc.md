# 02: Time One File on server-pc

Status: done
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

- [x] On server-pc, the command times one formamorph test, one StandAndFight rules test and one Godot test, and stores each in the server's record.
- [x] An arithmetic test with a planted 2 s delay is over on server-pc, for Vitest and for .NET.
- [x] A file that uses every core by itself can still settle: its own CPU use does not count as load.
- [x] A Godot test runs with the Godot of server-pc, though the repo's settings name a Windows path. No tracked file changes.
- [x] After a run, no .NET build server that it started is alive.
- [x] A limit can be set for one machine, and the other machine's verdicts stay the same.
- [x] On the main PC, the command, the first-run hook and the gate comparison act as before. The hook and the comparison do nothing on the server.

For you: nothing.

## Landed

`~/.claude` commit `92d4763`, not pushed. Deployed to `/srv/test-timing` on server-pc (`hooks/`, `repos/formamorph`, `repos/StandAndFight`). Verified 2026-12-28, while no gate held the claim.

**Proof per criterion**

1. Three files stamped and stored in `test-timing-server-pc.json`:
   - `src/lib/actionList.test.ts`: 125 tests, 52 ms.
   - `Rules.Tests/HexLineTest.cs`: 3 tests, 80 ms.
   - `Game/Tests/AimLineTest.cs` (Godot): 1 test, 498 ms.
2. Planted 2 s delay, 3 runs each: Vitest `over` (2,005 ms, limit 60), .NET `over` (2,009 ms, limit 200).
3. A test that fills all 24 cores: `over`, CPU 0%, 0%, 0%. Control that does not leave its own cgroup out: `not settled`, CPU 80%, 82%, 81%.
4. The Godot file ran while `.runsettings` still named `D:/Documents/Godot/...`. `git status` of both clones was empty.
5. With a private server id: a server run left no build server. The control without the server environment left one `VBCSCompiler`, which the session then stopped.
6. `test_a_machines_limit_changes_its_verdicts_and_no_others`: the same time is `stamped` on server-pc and `over` on main-pc.
7. 195 existing timing, gate-lane and gate-time tests passed (289 s), and the old mutation checks passed. The first-run hook refused this session's new test file until it was timed. The hook does nothing on server-pc (new test), and the gate comparison neither (`test_gate_times.py`).

`test_timing_server.py`: 18 tests, 4.1 s, stamped. `verify_timing_server.py`: 19 of 19 mutations bite.

**For later tickets**

- Limits: `MACHINE_LIMITS` in `timing_repos.py`, empty now. `has_limits(machine, repo)` is true for any row, also an empty one.
- Setup: `SETUP_STEPS` in `timing_repos.py`; `timing_setup.run(clone)` or `python timing_setup.py <clone>`. A cut or failed setup removes what the steps make and starts again.
- CPU: `TIME_TEST_CGROUP` names the cgroup folder whose use is left out. The default is the command's own.
- A .NET build server that another run already left alive is not reused and not stopped.
