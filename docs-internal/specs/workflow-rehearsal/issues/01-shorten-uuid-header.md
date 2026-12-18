# 01: Shorten the UUID Header Comment

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: high
Model rationale: Rehearsal: effort high makes the review step run both review agents (spec, Q2).

**What to build:** the four-line header comment at the top of `src/lib/uuid.ts` becomes one line that keeps its fact: `crypto.randomUUID` exists only in secure contexts, so the module falls back to `crypto.getRandomValues`. Code and the TSDoc line stay unchanged.

- [x] The header comment is one line and keeps the secure-context reason. (diff read; spec reviewer confirmed)
- [x] `src/lib/uuid.test.ts` passes unchanged. (file not in diff; gate log: 3 tests pass)

For you: Nothing a player sees changes.

## Friction log

This ticket is a rehearsal of the workflow itself (spec, Problem Statement). Follow every step exactly as written, then report on the instructions, not on the code.

- Keep the log in `D:\Documents\GitHub\formamorph\.scratch\workflow-rehearsal\friction.md` (outside the worktree; git-excluded). Add an entry the moment you hit something, not from memory at the end.
- Log each instruction that is unclear, contradicts another, repeats another, points at something missing or stale, or costs calls or waiting for no gain. Name the source (hook output, doc and line) and what you did.
- Log each step's rough wall-clock time and anything you had to guess.
- Do not fix the workflow docs or hooks. Report only.
- End your final message with the log's contents.

## Landed

**Not verified:** none.

**For you:** Nothing a player sees changes.

Review: both agents ran (effort is high). Spec: no findings. Standards: no violations; one minor Duplicated Code note (header vs TSDoc), not applied because the ticket requires the one-line header and the TSDoc stays unchanged.
