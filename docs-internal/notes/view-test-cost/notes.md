# View test cost

Where a slow view test spends its time. Measured 2026-12-03 at `81fbfa610`, for [Prepare Speed ticket 04](../../specs/prepare-speed/issues/04-view-test-cost.md).

**Short answer:** most `GameViewer` test time is spent waiting for the narration's real-time reveal. Turning it off removes 45% and 68% of test time in the two files measured. `WorldEditor` tests have no such wait. Their time goes to mounting and rendering. Module import is 2% to 6% of `GameViewer` wall time with a warm cache and about 9% in the `WorldEditor` file.

## The three files

Ranked by the slow-test timing cache (median idle time per test, summed per file).

| File | Cached time | Tests | Over 2 s | Why |
|---|---|---|---|---|
| `GameViewer.rerollOptions` | 228 s | 98 | 52 | Heaviest file of all. |
| `GameViewer.lateLanding` | 70 s | 13 | 13 | Most seconds per test (5.4 s) of the heavy files. |
| `WorldEditor.scriptsTab` | 86 s | 77 | 8 | Heaviest `WorldEditor` file. |

`GameViewer.rerollMemory` (101 s, 33 tests) ranks second for `GameViewer`, and `GameViewer.rerollStop` (80 s, 19 tests) also ranks above `lateLanding`. Both were left out: two reroll files tell one story, and `lateLanding` spends more per test.

The cache holds 98 tests for `rerollOptions`. The file runs 104 today. The cache claims to take load out of each time, yet it reads 228 s where the quiet run took 152 s. The cause was not checked, so cached seconds are used for ranking and for shares of the total only.

## How it was measured

- Each run was one file alone, with the gate lock held for that run. 35 measured runs, plus one smoke run of a single test. All green. The full suite never ran.
- Temporary code wrapped Testing Library's `render`, `fireEvent`, `act`, queries and waits. It lives outside git and is not in the commit.
- Categories are exclusive. *Mount* is `render` plus the first wait after it, when no event fired in between. *User events* includes synchronous `act`. *Waits* is `waitFor`, `findBy*` and awaited `act`. *Other* is the rest of the test, hooks included.
- A wait is wall time. React renders and queries that run inside a wait count as wait. The CPU profile and the switch-off runs below split it.
- **Load matters.** The first batch ran while the machine was busy: `rerollOptions` took 206 to 232 s of test time, against 152 s later. The shares below come from the quiet runs. Switch-off runs are compared with the quiet baselines. These first runs had no quiet baseline beside them: `lateLanding` reveal, stack traces and all, and `scriptsTab` stack traces and stub. Their batch held a `scriptsTab` baseline of 27.8 s, taken as the load fell.

## Time shares per file

Quiet runs. The module cache was warm, except in the first `rerollOptions` run. Two runs per file; the table shows both as a / b.

| | `rerollOptions` | `lateLanding` | `scriptsTab` |
|---|---|---|---|
| **Wall time of the run** | 164.8 s / 157.8 s | 61.7 s / 61.1 s | 29.9 s / 29.9 s |
| Module import, per file | 10.9 s / 3.8 s | 3.7 s / 3.7 s | 2.7 s / 2.4 s |
| Environment + setup | 0.5 s / 0.4 s | 0.4 s / 0.4 s | 0.4 s / 0.4 s |
| **Test time** | 152.4 s / 152.8 s | 56.6 s / 56.3 s | 26.0 s / 26.3 s |
| · Waits | 87.6% / 87.1% | 91.7% / 91.7% | 4.4% / 4.5% |
| · User events | 5.0% / 5.3% | 4.2% / 4.3% | 30.1% / 29.4% |
| · Mount | 5.3% / 5.5% | 2.5% / 2.3% | 40.7% / 41.1% |
| · Queries outside waits | 1.8% / 1.8% | 1.5% / 1.5% | 18.9% / 18.7% |
| · Cleanup + other | 0.4% / 0.4% | 0.2% / 0.2% | 5.9% / 6.2% |
| Median test | 1.49 s / 1.50 s | 4.27 s / 4.18 s | 0.31 s / 0.32 s |

Import, environment, test time and Vitest itself (0.8 to 1.1 s) add up to the wall time. The five shares add up to the test time. The first `rerollOptions` import was partly cold, so its wall time is about 7 s high.

**Per test.** Import is paid once per file, so a test's share is the file's import divided by its tests: 36 ms, 281 ms and 31 ms (second warm run). The other shares vary by test (10th / 50th / 90th percentile of the share, second warm run):

| | `rerollOptions` | `lateLanding` | `scriptsTab` |
|---|---|---|---|
| Waits | 83 / 89 / 90% | 90 / 92 / 94% | 0 / 0 / 12% |
| User events | 3 / 5 / 9% | 3 / 4 / 5% | 14 / 26 / 46% |
| Mount | 3 / 4 / 9% (mean 80 ms) | 1 / 2 / 3% (mean 101 ms) | 23 / 41 / 61% (mean 140 ms) |
| Queries outside waits | 1 / 2 / 2% | 1 / 1 / 2% | 11 / 19 / 26% |

**Cold cache.** A fresh worktree has no module cache, so its first prepare pays more import. Cold import, on the busy machine, was 12.5 s, 15.2 s and 10.5 s. A full run was not measured cold.

**Wall time of the busy-machine runs.** `rerollOptions`: cold 245.8 s, untimed 221.4 s, profile 237.3 s. `lateLanding`: cold 91.5 s, warm 75.7 s, untimed 85.8 s, profile 68.3 s. `scriptsTab`: cold 45.5 s, warm 49.5 s, untimed 48.9 s, profile 45.0 s, and a warm run as the load fell, 36.2 s. The untimed runs had no wrappers and a cold cache. Their test time was within 12% of the timed cold run in either direction, so wrapper overhead is not visible above the load noise.

## What the waits hold

### CPU profile, one run per file (busy machine)

Each sample is in one row only.

| Share of profiled time | `rerollOptions` | `lateLanding` | `scriptsTab` |
|---|---|---|---|
| Idle (a timer is pending, no work) | 2% | **45%** | 4% |
| Element creation in React's development build | 30% | 22% | 27% |
| Other React rendering and commits | 22% | 17% | 40% |
| Role and text queries | **34%** | 2% | 15% |
| Computed style outside queries | 2% | 1% | 5% |
| Garbage collection | 2% | 1% | 3% |
| Rest (imports, sandbox, jsdom, test code) | 8% | 13% | 6% |

- **Element creation** is slow because React's development build records a stack trace for each element, up to 10,000 per reset.
- **Queries** are slow because `getByRole` reads the computed style of many elements. 76 s of the 80 s of query time in `rerollOptions` is under jsdom's `getComputedStyle` (inclusive time; a little is outside queries). `waitFor` repeats the query on each DOM change.
- The test setup wraps `getComputedStyle` so each property read takes a new snapshot. That multiplies the cost.

### The profile alone misleads

`rerollOptions` looks like a query problem. It is not. Its turn waits for the same real-time reveal as `lateLanding`. While the reveal runs, `waitFor` polls with an expensive query, so the CPU is busy and the idle share reads 2%.

### Switch-off runs

Each run turned off one cost in the temporary code only. "No reveal wait" skips the wait for the reveal to drain and sets `TURN_CHROME_ENTER_MS` to 0. It does not turn off the reveal animation. All tests passed in each run. Where a second run exists, both are shown.

| Test time | `rerollOptions` | `lateLanding` | `scriptsTab` |
|---|---|---|---|
| Baseline | 152.4 / 152.8 s | 56.6 / 56.3 s | 26.0 / 26.3 s |
| No reveal wait at turn end | **83.2 / 83.4 s (-45%)** | **18.2 / 18.4 s (-68%)** | not run |
| No stack traces on elements | 138.7 / 138.8 s (-9%) | 50.1 / 49.9 s (-11%) | 22.6 / 21.6 s (-17%) |
| Computed style replaced by a stub | 130.2 / 131.1 s (-14%) | not run | not run |
| `getComputedStyle` without the setup wrapper | 145.0 s (-5%, one run) | not run | not run |
| Reveal + stack traces + stub | 55.5 s (-64%, one run) | 12.9 s (-77%, one run) | 16.8 / 17.5 s (-33%, stack traces + stub only) |

Wall time of these runs. The marked ones (*) paid a cold import, 10 to 11 s.

| | `rerollOptions` | `lateLanding` | `scriptsTab` |
|---|---|---|---|
| Reveal | 95.8* / 88.1 s | 30.3* / 23.5 s | – |
| Stack traces | 143.7 / 144.3 s | 61.8* / 54.7 s | 26.5 / 25.5 s |
| Stub | 134.9 / 137.1 s | – | – |
| Unwrapped | 150.1 s | – | – |
| Combined | 60.3 s | 17.8 s | 20.5 / 21.3 s |

With no reveal wait, tests over 2 s in `lateLanding` fell from 13 to 1 and 0. In `rerollOptions` the quiet baseline has 1 test over 2 s. The busy runs had 38 to 67.

## The largest cost

**The reveal wait at the end of each turn.** `landNarration` in `src/views/GameViewer.tsx` waits for the sentence reveal to drain, then for `TURN_CHROME_ENTER_MS` (220 ms), and only then releases the choices. Both run in real time, so a turn waits even when the stubbed model answers at once. Turns were not counted. The wait cost 0.67 s per test in `rerollOptions` and 2.9 s in `lateLanding`, whose tests play two turns or more.

Evidence:

- The switch-off runs: 69 s of 153 s and 38 s of 56 s, in two runs each, within 1 s of each other.
- The idle time in `lateLanding`: 45% of its profile, 17 s of it in gaps of 60 to 600 ms.
- The wait is not inert. The app re-renders during the reveal and `waitFor` polls, which is why the saving is larger than the idle time alone.

It does not hold for `WorldEditor`. The largest cost there is the mount, 41% of `scriptsTab` test time, about 140 ms per test. No lever measured here removes it.

## Limits

- Three files of 182. The reveal saving rests on two `GameViewer` files.
- The switch-off runs prove the cost, not that the lever is safe in the other files.
- Alone-run times exclude the contention of a full gate. A CPU cost grows under load and a timer wait does not, so the reveal share may be smaller in a loaded gate.
- The mount, query and event shares are React and jsdom work. They grow with load: `scriptsTab` took 26 s quiet and 33 to 45 s busy.

## Recommendation

**Start a view test effort, with the reveal wait as its first and main ticket.** It is one mechanism, it needs no test split, and it covers 70 of 92 `GameViewer` files. Those files play a turn in real time and hold 95% of `GameViewer` test time (a text match on the test files, so approximate).

1. **Reveal wait off by default in `GameViewer` tests.** Files whose subject is the reveal keep it. The risk: a test that relies on the delay changes meaning, so the effort must list the files that keep the wait before it changes the default.
2. **No stack traces on elements in tests.** It is a small change to the shared setup and it also helps `WorldEditor`. Worth a second ticket. The cost: React's owner stacks leave its warnings.
3. **Cheaper computed style.** The stub run is a floor, not a design: it returns fixed answers. Decide after 1, because most of the query time in `rerollOptions` left with the reveal: queries inside waits fell from 62 s to 13 s (two runs on each side).

These numbers give no reason to start on module import. No lever for the mount was found, and file splits were not measured.

### Estimated saving per prepare

Extrapolated from three files, not measured on a prepare.

| | Share of all test time | Saving per median green test gate (302 s) |
|---|---|---|
| Reveal wait | 15% to 22% | about 35 to 80 s |
| All three levers, with the stub as the best case | 29% to 33% | about 70 to 115 s |

How the numbers were made:

- The cache holds 5,333 s of test time: `GameViewer` 1,840 s (35%), `WorldEditor` 1,259 s (24%).
- Reveal: 1,840 s × 95% × (45% to 68%) = 790 to 1,190 s, or 15% to 22%.
- All three: 1,840 s × 95% × (64% to 77%) + 1,259 s × 33% = 1,530 to 1,760 s, or 29% to 33%.
- Seconds: the low end applies the share to the gate as it is. The high end assumes a median commit, which selects 69% of test time, selects all of these view tests (share ÷ 0.69). Both are cut by 20%, an assumed allowance for import and setup.
- The all-three row rests on one combined run per `GameViewer` file and one `WorldEditor` file.
- A commit that selects no `GameViewer` test saves nothing from the reveal lever.
