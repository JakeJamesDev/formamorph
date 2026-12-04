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

## Computed style after the reveal and stack changes

Measured 2026-12-04 at `b041803c1`, for [View Test Cost ticket 04](../../specs/view-test-cost/issues/04-computed-style-measurement.md). The reveal wait is off by default (ticket 02) and elements record no stack (ticket 03).

**Short answer:** computed style is still about a fifth of the CPU time in both view test groups. The setup's wrapper adds about 40% of that. A cache per element, cleared by any DOM change, broke no test and is the one option worth building. Its loaded saving, 8.9% (`GameViewer`) and 6.7% (`WorldEditor`), is within this machine's noise in each group.

### How it was measured

- **Profiles:** one file alone, under the gate lock, with a CPU profile taken by Node's inspector inside the test worker (500 µs samples). The same two files as above: `GameViewer.rerollOptions` and `WorldEditor.scriptsTab`.
- **Loaded pairs:** the method of the spec's Testing Decisions. One arm is one parallel run of the 93 `GameViewer` files or the 90 `WorldEditor` files at the default worker count, under the gate lock. Each pair is a baseline arm and an option arm, in alternating order. The saving is over the files green in both arms.
- **Peer CPU** is the CPU seconds that every process outside the arm used while it ran. A pair is out when a peer test, typecheck or gate run started during only one of its arms. A peer run present in both arms stays.
- **The options** were temporary setup files, loaded after the shared setup. None is in the commit.

| Option | What the arm did |
|---|---|
| (a) No wrapper | jsdom's own `getComputedStyle`: one snapshot per call. |
| (b) Cache per render | The live wrapper stays. Each element keeps one snapshot until the DOM changes. A `MutationObserver` on the document clears the cache. Each read first calls `takeRecords()`, so a change in the same task also clears it. |
| (c) No hidden check | Testing Library's `defaultHidden: true`. A role query then reads no computed style. It is the upper limit of any narrower read. |

### 1. Query time that is left

From the profiles. Inclusive CPU time; the share is of the file's profiled time.

| | `GameViewer.rerollOptions` | `WorldEditor.scriptsTab` |
|---|---|---|
| Profiled time | 86.5 s | 32.4 s |
| Role and text queries | 14.5 s (16.7%) | 6.4 s (19.6%) |
| Computed style, all | 17.5 s (20.1%) | 6.9 s (21.3%) |
| · inside queries | 12.4 s | 4.9 s |
| · outside queries (Radix, Floating UI, the app) | 5.0 s | 2.0 s |
| Idle | 2.3 s (2.7%) | 1.7 s (5.1%) |

- Before ticket 02, queries were 34% of `rerollOptions`' profile, 80 s of query time. 14.5 s is left.
- The tests ran 82 s and 29 s, with 305 s and 96 s of peer CPU in the run.
- jsdom caches each element's cascade until any DOM change, so most of a call's cost is the copy of the declaration and the resolved values. The colors walk up the ancestors. The app's CSS is not loaded in tests (`css: false`).

### 2. What the wrapper adds

The wrapper returns a proxy over one snapshot, and each property read takes a new one. A role query reads one property per call, so each call pays for two snapshots where one would do.

| | `GameViewer.rerollOptions` | `WorldEditor.scriptsTab` |
|---|---|---|
| The snapshot made by the call | 8.7 s | 4.0 s |
| The snapshot made by each property read | 7.5 s | 2.6 s |
| **Wrapper share of computed style** | **43%** | **38%** |
| Wrapper share of profiled time | 8.6% | 7.9% |

The plain call costs about the first row. The second row is what the wrapper adds.

### 3. What each option saves

Savings over the files green in both arms. Wall time, test time and exit code per arm. Peer CPU is baseline / option.

**`GameViewer`, 93 files**

| Pair | Baseline | Option | Saving | Peer CPU | Kept |
|---|---|---|---|---|---|
| (a) p1, baseline first | 137 s, 1,194 s, 0 | 143 s, 1,290 s, 0 | -8.1% | 431 / 314 s | ❌ a FormamorphServer test run started in the option arm |
| (a) p2, option first | 149 s, 1,336 s, 0 | 122 s, 1,133 s, 0 | 15.2% | 460 / 392 s | ❌ a test run and a gate run started in the option arm and ran into the baseline arm |
| (a) p3, baseline first | 153 s, 1,426 s, 0 | 146 s, 1,305 s, 0 | 8.5% | 687 / 794 s | ❌ a test run in the baseline arm, a Playwright run in the option arm |
| (a) p4, option first | 148 s, 1,363 s, 0 | 133 s, 1,225 s, 0 | **10.1%** | 740 / 641 s | ✅ one Playwright run in both arms |
| (a) p5, baseline first | 129 s, 1,170 s, 0 | 123 s, 1,130 s, 0 | 3.4% | 491 / 479 s | ❌ a typecheck started in the option arm |
| (a) p6, baseline first | 123 s, 1,116 s, 0 | 122 s, 1,046 s, 0 | 6.2% | 432 / 360 s | ❌ a `node --test` run in the baseline arm, a typecheck in the option arm |
| (b) p1, baseline first | 145 s, 1,301 s, 0 | 116 s, 1,056 s, 0 | **18.8%** | 392 / 356 s | ✅ |
| (b) p2, option first | 126 s, 1,100 s, 0 | 118 s, 1,112 s, 0 | **-1.1%** | 372 / 392 s | ✅ |
| (b) p3, baseline first | 133 s, 1,208 s, 0 | 128 s, 1,207 s, 0 | 0.1% | 499 / 369 s | ❌ a `node --test` run started in the option arm |
| (b) p4, option first | 192 s, 1,842 s, 0 | 151 s, 1,344 s, 0 | 27.0% | 813 / 625 s | ❌ a gate run and a `node --test` suite started in the baseline arm |
| (b) p5, baseline first | 127 s, 1,147 s, 0 | 116 s, 1,050 s, 0 | 8.4% | 347 / 305 s | ❌ a test run started in the option arm |
| (c) p1, baseline first | 134 s, 1,273 s, 0 | 120 s, 1,092 s, 1 | **14.1%** | 393 / 386 s | ✅ |
| (c) p2, option first | 138 s, 1,327 s, 0 | 130 s, 1,104 s, 1 | **16.5%** | 488 / 402 s | ✅ |

**`WorldEditor`, 90 files**

| Pair | Baseline | Option | Saving | Peer CPU | Kept |
|---|---|---|---|---|---|
| (a) p1, baseline first | 82 s, 852 s, 0 | 87 s, 927 s, 1 | -6.5% | 267 / 298 s | ❌ a Playwright run started in the option arm |
| (a) p2, option first | 86 s, 913 s, 0 | 80 s, 854 s, 1 | 8.2% | 261 / 279 s | ❌ a test run started in the option arm |
| (a) p3, baseline first | 98 s, 971 s, 0 | 86 s, 942 s, 1 | 4.8% | 408 / 347 s | ❌ a gate run and a `node --test` suite in the baseline arm |
| (a) p4, option first | 85 s, 904 s, 0 | 85 s, 928 s, 1 | **-0.7%** | 265 / 263 s | ✅ |
| (a) p5, baseline first | 87 s, 933 s, 0 | 97 s, 1,053 s, 1 | -10.8% | 355 / 469 s | ❌ a gate run in the baseline arm, a test run in the option arm |
| (a) p6, option first | 87 s, 920 s, 0 | 87 s, 930 s, 1 | 1.2% | 386 / 285 s | ❌ a Playwright run started in the baseline arm |
| (a) p7, baseline first | 90 s, 1,001 s, 0 | 84 s, 912 s, 1 | **10.7%** | 321 / 321 s | ✅ |
| (b) p1, baseline first | 82 s, 884 s, 0 | 76 s, 790 s, 0 | **10.6%** | 238 / 221 s | ✅ |
| (b) p2, option first | 95 s, 1,077 s, 0 | 80 s, 837 s, 0 | 22.3% | 431 / 259 s | ❌ a `node --test` run started in the baseline arm |
| (b) p3, option first | 95 s, 1,048 s, 0 | 82 s, 851 s, 0 | 18.8% | 421 / 281 s | ❌ a `node --test` run started in the baseline arm |
| (b) p4, option first | 94 s, 1,019 s, 0 | 85 s, 877 s, 0 | 13.9% | 399 / 328 s | ❌ a test run in the option arm, a typecheck in the baseline arm |
| (b) p5, baseline first | 100 s, 1,124 s, 0 | 113 s, 1,191 s, 0 | -6.0% | 447 / 670 s | ❌ prepares, gate runs and test suites in both arms, more in the option arm |
| (b) p6, option first | 84 s, 891 s, 0 | 83 s, 866 s, 0 | **2.7%** | 302 / 393 s | ✅ |
| (c) p1, baseline first | 87 s, 937 s, 0 | 97 s, 982 s, 1 | -4.7% | 309 / 528 s | ❌ a test run with coverage in the baseline arm |
| (c) p2, option first | 90 s, 1,005 s, 0 | 91 s, 949 s, 1 | 5.8% | 362 / 326 s | ❌ a prepare and a `node --test` suite started in the option arm |
| (c) p3, baseline first | 85 s, 913 s, 0 | 85 s, 917 s, 1 | -0.5% | 319 / 240 s | ❌ a test run started in the baseline arm |
| (c) p4, option first | 86 s, 917 s, 0 | 83 s, 875 s, 1 | **4.6%** | 344 / 305 s | ✅ |
| (c) p5, baseline first | 96 s, 1,059 s, 0 | 97 s, 1,063 s, 1 | -0.4% | 504 / 553 s | ❌ a gate run in the baseline arm, a `node --test` run in the option arm |
| (c) p6, option first | 82 s, 861 s, 0 | 82 s, 850 s, 1 | 1.1% | 288 / 241 s | ❌ a prepare started in the option arm |
| (c) p7, baseline first | 82 s, 863 s, 0 | 94 s, 976 s, 1 | -12.9% | 297 / 511 s | ❌ a lint run in both arms, a test run started in the option arm |

**The kept pairs**

| Option | `GameViewer` | `WorldEditor` | Red tests in each option arm |
|---|---|---|---|
| (a) No wrapper | 10.1%: one pair | -0.7%, 10.7%: mean **5.0%** | 3 |
| (b) Cache per render | 18.8%, -1.1%: mean **8.9%** | 10.6%, 2.7%: mean **6.7%** | 0 |
| (c) No hidden check | 14.1%, 16.5%: mean **15.3%** | 4.6%: one pair | 8 |

- **Noise.** The kept `GameViewer` baseline arms spread from 1,100 s to 1,363 s of test time, the `WorldEditor` ones from 884 s to 1,001 s. Only (c) on `GameViewer` has two kept pairs that agree and are both above 10%. Each other result is within noise in its group alone. By Q17 it is no saving measured.
- **The profiles agree with (a) and (b).** Alone, with the cache, computed style fell from 17.5 s to 6.5 s in `rerollOptions` and from 6.9 s to 3.1 s in `scriptsTab`. Test time fell from 82 s to 62 s and from 29 s to 21 s. Peer CPU also fell (305 to 177 s, 96 to 68 s), so those two runs are not a pair.
- **Load.** Every arm had 220 to 810 s of peer CPU. A stuck `node.exe` used about one core the whole time, about 80 to 150 s per arm. 23 of 33 pairs were discarded.
- **Excluded files** (red in the option arm, Q5). (a) on `WorldEditor`: `bench` and `inPlayMobile`, 2.4% to 2.6% of the baseline arm. (c) on `GameViewer`: `panelRails`, 2.9%. (c) on `WorldEditor`: `inPlayMobile` and `tabNavigation`, 1.4% to 1.6%. Each is under Q5's 10%.

### 4. What each option breaks or stops testing

From the option arms. Each listed test was red in every arm of its option.

**(a) No wrapper: 3 tests red, all in `WorldEditor`.** No `GameViewer` test was red.

- `WorldEditor.bench` › reaches the sheet through the same popover, and closes it to show an item
- `WorldEditor.inPlayMobile` › hides the note while the sheet is open, and shows it and focuses the field after it closes
- `WorldEditor.inPlayMobile` › hides the flask, and closes when the Bench sheet opens

This is why the wrapper exists (`e22b04cd0`). Radix Presence keeps the style from mount and reads the exit animation from it on close. With a snapshot, a sheet skips its closing state. The bench test then finds no "Test Bench" dialog.

**(b) Cache per render: no test red** in 11 option arms (5 `GameViewer`, 6 `WorldEditor`).

What it would miss, by reading:

- **Class changes and inline `style` writes are seen.** Both are attribute changes, and jsdom writes `element.style.x = …` through the `style` attribute. The observer watches attributes, children and text on the whole document.
- **A CSSOM write is not seen.** `insertRule` and `deleteRule` change no node, so the cache keeps the old value until the next DOM change.
- **A state selector is not seen.** A `:hover` or `:focus` rule that starts to match changes no node. jsdom's own cascade cache has the same gap, so the wrapper reads stale there today too.
- The app's CSS is not loaded in tests, so the rules in play come from jsdom's default sheet, inline styles and `<style>` tags that libraries add. A `<style>` tag's text change is a DOM change and is seen.

**(c) No hidden check: 8 tests red.**

- `GameViewer.panelRails`: 6 of its tests, among them "shows one drawer at a time" and "closes on a second click on its icon, on Escape, and on a click on the narration". A closed drawer is found by role, so `expect(openDrawer()).toBeNull()` fails.
- `WorldEditor.tabNavigation` › names the current tab and keeps the list inert while closed. The closed tab list is found.
- `WorldEditor.inPlayMobile` › hides the flask, and closes when the Bench sheet opens.

It also stops testing, in every view test, that a role query skips what a player cannot see. A query could match a hidden copy of a control and pass. The variant that keeps the hidden check, a read of `display` and `visibility` once per element per query, was not measured. Its saving is at most (c)'s.

### Recommendation

**Build (b), the cache per render, as one change to the shared test setup.** It is the only option that broke no test. The profiles show it removes more than half of the computed style time. Its loaded pairs alone are within noise, so the seconds below are an estimate from their means, not a measured saving.

| | Expected saving per median green test gate |
|---|---|
| (b) Cache per render | **about 10 s** (range 1 to 20 s over the kept pairs) |
| (a) No wrapper, for comparison | about 10 s (one `GameViewer` pair), with 3 red tests |
| (c) No hidden check, for comparison | about 14 s (one `WorldEditor` pair), with 8 red tests and the hidden check gone |

How the seconds were made:

- Start from the slow-test timing cache above, less the savings of tickets 02 and 03.
  - `GameViewer`: 1,840 s × (1 − 26.6%) = 1,351 s.
  - `WorldEditor`: 1,259 s × (1 − 21.7%) = 986 s.
  - The other 2,234 s stay, for 4,571 s in all. This assumes the two tickets saved nothing outside their groups.
- The median green test gate scales the same way: 302 s × 4,571 / 5,333 = 259 s.
- Saving = 259 s × (1,351 / 4,571 × the `GameViewer` mean + 986 / 4,571 × the `WorldEditor` mean). The range uses the lowest and the highest kept pair of each group.
- A build ticket should measure (b) again with the loaded method, at a time when fewer peer runs overlap.
