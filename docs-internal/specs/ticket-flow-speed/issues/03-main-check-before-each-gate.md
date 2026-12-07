# 03: Main Check Before Each Gate

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: It changes the landing hooks. A mistake in when prepare rebases, restarts or folds the changelog can break every landing, and this repo's gates do not run the hook tests.

## What to build

Prepare looks at the main branch before it starts each gate, and starts again by itself when a move can change a verdict (Q22, Q18). Today it reads main once and refuses after all gates.

- Before each gate, prepare reads main again.
- A move on inert paths only, or a move the move probe clears, changes nothing here: the landing step handles both as today.
- Any other move: prepare rebases the ticket's commit onto the new main and starts the gate list again from the first gate. It keeps the lock.
- A restart reads the unit's state again, so the folded changelog fragments and the carried spec text are current. The landed commit is the one a fresh prepare on the new main would make.
- A rebase conflict at a restart stops as a conflict does today.
- After 3 restarts, the next move that needs one refuses with `main moved`.
- Prepare prints one line per restart with the commit count and the new main.
- Prepare kills no running gate. A move during a gate is seen before the next gate, or at the landing step after the last one.
- The run log line gains the seconds from the lock to the first move and the restart count.
- The workflow doc's prepare section and the run log table describe the restart.

**Where the code lives.** The prepare command, the gate runner, the landing, their tests, the mutation lists and the workflow doc are in the global hooks folder, `~/.claude/hooks`, which is its own git repository. This ticket is claimed and landed here.

- Edit and test the hook files in place. Run the hook tests by file path.
- Do not commit in the hooks repository. List each changed hook file in the `## Landed` section. The spec session commits them there after the landing message.
- If a write to the hooks folder is refused, stop and tell the spec session.
- Other tickets land through these hooks while you work. Keep the hook files working after every save: finish and test a change in one step, and never leave a half-written function on disk.

## Acceptance criteria

- [ ] Main moves before the second gate by a commit that reaches the ticket's files: prepare restarts, prints the restart line, and lands on the new main.
- [ ] A move on inert paths and a probe-cleared move cause no restart, and the landing output is the same as before the change.
- [ ] A fourth move that needs a restart refuses with `main moved`.
- [ ] A restart after the changelog fold lands the entry once, and the landed commit equals the one a fresh prepare on the same main makes (same tree).
- [ ] A restart whose rebase conflicts stops with today's conflict output and frees the lock.
- [ ] No gate process is ended by prepare (the test's gate records that it ran to its end).
- [ ] With no move, the output and the landed commit are the same as before the change.
- [ ] The run log line carries the move time and the restart count.
- [ ] The workflow doc describes the restart and its limit.
- [ ] The hook tests pass, and the run time of each test file is stated in the `## Landed` section.
- [ ] The mutation list has an entry for each new rule, and each entry goes red.
- [ ] The `## Landed` section lists every changed file in the hooks folder.
