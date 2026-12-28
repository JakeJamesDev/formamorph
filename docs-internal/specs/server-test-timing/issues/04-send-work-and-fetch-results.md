# 04: Send Work and Fetch Results

Status: ready-for-agent
Blocked by: 03 — Time Files While the Server Is Quiet
Recommended model: Claude Opus 5.6 (`claude-opus-5-6`)
Reasoning effort: high
Model rationale: high, for a named risk: it changes the landing hooks.
Spec: `docs-internal/specs/server-test-timing/spec.md` (D4 to D8, "Sending work and fetching results", "The order")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

One new action of the timing command, run on the main PC, keeps the server supplied. It sends each repo's main branch, the timing scripts, the recorded expectations and the ordered list. It then fetches each repo's server record, the blob ids and the failure list.

It runs by itself after a landing on the main checkout, detached, so the landing does not wait. A session can also run it by hand.

It handles the repos that have setup steps on the server. FormamorphServer joins with ticket 09's row, without a change here.

## Acceptance criteria

- [ ] After one send, the server has each repo at the commit of local main, also when that commit is not pushed.
- [ ] Uncommitted work, untracked files and `.env*` files are not on the server after a send.
- [ ] The list has the five groups in the order of the spec. A file with a settled server run of its present content is left out.
- [ ] A test file that changed or is new enters the last group. A deleted or renamed file leaves the list. A change to product code alone adds nothing.
- [ ] The server's clone changes its commit only between two files.
- [ ] The kind, amount, wait and single-test reasons of the main PC's record reach the server. Its times and baselines do not.
- [ ] The main PC's record is byte-equal before and after a fetch. The server's copy sits beside it under the server's name.
- [ ] A server miss appears in no gate note and in no session's open-miss count.
- [ ] A landing works with the server unreachable, waits for nothing, and says so in one line.
- [ ] A landing on the main checkout starts one send. A landing in another worktree starts none.

For you: nothing.
