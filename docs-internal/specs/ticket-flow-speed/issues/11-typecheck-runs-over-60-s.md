# 11: Typecheck Runs Over 60 s

Status: ready-for-human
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

- [x] The notes file lists the 55 runs by kind and by position in the branch's run order. 54 runs in the audit window (spec session ruling); tables by kind and by position, plus all 54 rows.
- [x] Each tested cause has a verdict with its evidence, and the share of slow runs it explains. Four ticket causes plus machine load and full-recheck growth.
- [x] One slow run and one fast run were reproduced, with the commands and times. Catalog key 77.3 s, leaf export 10.8 s, plus nine more runs; tree clean, seed republished from the clean tree.
- [x] The file names a fix and its estimated saving, or says why none is worth it. Three candidates against 110.5 min of full-recheck excess.
- [x] No script or config changes. The branch diff is the notes file and this ticket.

## Landed

**Not verified:**
- None of the criteria. Two findings are inference: each slow run's trigger (the log records no file counts or trees before 2026-12-07), and the TypeScript 7 saving (not timed).

**For you:**
- None. The typed-keys decision in "Fix candidates" of `docs-internal/notes/ticket-flow-speed/typecheck-slow-runs.md` goes to the spec session with the landing message.
