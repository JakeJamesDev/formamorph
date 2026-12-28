# 01: Stop Godot on Every Exit

Status: ready-for-agent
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

- [ ] A gate that fails leaves no process that it started. This is shown on Windows and on server-pc.
- [ ] The same holds for a gate that passes, one that reaches its time limit, and one that is interrupted.
- [ ] The same holds when the gate lane kills the gate, as it does when the main PC goes away. This is shown on server-pc.
- [ ] The exit code and the output of a failed gate stay as they are.

For you: nothing.
