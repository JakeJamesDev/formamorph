# 07: Compare the Two Machines

Status: done
Blocked by: 01 — Stop Godot on Every Exit; 05 — Show Server Times in the Slow List; 06 — Test Timing Tile; 09 — Run FormamorphServer Tests on server-pc
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: it runs finished tools and reports numbers. The user makes the decision.
Spec: `docs-internal/specs/server-test-timing/spec.md` (Q3, Q4, "Calibration and limits")

## What to build

Built in `~/.claude` as a plain session, not through `/implement`: that repo has no ticket config. The session edits and commits there directly, stages by name, and deploys to server-pc what it changes. It then writes this ticket's `Status:` and `## Landed` here, and leaves that edit uncommitted.

The user gets a report that compares the two machines, with a proposed limit for each repo and kind on the server.

1. Time the missing files on the main PC, so that each kind has 10 files, or all of its files when it has fewer. This is about 60 files and 15 to 40 minutes. Say when you start and give the time.
2. Send the work with `python ~/.claude/hooks/time_test.py --send`, so the new files join the calibration group (121 files on 2026-12-28). Then turn the worker on with the Test Timing tile's route (`POST /api/test-timing/on` on the control page, address in `~/.claude/notes/server-pc.md`). It runs that group, about 1 hour of idle time.
3. Write the report and stop. The user decides.

The worker's log has a line for each cut with its cause (`journalctl -u test-timing`). A second run of a file is the `after` of its list entry, asked for with `python ~/.claude/hooks/time_test.py <test file> --retry`. Each call is one send. The second run replaces the first verdict in the worker's rows and in the latest times, so keep the first ones before you ask. Files that tickets 02 and 09 timed by hand run again, because the worker has no row for them.

No server limit is set in this ticket, so the long list cannot start.

## Acceptance criteria

- [x] Each kind of each repo has 10 files, or all of them, timed on both machines at the same file content.
- [x] For each repo and kind, the report gives the median server time against the main PC time for later tests, first tests and startup, and the spread.
- [x] The report names each file whose verdict would change.
- [x] 20 files are timed twice on the server, and the report says how often the verdicts agree.
- [x] The report says how often a file was cut, and why. It says whether the GPU and CPU limits for a quiet machine need a change.
- [x] The report proposes a limit for each repo and kind. It is in `## Landed`.
- [x] After calibration the tile shows Needs Approval, and no other group has started.

For you: read the report. Approve the limits, change them, or stop the effort.

## Landed

2026-12-28. No code changed, so there is no `~/.claude` commit. No server limit is set.

**The user approved the proposed limits on 2026-12-28.** Ticket 08 enters them.

**Calibration**

- 59 missing files were timed on the main PC, then 2 more StandAndFight scene files, because later commits changed some.
- 181 files have a time on both machines at the same content. No file failed on server-pc.
- Each kind has at least 10 files, except FormamorphServer `script` with all 3.

**Server time / main PC time** (median per file, middle half in brackets; 1.00 is equal)

| Repo, kind | Files | Later tests | First test | Startup | Later tests near the limit |
|---|---|---|---|---|---|
| formamorph logic | 74 | 1.24 [1.01-1.34] | 1.18 [1.01-1.28] | 1.03 [0.84-1.18] | 1.26 |
| formamorph component | 23 | 0.87 [0.78-1.14] | 1.09 [0.85-1.20] | 0.93 [0.82-1.03] | 0.77 |
| formamorph screen | 11 | 1.04 [0.74-1.32] | 1.09 [0.79-1.21] | 0.85 [0.79-0.91] | 1.16 |
| formamorph script | 10 | 1.25 [0.95-1.28] | 1.15 [0.88-1.20] | 0.97 [0.90-0.99] | 0.82 |
| formamorph scan | 10 | 1.13 [0.69-1.32] | 1.06 [0.96-1.21] | 0.97 [0.73-1.11] | 0.27 |
| FormamorphServer logic | 10 | 1.00 [0.96-1.19] | 0.82 [0.72-0.95] | 0.59 [0.58-0.63] | 1.21 |
| FormamorphServer server | 10 | 0.95 [0.92-0.99] | 0.92 [0.91-0.98] | 0.60 [0.59-0.62] | 0.99 |
| FormamorphServer script | 3 | 0.50 [0.43-0.57] | 0.54 [0.43-0.92] | 0.58 [0.56-0.60] | 0.53 |
| StandAndFight logic | 10 | 1.09 [1.05-1.13] | 1.04 [0.86-1.06] | 0.93 [0.69-1.00] | 1.08 |
| StandAndFight scene | 10 | 0.99 [0.85-1.11] | 1.08 [0.89-1.12] | 0.90 [0.84-0.95] | 1.04 |
| StandAndFight fights | 10 | 1.15 [1.10-1.24] | 1.06 [0.97-1.10] | 0.95 [0.62-0.98] | 0.89 |

"Near the limit" is the median over single tests whose main PC time is at least a third of the limit.

**Proposed limits** (ms, later tests / first test; setup follows the first-test number; startup and load limits stay)

| Repo | Kind | Main PC | Server proposal |
|---|---|---|---|
| formamorph | logic | 30 / 60 | **38 / 75** |
| formamorph | screen | 1,000 / 1,600 | **1,250 / 2,000** |
| formamorph | component, script, scan | as now | same |
| FormamorphServer | logic | 100 / 200 | **125 / 250** |
| FormamorphServer | server, script | as now | same |
| StandAndFight | logic, scene, fights | as now | same |

For ticket 08:

```python
MACHINE_LIMITS = {'server-pc': {
    'formamorph': {'logic': {'limit': (38, 75)}, 'screen': {'limit': (1250, 2000)}},
    'formamorphserver': {'logic': {'limit': (125, 250)}},
    'standandfight': {},
}}
```

- The three raised kinds are 16 to 26% slower on server-pc near the limit.
- On the first runs, `screen` then agrees on 11 of 11 files, against 9 of 11. `logic` agrees on 67 of 74 either way. FormamorphServer `logic` agrees on 10 of 10 either way.
- A limit of 1.4x for `fights` and 1.15x for FormamorphServer `server` would each fix one file. They are not proposed, because one file is too little.
- Faster kinds keep their limit. A lower limit would add server-only flags.

**Verdicts that change under the proposed limits** (main PC → server)

Over on the main PC only:

- `formamorph/electron/`: `corsShim`, `cudaSupport`, `downloadPlan`, `engineDevice`, `enginePin`, `leavePrompt` (`.test.mjs`, tests)
- `formamorph/scripts/viteConfig.test.mjs` (startup)
- `formamorph/src/components/formaquestion/FormaquestionPromptsTab.test.tsx` (tests)
- `formamorph/src/lib/testBench/useSkillBench.test.ts` (tests, startup)
- `formamorph/src/lib/useComponentFileImport.test.tsx` (tests)

Over on the server only:

- `formamorph/src/managers/ItemIconField.test.tsx` (tests)
- `FormamorphServer/tests/supporterWorld.test.js` (tests; `stamped` on its second run)
- `StandAndFight/Rules.Tests/RandomArcherTest.cs` (tests)

The main PC limits also change 4 more verdicts that the proposal removes: `codeItemUses.test.ts`, `GameViewer.inventoryPass.test.tsx` and `GameViewer.itemRedo.test.tsx` (server only), and the `startup` reason of `useSkillBench.test.ts`.

**Correction by the spec session, 2026-12-28:** the 10 files of "over on the main PC only" were timed again there. The 6 `electron` files and `useSkillBench.test.ts` are within their limits now (for example 5 to 14 ms for all tests of an `electron` file). Their main PC times were from 2026-12-23 and 2026-12-26 and no longer hold. So the server does not miss a group of files that are slow only on Windows. Three files stay over on the main PC only: `viteConfig.test.mjs` (startup 524 ms against 243 ms), `FormaquestionPromptsTab.test.tsx` and `useComponentFileImport.test.tsx` (302 ms, limit 300 ms).

**Second runs:** 19 of 20 verdicts agree (95%). The one change is `supporterWorld.test.js`. Test times of the two runs are within a few percent (median per file 0.96 to 1.02).

**Cuts:** 18, all `gpu`, on 6 files of `formamorph/src/views/`. `llama-server` answered requests on server-pc then, so the cuts were right. All 6 files finished later. No cut was for CPU or a gate run. The GPU and CPU limits need no change.

**Tile:** `status.json` says `needs-approval`, with `likely-slow` at 0 of 327.

**Found on the main PC (not fixed here)**

- `StandAndFight/Game/Tests/TutorialLevelViewTest.cs` opened a miss: 7 tests over the 400 ms limit. CPU was 27 to 78% during the runs, so no cause is named.
- `StandAndFight/Rules.Tests/WholeDungeonTest.cs` was `not settled` (CPU 69 to 74%), so another `fights` file replaced it.
