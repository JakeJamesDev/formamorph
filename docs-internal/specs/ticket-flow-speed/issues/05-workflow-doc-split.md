# 05: Workflow Doc Split

Status: ready-for-human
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

- [x] The workflow doc is under 12 KB, and the `## Landed` section states its size before and after. `wc -c`: 36,572 → 10,478 bytes.
- [ ] Each refusal that had a table row prints its next step (one test per refusal reads the output for the command or call). Every row's refusal prints its step; the git-failure variants listed under Not verified have no test of their own.
- [x] A target-branch ticket's and an other-repository ticket's hook output name the second file. `test_target_ticket_claims_enters_gates_prepares_and_lands_on_the_feature_worktree`, `test_code_ticket_claims_builds_prepares_and_lands_without_the_ticket_file`.
- [x] No output line is identical on every call of its command (the `## Landed` section lists the lines added and what varies in each). Every added step joins a line that names a path, sha, branch or the message file; no standalone line was added.
- [x] Every row removed from the doc is listed in the `## Landed` section with the output that replaces it, or with "nothing to do".
- [x] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [x] The `## Landed` section lists every changed file in the hooks folder.

## Landed

Rulings: Q14, Q49. The doc keeps the usual path; [`implement-reference.md`](~/.claude/hooks/implement-reference.md) takes the target-branch and other-repo mechanics, what prepare does under the lock, the junction note, and the run log.

### Changed files in `~/.claude/hooks` (uncommitted, for the spec session)

| File | Change |
|---|---|
| `implement-workflow.md` | Rewritten to the usual path: 36,572 → 10,478 bytes |
| `implement-reference.md` | New |
| `implement-protocol.py` | Claim names Base on every claim, names the reference for target-branch and other-repo tickets, mid-edit line says "do not edit them" |
| `worktree-setup.py` | Each problem line carries its step |
| `ticket-prepare.py` | Each refusal carries its step; `Refusal.fix` adds the exact rerun command in one place |
| `ticket_gates.py` | Gate command refusals carry their step |
| `ticket_landing.py` | `Refusal.ask` (adds "Stop and ask the user.") and `Refusal.moved` |
| `worktree-landing.py` | Exit prints Recover through prepare for `main moved` only; a git failure re-enters and exits; an ask refusal stops |
| `ticket_worktree.py` | No-target-checkout refusal asks the user |
| `to-tickets-workflow.md` | Points at the reference for target branches |
| `test_prepare.py`, `test_landing.py`, `test_worktree_entry.py`, `test_target_branch.py`, `test_cross_repo.py` | Each refusal's next step asserted; 9 new tests (mid-edit files, unclaimed worktree, claimed build line, no `node_modules`, two unreadable launch files, spec conflict on resume, exit git failure, a peer edit to a removed file) |
| `verify_prepare.py`, `verify_landing.py`, `verify_worktree_entry.py` | 9 new mutations, all killed by assertion; `verify_worktree_entry.py` now copies `ticket_sweep.py`, which the claim hook imports (without it every claim-hook mutation died on an ImportError, a false kill) |

### Rows removed from the doc, and what replaces them

**Claim**

| Row | Replaced by |
|---|---|
| `base <sha>` / `base refreshed` / `marked in-progress` / `already claimed` | `Unit <path>: <what was done>, base <sha>.` on every claim (varies: path, sha) |
| `Next: EnterWorktree name/path`, `already in this ticket's worktree`, `in another worktree` | Already printed the call |
| `Mid-edit by another session` | `...; do not edit them: <paths>.` |
| `It lands on <branch>` | `..., which holds the ticket file; ... Target-branch mechanics: <reference path>.` |
| `The ticket file is in <path>` | `... Other-repo mechanics: <reference path>.` |
| `Not claimed: ...` | Blocks the prompt; the reason reaches the user, unchanged |

**Enter**

| Row | Replaced by |
|---|---|
| `Branch renamed` / `Branch ticket/<slug>` / `Branched from` / `Pending spec edits carried in` | Nothing to do (carry rule moved to step 3) |
| `Branch left as ...` | `... Prepare refuses this branch; stop and ask the user.` (varies: branch) |
| `Not moved to`, `Target branch ... does not exist`, `No checkout has the target branch` | `... Stop and ask the user.` (varies: branch) |
| `node_modules links to` | `...; do not install packages.` (varies: path) |
| `No node_modules`, `not a link`, `Could not link` | `... Stop and ask the user; do not install packages.` (varies: path or error) |
| `conflict with this branch; read them in` | `..., and do not copy them by hand.` (varies: paths) |
| `not committed` | `Commit them with `git add -- <paths>` and `git commit -F <message file>`.` |
| `is not a launch config, so it lacks the entry` | `... Stop and ask the user.` (varies: path) |
| `No launch entry` / `no launch entry made` | `... Build without a preview, or ask the user.` (varies: path) |
| `Launch entry ... port` | Already printed the `preview_start` call |
| `No claimed ticket recorded` | `Next: call ExitWorktree with action: "keep", then ask the user to run /implement ...` (joins the `Ticket worktree ready at <path>` line) |

**Prepare** (every rerun ends `then run `python ~/.claude/hooks/ticket-prepare.py "<message file>"` again.`; varies: message path)

| Row | Replaced by |
|---|---|
| `Run prepare from a ticket worktree` / `is the main checkout` | `Call EnterWorktree with the path of your ticket worktree, then run ... again.` |
| `No claimed ticket is recorded` | `Ask the user to run /implement with the ticket path.` (varies: branch) |
| `is inside the worktree` | `Move it to your scratchpad, then run `... "<new path>"`.` (varies: path) |
| `no subject line` | `Write the subject on line 1, then run ... again.` |
| `uncommitted changes` | `Commit them with `git add -- <paths>` and `git commit --amend --no-edit` ..., then run ... again.` |
| `A rebase is in progress` | `Finish it with `git -c core.editor=true rebase --continue`, then run ... again.` |
| `stopped on conflicts in` | Already printed the commands |
| `conflict check found a conflict` | `Run ... again.` |
| `Waiting for the gates`, `Took over a stale prepare lock`, `Restart <n> of 3`, `main was rewritten`, `Rebased over`, `rode across` | Nothing to do (`rode across` adds "do not commit them") |
| `exited <code>` | `Read the tail under FAIL, fix the cause, commit the fix with `git add -- <paths>` and `git commit --amend --no-edit`, then run ... again.` |
| `Narrowed rerun` / `Full selection` / `Red: planned test files that never ran` | Nothing to do, or a red gate (Q49.4: no code change in this repo) |
| `is edited on this branch` | `... restore the file with `git checkout <sha> -- <file>`. Commit with `git add -- <file> <fragments>` and `git commit --amend --no-edit`, then run ... again.` |
| `Not prepared: <fragments dir>/<file>` | `Fix the fragment, commit it with `git add -- <fragments>` and `git commit --amend --no-edit`, then run ... again.` |
| `the gates changed tracked files` | `Commit them with `git add -- <paths>` and `git commit --amend --no-edit`, then run ... again.` |
| `Nothing to land` | `... Stop and tell the user.` (varies: branch or main sha) |
| `Already landed`, `restarted 3 times`, `A commit reached main during the gates`, `conflicts with it in` | Already printed the step; the reruns now come from the one `fix` path |
| `Not landed: The rebase onto main <sha> failed` | `Fix what git names, then call ExitWorktree with action: "keep" to land; do not run prepare again.` |
| Peer-file `Not landed` rows, `has no Status line`, `detached HEAD`, `must be a list` | `... Stop and ask the user.` (varies: path) |
| `squash commit failed` / `rebase onto main failed` / `git ... failed` | `Fix what git names (ask the user if it is unclear), then run ... again.` |

**Exit**

| Row | Replaced by |
|---|---|
| `Landed ...`, `Swept`, `Frames kept at`, `Rebased over`, `Cleanup stopped ... Recover:`, `changelog edit ... saved at` | Done or already printed the step; the doc keeps one line each for the changelog file and frames |
| `still in use` | `...; the next sweep removes it, so do not delete it.` (varies: path) |
| `rode across` | `...; do not commit them.` (varies: paths) |
| `Not landed: ... Recover:` (`main moved`) | Unchanged |
| Rebase failure, set-aside failure | `Recover: fix what git names, call EnterWorktree with path: "<worktree>", then call ExitWorktree with action: "keep"; do not run prepare again.` |
| Claim-file, staged, untracked, add/remove/rename, overlap, detached, fast-forward, no target checkout | `... Stop and ask the user.` and no Recover (varies: path) |
| No landing output | Kept in the doc (silence prints nothing) |

### Hook test run times

Each file run alone by path, on the final hook files, all green (unittest time / wall time):

| File | Tests | Time |
|---|---|---|
| `test_prepare.py` | 120 | 499.8 s / 8 m 20 s |
| `test_landing.py` | 45 | 265.0 s / 4 m 25 s |
| `test_target_branch.py` | 19 | 48.3 s / 48.5 s |
| `test_worktree_entry.py` | 29 | 28.4 s / 28.7 s |
| `test_cross_repo.py` | 11 | 19.0 s / 19.2 s |
| `test_implement_protocol.py` | 13 | 9.7 s / 9.8 s |
| `test_ticket_workflow.py` | 33 | 1.0 s / 1.3 s |

The 9 new mutations were each run against their named test and killed by an assertion. The full `verify_*.py` runs (whole suite under trace) were not run.

### Not verified

- No dedicated test reads the step of these git-failure refusals, which need git itself to fail: setup `git reset failed`, `Could not link node_modules`, `Pending spec edits ... not committed` / `not carried`; prepare `git <cmd> failed` and `The rebase onto main failed` (the shared `fix` path is tested through `The squash commit failed`); gates `No state directory`, `detached HEAD`, `git merge-base failed`; exit `Reverting the claim ... failed`, `Setting aside ... failed`, `git refused the fast-forward`; the changelog config `must hold` refusal.

### For you

- Nothing a player can judge: this changes agent-facing hook text only.
