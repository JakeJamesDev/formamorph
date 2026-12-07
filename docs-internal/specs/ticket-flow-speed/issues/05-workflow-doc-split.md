# 05: Workflow Doc Split

Status: ready-for-agent
Blocked by: 04
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the text every refusal of the landing hooks prints, and a ticket session recovers from that text alone. This repo's gates do not run the hook tests.

## What to build

A ticket reads only the usual path of the workflow, and each refusal says what to do next (Q14). Today every ticket loads 33 KB, and two thirds of it is refusal tables.

- The workflow doc keeps the six steps, the rules for every step, the shell limits, the commit forms, the dev server rule and the pause and resume step.
- Each refusal and each landing outcome in the claim, the worktree setup, the gate command, prepare and the exit prints its next step in its own output, with the exact command or call. Text that is the same on every call does not go in the output.
- A table row leaves the doc only when the code prints its next step. A row that only says "nothing to do" leaves the doc with no new output.
- The run log reference, the target-branch mechanics and the other-repository mechanics move to a second file. The hook output names that file when a ticket needs it.
- The project's Implement protocol points at the same doc and needs no change, unless a step name changes.

**Where the code lives.** The hooks that print refusals, their tests and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

## Acceptance criteria

- [ ] The workflow doc is under 12 KB, and the `## Landed` section states its size before and after.
- [ ] Each refusal that had a table row prints its next step (one test per refusal reads the output for the command or call).
- [ ] A target-branch ticket's and an other-repository ticket's hook output name the second file.
- [ ] No output line is identical on every call of its command (the `## Landed` section lists the lines added and what varies in each).
- [ ] Every row removed from the doc is listed in the `## Landed` section with the output that replaces it, or with "nothing to do".
- [ ] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [ ] The `## Landed` section lists every changed file in the hooks folder.
