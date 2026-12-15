# 03: Server Ticket Worktree, node_modules Cache and Pass Record

Status: ready-for-human
Base: bb867e9e795df49986691c8ca8455de056855043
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

- [x] Two consecutive server runs of one ticket → the second narrows from the server's record.
- [x] A changed lockfile → one `npm ci`; an unchanged one → none.
- [x] A landed or idle ticket's server worktree ends up in the server trash.

For you: two back-to-back real self-runs on server-pc for one ticket; check the second note's selection line.

## Landed

`f411347` in `~/.claude`. Deployed to server-pc (`/opt/gate-lane/gate_lane.py`); the old scratch checkout and stamps went to `/srv/trash`.

- Per-ticket linked worktree `/srv/gate-lane/work/<repo>/<slug>` on `ticket/<slug>`; the ignored pass record stays between runs.
- `node_modules` per lockfile + `patches/` + Node version (Q20), in `/srv/gate-lane/modules/<key>`.
- Landed (branch gone locally) or 7-day idle worktrees, and unlinked idle installs, move to `/srv/trash`.
- Q19: the server reads `ctl/off` before the claim and answers frame `F`; the runner prints "The server lane is switched off. This run waits for the local lane." and logs no outage.
- Fixed: an empty bundle when a new ticket's HEAD is only an ancestor of the server's refs (from 01).
- Tests: 30 green in 164 s; 69 of 69 mutations killed.
- Live (temp formamorph clone, full `affectedTests` gate): run 1 `Full selection: no record of an earlier run.` (130.6 s); run 2 `Narrowed rerun: 28 of 114 selected test files run; 86 skipped` (32.8 s). An fmctl Off press mid-run showed `stopping`, the run finished green, and the next run stayed local with no outage.
- Follow-up (formamorph): self-runs never narrow, because `reviewGates` passes `--project node`, and `affectedTests.mjs` skips the record for any `--project` run.

For you: two back-to-back real self-runs on server-pc for one ticket; the second note's selection line narrows only once the `--project` follow-up lands.
