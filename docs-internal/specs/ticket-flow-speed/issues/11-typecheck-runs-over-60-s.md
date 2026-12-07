# 11: Typecheck Runs Over 60 s

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Research with a clear question. No gate checks the result, so it stays on the default model.

## What to build

Research. Find why 55 of 261 typecheck gate runs took over 60 s between 2026-12-04 and 2026-12-07, when the median is 21 s. Four of them ran on the main checkout.

- From the gate run log, list the slow runs with their kind, branch, wait and position in the branch's run order.
- Test each cause that the data allows: a missing or stale incremental seed in a new worktree, a change to a type that most files import, a config or package change, and a build info file another checkout wrote.
- Reproduce one slow run and one fast run on purpose, with times. Run a typecheck only through the gate command or with the project's typecheck script, never beside a running gate.
- Write the result to `docs-internal/notes/ticket-flow-speed/typecheck-slow-runs.md`: the cause or causes with the share of the 55 runs each explains, and what a fix would be with its estimated saving. Build no fix.

## Acceptance criteria

- [ ] The notes file lists the 55 runs by kind and by position in the branch's run order.
- [ ] Each tested cause has a verdict with its evidence, and the share of slow runs it explains.
- [ ] One slow run and one fast run were reproduced, with the commands and times.
- [ ] The file names a fix and its estimated saving, or says why none is worth it.
- [ ] No script or config changes.
