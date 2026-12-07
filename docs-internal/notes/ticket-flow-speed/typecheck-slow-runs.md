# Typecheck gate runs over 60 s

Research for ticket 11 of Ticket Flow Speed, 2026-12-07. No script or config changed.

## Answer

- 🔁 **Every slow run is a full recheck, by inference from its time.** The log records no file counts. A run that rechecks only a few files takes 7–29 s. A run that rechecks most of the program had a median of 46 s on 2026-12-04 and took 63–77 s in today's reproduction.
- 🧩 **An edit to a hub file starts a full recheck.** A hub file is one that most files depend on: the English catalog (through the typed keys in `src/i18n/i18next.d.ts`) or the `@/types` barrel. One added catalog key costs 77 s. A new export on a leaf component costs 11 s.
- 📈 **The full recheck crossed 60 s during the window.** Its median rose from 45.7 s to 70.6 s while the typed catalog grew from 0 to 703 KB. So "over 60 s" mostly counts the full rechecks of 2026-12-05 onward.
- 🖥️ **Load adds time but does not cause the slow runs.** A FormamorphServer gate overlapped 9 of the 54 runs and adds about 20 s.

The real cost is wider than the 54: 124 of 258 runs (48%) were full rechecks. They used 131 of the 158 typecheck minutes in the window.

## Data

- **Source:** `.git/ticket-worktrees/gate-runs.jsonl` in the main checkout, and the same file in FormamorphServer.
- **Window:** 2026-12-04T00:00Z to 2026-12-07T08:25Z, the range of the spec and the audit script. It has 258 typecheck runs and 54 over 60 s, with a median of 21.6 s. The ticket's 261 and 55 came from a later cut of the log.
- **Position:** the run's number in its branch's typecheck runs, counted over the whole log. For the main checkout, it counts all main-checkout runs.

### Runs by time band

| Band | What it is | Runs | Minutes |
|---|---|---|---|
| under 30 s | partial recheck (max 28.8 s, median 10.7 s) | 134 | 26.8 |
| 30–60 s | full recheck | 70 | 57.3 |
| over 60 s | full recheck | 54 | 73.9 |

The slowest partial run (28.8 s) would need to slow down 2.1 times to pass 60 s. A server gate overlap adds about 20 s, not that much. So the slow runs are taken as full rechecks. The 229.6 s run failed with exit 2, so it may hold a type error, not only a recheck.

### The 54 runs by kind and position

| Kind | Under 30 s | 30–60 s | Over 60 s |
|---|---|---|---|
| prepare | 62 | 30 | **31** |
| self-run | 59 | 33 | **19** |
| main | 13 | 7 | **4** |

| Position | Under 30 s | 30–60 s | Over 60 s |
|---|---|---|---|
| 1 (first run of the branch) | 37 | 27 | **16** |
| 2 | 41 | 19 | **18** |
| 3 | 25 | 12 | **13** |
| 4 or later | 31 | 12 | **7** |

The main checkout's four slow runs are positions 16, 17, 18 and 24.

| Day | Runs 30 s or more | Median of those | Over 60 s | English catalog size at a landing that day |
|---|---|---|---|---|
| 2026-12-04 | 25 | 45.7 s | 4 | 0 → 0.1 KB |
| 2026-12-05 | 58 | 51.7 s | 19 | 10 KB → 186 KB |
| 2026-12-06 | 37 | 68.5 s | 28 | 685 KB |
| 2026-12-07 | 4 | 70.6 s | 3 | 703 KB |

<details>
<summary>All 54 slow runs</summary>

| # | Started (UTC) | Kind | Position | Typecheck s | Queue wait s | Server gate overlap | Branch |
|---|---|---|---|---|---|---|---|
| 1 | 12-04 04:23 | prepare | 2 | 65.6 | 0 |  | view-test-cost-02 |
| 2 | 12-04 09:38 | prepare | 2 | 98.0 | 0 |  | view-test-cost-04 |
| 3 | 12-04 16:15 | self-run | 1 | 60.7 | 64 |  | translation-setup-04 |
| 4 | 12-04 16:56 | self-run | 3 | 60.7 | 289 |  | translation-setup-03 |
| 5 | 12-05 08:14 | prepare | 3 | 71.7 | 0 |  | script-landing-01 |
| 6 | 12-05 08:28 | self-run | 1 | 115.5 | 134 | yes | catalog-move-05 |
| 7 | 12-05 08:45 | self-run | 1 | 68.7 | 720 |  | translation-corrections-07 |
| 8 | 12-05 08:46 | prepare | 2 | 83.6 | 1044 | yes | script-landing-02 |
| 9 | 12-05 08:58 | self-run | 3 | 98.8 | 718 |  | catalog-move-05 |
| 10 | 12-05 09:18 | prepare | 4 | 229.6 | 849 |  | catalog-move-05 |
| 11 | 12-05 09:18 | prepare | 2 | 64.3 | 2464 |  | catalog-move-06 |
| 12 | 12-05 09:32 | prepare | 3 | 67.8 | 2392 |  | script-landing-06 |
| 13 | 12-05 09:35 | prepare | 3 | 76.3 | 3245 | yes | translation-corrections-07 |
| 14 | 12-05 12:23 | prepare | 2 | 85.4 | 25 |  | script-landing-08 |
| 15 | 12-05 12:33 | prepare | 2 | 84.9 | 0 | yes | script-landing-04 |
| 16 | 12-05 12:48 | self-run | 1 | 71.9 | 0 |  | script-landing-10 |
| 17 | 12-05 12:53 | prepare | 2 | 60.4 | 0 | yes | script-landing-10 |
| 18 | 12-05 13:17 | prepare | 3 | 72.6 | 0 | yes | script-landing-04 |
| 19 | 12-05 22:14 | prepare | 2 | 60.4 | 556 |  | script-landing-09 |
| 20 | 12-05 22:43 | prepare | 2 | 120.1 | 0 |  | catalog-move-10 |
| 21 | 12-05 22:43 | prepare | 3 | 78.9 | 680 |  | catalog-move-11 |
| 22 | 12-05 22:55 | self-run | 1 | 94.6 | 583 |  | catalog-move-12 |
| 23 | 12-05 23:22 | main | 16 | 63.9 | 0 |  | main checkout |
| 24 | 12-06 02:31 | prepare | 2 | 121.6 | 0 |  | catalog-move-16 |
| 25 | 12-06 03:03 | prepare | 3 | 77.5 | 0 |  | catalog-move-14 |
| 26 | 12-06 11:42 | prepare | 2 | 64.9 | 256 |  | catalog-move-18 |
| 27 | 12-06 13:28 | prepare | 2 | 101.1 | 257 |  | catalog-move-22 |
| 28 | 12-06 13:41 | self-run | 1 | 100.2 | 315 |  | library-migration-09 |
| 29 | 12-06 13:51 | prepare | 2 | 79.1 | 612 |  | library-migration-09 |
| 30 | 12-06 15:18 | self-run | 1 | 76.8 | 32 |  | library-migration-06 |
| 31 | 12-06 15:19 | self-run | 1 | 76.8 | 106 |  | library-migration-04 |
| 32 | 12-06 15:21 | self-run | 2 | 65.8 | 176 |  | catalog-move-20 |
| 33 | 12-06 15:35 | prepare | 3 | 100.7 | 588 |  | library-migration-04 |
| 34 | 12-06 15:51 | prepare | 3 | 114.8 | 621 | yes | catalog-move-20 |
| 35 | 12-06 15:59 | self-run | 1 | 112.5 | 1122 |  | library-migration-05 |
| 36 | 12-06 16:24 | prepare | 4 | 85.6 | 0 | yes | catalog-move-20 |
| 37 | 12-06 16:40 | self-run | 1 | 61.7 | 96 |  | library-migration-07 |
| 38 | 12-06 16:42 | prepare | 3 | 62.1 | 140 |  | library-migration-05 |
| 39 | 12-06 17:13 | self-run | 3 | 62.1 | 0 |  | catalog-move-21 |
| 40 | 12-06 17:15 | self-run | 1 | 96.2 | 268 |  | library-migration-08 |
| 41 | 12-06 17:21 | prepare | 4 | 78.8 | 149 | yes | catalog-move-21 |
| 42 | 12-06 18:13 | main | 17 | 64.8 | 0 |  | main checkout |
| 43 | 12-06 18:39 | prepare | 2 | 79.3 | 0 |  | seasonal-menu-01 |
| 44 | 12-06 18:50 | prepare | 3 | 68.5 | 0 |  | seasonal-menu-01 |
| 45 | 12-06 18:54 | self-run | 1 | 74.1 | 300 |  | catalog-move-26 |
| 46 | 12-06 19:02 | self-run | 1 | 64.4 | 0 |  | seasonal-menu-02 |
| 47 | 12-06 19:06 | prepare | 2 | 68.5 | 0 |  | seasonal-menu-02 |
| 48 | 12-06 19:07 | prepare | 2 | 84.2 | 519 |  | catalog-move-26 |
| 49 | 12-06 19:24 | prepare | 1 | 61.7 | 214 |  | seasonal-menu-04 |
| 50 | 12-06 19:33 | prepare | 2 | 74.3 | 0 |  | seasonal-menu-03 |
| 51 | 12-06 19:47 | main | 18 | 79.8 | 0 |  | main checkout |
| 52 | 12-07 07:15 | self-run | 1 | 69.4 | 16 |  | catalog-move-24 |
| 53 | 12-07 07:38 | self-run | 1 | 82.3 | 0 |  | new-year-menu-01 |
| 54 | 12-07 08:17 | main | 24 | 71.7 | 402 |  | main checkout |

</details>

## Reproduction

All runs used `node scripts/typecheck.mjs` (the project's typecheck script) in the ticket 11 worktree at `9b5d950e6`, after `python ~/.claude/hooks/ticket_gates.py --wait` reported the lock free. No gate run overlapped them: the run log's only entry after the claim ended at 11:53:47Z, before the first run. Each temporary edit was reverted with the Edit tool or `git restore`.

| Run | State | Time | Exit |
|---|---|---|---|
| First run in the new worktree | seeded | 9.7 s | 0 |
| Again, no change | warm | 9.1 s | 0 |
| ⚡ **Fast:** new export on a leaf component (`EventBanner.tsx`, 2 importers) | warm | 10.8 s | 0 |
| 🐢 **Slow:** one added key in `locales/en/shared.json` | warm | **77.3 s** | 0 |
| Key removed again | warm | 71.3 s | 0 |
| New exported type in `src/types/index.ts` | warm | **70.6 s** | 0 |
| Type removed again | warm | 70.3 s | 0 |
| `enableSelector: 'optimize'` in `i18next.d.ts` | warm | 69.2 s | 2 (10,373 errors) |
| `resources` removed from `i18next.d.ts` (keys untyped) | warm | **57.5 s** | 0 |
| File restored | warm | 63.0 s | 0 |
| Again, no change | warm | 8.2 s | 0 |

- A run with nothing to recheck still takes about 9 s. That is the parse and bind floor.
- Untyped keys make a full recheck 13–20 s cheaper. They do not make it partial: the program itself costs about 57 s today.
- `'optimize'` is not a drop-in. The code uses the strict `$.<ns>.key` paths.

**Seed safety.** The script copies the seed only when the worktree has no build info of its own. It publishes on every exit 0, so the runs with a temporary edit that passed also published. tsc compares each file's stored version with the file on disk. So a seed from another tree costs time and never gives a wrong result. The seed was replaced, not left as found: the last run published a seed of the clean tree at `9b5d950e6`. The final check was `git status --short` with no output and an 8.2 s warm rerun.

## Causes tested

The shares overlap. One run can have a hub edit, a seeded start and a server overlap at the same time.

| Cause | Verdict | Share of the 54 | Evidence |
|---|---|---|---|
| Edit to a type most files import | ✅ **Confirmed. This is the trigger.** 54 of 54 by inference | A hub edit is the only edit found that gives a full recheck: 77.3 s and 70.6 s, against 10.8 s for a leaf edit. The log cannot name each run's hub edit. The catalog was the busiest hub: 24 of 53 landings on 2026-12-05 and 06 (UTC) edited `locales/en/*.json`, and Catalog Move and Translation tickets own 23 of the 54 runs. |
| Missing or stale seed in a new worktree | ⚠️ **Partly, through the cause above** | at most 16 (30%) | 16 slow runs are a branch's first run. The seed was never missing. 37 of 79 branch first runs were under 30 s, so the seed works. A first run is full only when the seed's tree and this tree differ in a hub file. That happens when the seed came from a branch with its own catalog edits, when main landed one, or when this branch made one. The log cannot tell these apart. |
| Config or package change | ❌ **No** | 0 | `tsconfig.json` did not change in the window. `package.json` added `i18next` and `react-i18next` (2026-12-04 14:12Z), plus lint-only dev packages. No slow run followed within 2 hours. |
| Build info written by another checkout | ❌ **Not on its own** | 0 beyond the seed row | The main checkout's build info is its own. Worktrees read only the seed, and tsc checks each file's version (see Seed safety). A foreign build info costs a recheck only where its tree differs. That is the seed row above. |
| Machine load (FormamorphServer gate runs) | ⚠️ **Adds time, does not cause** | 9 (17%) overlapped | Runs of 30 s or more: median 76.3 s with an overlap (13 runs), against 56.3 s without (111 runs). Overlap explains the size of some outliers, such as 115.5 s and 114.8 s. It does not explain why a run was full. Queue wait, used as a sign of a busy machine, made no difference (58.6 s against 56.7 s). The 229.6 s run failed with exit 2 and had no overlap. |
| Growth of the full-recheck cost | ✅ **Confirmed. This is why 60 s was crossed.** | 50 of the 54 fall on 2026-12-05 to 07 | The daily median of full rechecks rose from 45.7 s to 70.6 s as the typed catalog grew to 703 KB and code moved to `t()`. The typed keys account for 13–20 s of a full recheck today. |

**Not measured:** dev servers, sessions' own test or build runs, editor language servers, and the time between a branch's runs. The log does not record them.

## Fix candidates

None was built. The estimates use the window: 124 full rechecks used 110.5 minutes more than partial runs would have (10 s each).

| Fix | What it saves | Cost and risk |
|---|---|---|
| **Make catalog edits leaf edits.** Drop `resources` from the gate's typecheck, and check keys some other way (an `i18next-cli` key check, or a separate typecheck of only the files that call `t()`). | A catalog edit would cost about 10 s instead of about 70 s. That covers the share of the 110.5 minutes caused by catalog edits, which the log cannot measure. On a heavy catalog day it is most of them. A full recheck also gets 13–20 s cheaper. | It loses compile-time key safety in the main typecheck, and needs a replacement check. This is a design decision. Catalog Move closed on 2026-12-07 (`9702552ad`), so catalog churn, and the saving, may already be falling. |
| **TypeScript 7.** `npm view typescript` lists 7.0.2 as latest. The repo has 6.0.3. | UNVERIFIED: this repo was not timed on 7.x, and 7.x support for `--incremental` build info was not checked. | A compiler upgrade, and a spike to measure first. It would make every recheck cheaper, whatever triggered it. |
| **Publish the seed only from the main checkout's tree** (after a landing), never from a branch with its own edits. | Only first runs whose seed came from a branch with a hub edit. That is at most 16 of the 54, and the log cannot split them. | A small script change. It does not help when main moved or the branch edits a hub file itself. |

**Recommendation:** measure TypeScript 7 first. It is the one fix that shortens every full recheck, including those from `@/types` edits. Only the user can decide whether to drop typed keys from the gate, so that needs a ruling.
