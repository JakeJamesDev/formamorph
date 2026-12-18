# 02: Shorten the Chat Jump Header Comment

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.5 (`claude-sonnet-5-5`)
Reasoning effort: high
Model rationale: Rehearsal: effort high makes the review step run both review agents (spec, Q2).

**What to build:** the three-line module comment at the top of `src/lib/chatJump.ts` becomes one line that keeps both facts: it holds the Jump to Latest geometry, and every value is a scroll offset inside the Chat scroller. Code and the other comments stay unchanged.

- [x] The module comment is one line and keeps both facts. (Read `src/lib/chatJump.ts` line 1; both review agents confirmed.)
- [x] `src/lib/chatJump.test.ts` passes unchanged. (Gate log: `|node| src/lib/chatJump.test.ts (13 tests)` passed; the diff does not touch the file.)

For you: Nothing a player sees changes.

## Landed

Review: both agents ran (Standards and Spec, `reviewer`), because the effort line is `high`. No defects. Both noted the dropped clause "not from the top of the screen"; the ticket asks only for the scroller-offset fact, so it stays dropped.

**Not verified:** none.

**For you:**
- Nothing a player sees changes.

## Friction log

This ticket rehearses the workflow itself (spec, Problem Statement and Q5). Follow every step exactly as written, then report on the instructions, not on the code.

- Keep the log in a file in your session scratchpad. Add an entry the moment you hit something, not from memory at the end.
- Log each instruction that is unclear, contradicts another, repeats another, points at something missing or stale, or costs calls or waiting for no gain. Name the source (hook output, doc and line) and what you did.
- Log each step's rough wall-clock time and anything you had to guess.
- Check and log these three, quoting what you saw:
  1. At your first `git add` in the worktree, the stage-guard's "Files this session edited" line lists your worktree edit.
  2. The Standards review agent's prompt lists the main checkout's `CLAUDE.md` by absolute path, and the agent reads it.
  3. The worktree entry's next-step line asks for a dev server only "If the change renders".
- Do not fix the workflow docs or hooks. Report only.
- End your final message with the log's contents.
