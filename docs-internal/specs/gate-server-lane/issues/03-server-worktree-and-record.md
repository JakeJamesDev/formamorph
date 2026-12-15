# 03: Server Ticket Worktree, node_modules Cache and Pass Record

Status: ready-for-agent
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it changes where the affected-tests pass record lives and when test selection narrows.

## What to build

Back-to-back server runs of one ticket narrow their test selection like local runs do, and the server pays for `npm ci` only when the lockfile changes. Built in `~/.claude` as a plain session (spec Q16).

- One clone per repo on the server, and one persistent linked worktree per ticket on a branch with the ticket's name, so the affected-tests "in a ticket worktree" check holds there.
- Each run resets that worktree to the sent commit and applies the patch and the untracked archive.
- The server keeps its own pass record in that worktree between runs. The local record stays local. A run after a lane switch runs the full selection, with the reason the record already gives (spec: accepted).
- One installed Linux `node_modules` per lockfile hash, linked into each ticket worktree. A new hash runs `npm ci` once.
- A ticket's server worktree moves to the server trash after the ticket lands or after a set idle time. No permanent deletes.

- [ ] Two consecutive server runs of one ticket → the second narrows from the server's record.
- [ ] A changed lockfile → one `npm ci`; an unchanged one → none.
- [ ] A landed or idle ticket's server worktree ends up in the server trash.

For you: two back-to-back real self-runs on server-pc for one ticket; check the second note's selection line.
