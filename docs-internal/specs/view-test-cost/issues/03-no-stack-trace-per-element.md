# 03: No Stack Trace Per Element

Status: ready-for-human
Blocked by: 02
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: A small change to the shared test setup with a clear result that a test and a measurement can check. No in-repo example to copy, so it stays on the default model.

## What to build

Tests run with no stack trace recorded per React element. React's development build records one for each element it creates, and that was 22% to 30% of profiled time in three view test files. With it off, test time fell 9% to 17% in those files, each run alone.

- The shared test setup turns the recording off for every test project that uses it.
- One documented switch turns it back on for a run, for a session that needs the owner stack in a React warning.
- The test README names the switch and says what is lost with the recording off.

Measure before and after with the loaded method in the spec's Testing Decisions, once on the `GameViewer` files and once on the `WorldEditor` files. Ticket 02's measurement tools are in the main checkout's `.scratch/reveal-off/`.

## Acceptance criteria

- [x] An element made in a test carries no recorded stack. A test in the setup's own test file checks it. `setup.elementStacks.test.tsx` "records no stack for an element made in a test"; red with the setup call removed.
- [x] With the switch on, the element carries its stack again. The same test file checks it. "records the stack again with the switch on"; red with the switch ignored.
- [x] The `## Landed` section has two pairs per file group: wall time, test time and exit code per arm, and the saving in percent. Three kept pairs per group; see Measurements.
- [x] A React warning in a test still names the failing component or prop, or the `## Landed` section says what it no longer names, with one example before and after. The warnings read the same; see Warnings.
- [x] The test README names the switch. `src/test/README.md`, Element stacks.

## Landed

### How it works

`src/test/elementStacks.ts` replaces React's `recentlyCreatedOwnerStacks` counter with a getter that reads `Infinity`. React records a stack only while that counter is under 10,000, so each element gets React's one shared "unknown owner" stack. `FORMAMORPH_ELEMENT_STACKS=1` puts back a plain counter, which React counts and resets as usual.

### Measurements

One arm is one parallel run of the 93 `GameViewer` files or the 90 `WorldEditor` files at the default worker count, under the gate lock. Base is `FORMAMORPH_ELEMENT_STACKS=1` (React's own recording); Off is the new default. Test time is the sum of test durations. No test failed in any arm, so the saving is over every file (Q5). Peer CPU is the CPU seconds that every process outside the arm used while it ran; batch 1 did not record it.

**`GameViewer`: no saving measured under load; within noise.**

| Pair | Base: wall, test, exit | Off: wall, test, exit | Saving | Peer CPU, base / off | Kept |
|---|---|---|---|---|---|
| Batch 1, pair 1 (Base first) | 163 s, 1,467 s, 0 | 152 s, 1,362 s, 0 | 7.2% | not recorded | ✅ |
| Batch 1, pair 2 (Off first) | 233 s, 2,000 s, 0 | 142 s, 1,282 s, 0 | 35.9% | not recorded | ❌ a minecraft-mcp gate run (`node --test` of its suite) overlapped the base arm |
| Batch 2, pair 1 (Base first) | 136 s, 1,208 s, 0 | 150 s, 1,344 s, 0 | -11.2% | 411 s / 553 s | ✅ |
| Batch 2, pair 2 (Off first) | 163 s, 1,390 s, 0 | 150 s, 1,350 s, 0 | 2.9% | 263 s / 520 s | ✅ |

- The median file saves in each kept pair: 12.1%, 6.2% and 16.4%. The largest files (`rerollStatGates`, `storyCard`, `pay`, `eachTurn`, other `reroll*`) were 10% to 45% slower in the Off arm of both batch 2 pairs, and that cancels the total.
- **Alone, not loaded:** `rerollStatGates` + `storyCard` under the lock, quiet runs: Base 23.8 s + 19.0 s, Off 22.7 s + 17.5 s, a 6% saving. So the off state does not slow those files itself.
- **Why this is not a decision:** the machine was busy in every arm. Peer CPU was 260 to 680 s per arm, from desktop apps and one stuck `node --cpu-prof` process that spins one core the whole time. In batch 2 the Off arms of `GameViewer` got 140 s and 260 s more peer CPU than their Base arms.
- A check ruled out one cause: the getter puts React's shared internals object into V8's dictionary mode (`%HasFastProperties` false). A variant that made it fast again ran no faster alone.

**`WorldEditor`: a mean saving of 21.7% over three kept pairs.**

| Pair | Base: wall, test, exit | Off: wall, test, exit | Saving | Peer CPU, base / off | Kept |
|---|---|---|---|---|---|
| Batch 1, pair 1 (Base first) | 111 s, 1,272 s, 0 | 89 s, 950 s, 0 | 25.3% | not recorded | ✅ |
| Batch 1, pair 2 (Off first) | 97 s, 1,107 s, 0 | 90 s, 976 s, 0 | 11.9% | not recorded | ✅ |
| Batch 2, pair 1 (Base first) | 107 s, 1,292 s, 0 | 87 s, 932 s, 0 | 27.9% | 341 s / 313 s | ✅ |
| Batch 2, pair 2 (Off first) | 112 s, 1,301 s, 0 | 101 s, 1,114 s, 0 | 14.4% | 678 s / 406 s | ❌ another session's vitest run overlapped the Off arm; a prepare and a minecraft-mcp `node --test` run overlapped the Base arm |

- The median file saves 22.1%, 11.1% and 27.1% in the kept pairs, with no file group slower.
- Batch 1's process watch saw two idle peer runs in every arm (a Playwright run and a `node --test` run, which used no CPU when checked). A minecraft-mcp `node --test "test/*.test.js"` run was also present in both arms of every batch 1 kept pair, `GameViewer` pair 1 included; its CPU was not recorded.
- **The discard rule:** a pair is out when a peer **gate run** or test run started during only one of its arms. The `test/*.test.js` run was present in both arms of each kept pair, so it loads both sides alike. The discarded `GameViewer` pair is different: a minecraft-mcp gate run (`ticket_gates.py` and a `node --test` of its whole suite) started about 100 s into the Base arm and ran in no Off arm.

### Warnings

React's warnings read the same with the recording on or off. Only `captureOwnerStack()` loses its content. A throwaway probe rendered each case in both states:

| Case | Off | On |
|---|---|---|
| A list with no keys | `Each child in a list should have a unique "key" prop. Check the render method of \`RowList\`.` | the same |
| `onClick` given a string | ``Expected `onClick` listener to be a function, instead got a value of `string` type.`` | the same |
| An error boundary's `componentStack` | `at Inner (…)`, `at Middle`, `at Boundary (…)` | the same |
| `captureOwnerStack()` in a component | `""` | `at Middle (…zzWarnProbe.test.tsx:16:57)` |

Vitest runs under Node, which has no `console.createTask`, so React adds no owner stack to a printed warning in either state.

### Not verified

All criteria are verified.

### For you

Nothing to judge in the app: the change is in the test setup only.
