# 01: Stop Godot on Every Exit

Status: done
Blocked by: None (can start immediately)
Repo: StandAndFight
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the cause is known, and a leftover process is easy to check.
Spec: `docs-internal/specs/server-test-timing/spec.md` (Further Notes)

## What to build

Built in a plain session that starts in the StandAndFight folder, not through `/implement`: that repo reads tickets only from its own tracker. The session follows that repo's rules for a quick change and runs its gates. It then writes this ticket's `Status:` and `## Landed` in formamorph, and leaves that edit uncommitted.

No Godot process stays alive after StandAndFight's Godot gate ends, whatever ends it. Today the script stops Godot only when its own time limit is hit. A failed run can leave one behind, and it fills a core until somebody stops it.

The script starts Godot in a session of its own. So when the gate lane kills the script's process group, Godot is not in it. That way out needs its own answer, because a killed script cannot clean up. If it cannot be closed inside StandAndFight, ask the spec session before you change the gate lane.

## Acceptance criteria

- [x] A gate that fails leaves no process that it started. This is shown on Windows and on server-pc.
- [x] The same holds for a gate that passes, one that reaches its time limit, and one that is interrupted.
- [x] The same holds when the gate lane kills the gate, as it does when the main PC goes away. This is shown on server-pc.
- [x] The exit code and the output of a failed gate stay as they are.

For you: nothing.

## Landed

StandAndFight `da4fc70` on `main`, not pushed. Code: `tools/godot_gate.py`. The four loose gates are green (161.4 s).

**How it works**

- The `test` and `windows` gates stop the whole tree after each command.
- Linux: a watcher in its own session kills the command's process group when the script closes its pipe or dies.
- Windows: the job object has kill-on-close.
- .NET build servers are off for the gate's commands.
- There is no SIGTERM handler. The watcher and the job cover that case.

**Proof per criterion**

"Left" counts the processes that the gate started and that were alive 3 s after it ended. Stub = `run(gate=True)` on a command that starts a sleeper. Real = `tools/godot_gate.py`.

1. A failed gate
   - server-pc, real, testhost killed: exit 1, left 0. Old code: left 1, the Godot test runner. This is the reported bug.
   - server-pc and Windows, stub: exit 3, left 0. Old code: left 1.
   - Windows, real, testhost killed: exit 1 at the 240 s limit, left 0.
2. Pass, time limit, interrupt
   - Pass, real: left 0 on server-pc (1,140 tests) and Windows (1,130 tests). The `windows` gate: left 0.
   - Time limit, stub, both machines: exit 1, left 0.
   - Interrupt: server-pc SIGINT (stub) and SIGTERM (stub and real), left 0. Windows Ctrl+Break, left 0. Windows Ctrl+C was simulated in the script only, left 0.
3. The lane's kill (SIGKILL to the script's process group)
   - server-pc, real: left 0, watcher included. Old code: left 4, with `dotnet test`, vstest, testhost and Godot.
4. Exit code and output of a failed gate: stub exit 3 and the same `Failed with exit code 3` line, on both machines.

**Each guard fails when removed**

- No stop after a command: the sleeper is still alive during the next command (both machines).
- No watcher: left 2 after SIGKILL (server-pc).
- No kill-on-close: left 2 after the script is killed (Windows).
- No build server variables: `dotnet build` leaves `VBCSCompiler` (server-pc). With them: left 0.

**Test gate time on Windows**

- Old 104.2 s and 81.2 s. New 87.3 s and 119.0 s. The first single pair was 86.3 s and 96.0 s.
- The test phase alone varied from 72 s to 109 s in both versions.
- Build and import, where the change acts: 9.2 to 12.2 s old, 10.0 to 12.3 s new.

**Limits**

- `windows` is proven on Windows only, because server-pc has no export templates.
- The proof harness is not in the repo.

**Other tools that can still leave Godot behind (not fixed)**

- `android_build.py`, `macos_build.py`, `frame.py`, `play.py`, `mark_check.py` and `drive.py` call `run()` without `gate`. A failed import or export there stops nothing.
- `mark_check.py` and `drive.py` stop their games in `finally`, so a killed script leaves them on Linux and on Windows.
