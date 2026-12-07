# 07: Fix The UI Language Request Race

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: A concurrency bug with no reproduction yet. It may sit in the turn pipeline, where a wrong fix hides from the gates.

## What to build

Fix the race at its cause, so that a red test always means a real fault (Q21). `src/views/GameViewer.uiLanguage.test.tsx` compares the AI requests of a turn under English and under another UI Language. In four red prepares with no edit it saw 5, 6 or 5 requests where it expected 8, 7 or 7 (`expected [ …(5) ] to deeply equal [ …(8) ]`), in the cases with thinking mode off and staged. The ticket must say whether the game sends a different number of requests under load, which would be a product fault, or whether the test reads the list before the turn ends.

- Reproduce first. Run the file alone and under load, and read runtime state at the failing point before reasoning from the source.
- Say where the race is: in the test, in the test harness, or in the product code. A product race is fixed in the product.
- The fix adds no retry, raises no timeout, removes no assertion, and does not shape the test so the trigger cannot fire.
- Prove the fix: put the race back and see the test go red, then run the fixed file repeatedly under load.
- If the race cannot be reproduced after two attempts, stop and send what was tried to the spec session.
- When the fix changes behavior a player can see, write a changelog fragment.

## Acceptance criteria

- [x] The `## Landed` section names the cause in one sentence and where it was (test, harness or product). See Cause: the test.
- [x] The file went red at least once in a stated number of runs before the fix, with the command and the load used. Met by the pre-fix test under the 300 ms reply delay, which Q39 accepts in place of the gate load: `off` red in 10 of 11 runs. Counts and command under "Reproduction by timing".
- [x] With the race put back on the fixed tree, the test goes red. Met with the pre-fix test file run on today's product code, since the race was in the test file: same counts as above.
- [x] The fixed file passes 50 runs in a row under the same load, and the run count is stated. 50 of 50 runs green in a row (1173 s). "The same load" is the 300 ms reply delay: each run took the landed file plus a delayed copy of it, one vitest process at a time.
- [x] The diff adds no retry, no longer timeout and no weaker assertion. The diff changes no test or product file. The 10 s wait that `7dbf323ef` added waits for a condition (the stored endpoint check); it raised no timeout.
- [x] The `## Landed` section says whether the game itself sends fewer requests under load. It does not; see Product.

## Landed

**Cause:** the test sent its turn before the endpoint check that starts 1.2 s after mount had stored its answer, so the check's probe landed in one arm's request list only.

- Where: the test file.
- Fixed by: commit `7dbf323ef` (2026-12-06, "Fix Prompt Guard Race And Number Decimals"). Each arm now clears the endpoint memory (the stored check and the session's probe answers), waits for the stored check before Send, and records chat-endpoint bodies only.

**Every recorded red ran the pre-fix test.** This is inferred from the records; none was rerun.

- The four failing bases (`3a513a3a5`, `a7f39c814`, `2cdb47a92`, `9c4691150`) are all older than `7dbf323ef`.
- Their diffs hold a `{"model":"m"}` body and a probe at the end. The current test records neither.
- The latest red, logged 2026-12-07, has its stack at line 77. That is the assertion line of the pre-fix file; today it is line 90.

**Attempts at the real load (Q37).** Neither turned the current file red, and the pre-fix file was not run under them.

- The file alone: 3/3 green.
- `npx vitest run src/views/GameViewer`: 97 files at the repo's 50% worker cap, 820/820 green, 169 s.

**Reproduction by timing (Q39).** Every chat reply waits a fixed delay, the same in both arms. The knob is one line after `bodies.push(...)` in the stub: `if (process.env.DIAG_DELAY) await new Promise((r) => setTimeout(r, Number(process.env.DIAG_DELAY)));`. Each run is `DIAG_DELAY=<ms> npx vitest run <file>`, alone.

| Delay | Pre-fix test (`7dbf323ef^:src/views/GameViewer.uiLanguage.test.tsx`) | Current test |
|---|---|---|
| 60, 120, 180, 240 ms | green, 1 run each | green, 1 run (240 ms) |
| 300 ms | `off` red 10/11, `precall` 3/5, `staged` 1/5 (`[5] vs [7]`, `[6] vs [8]`, `[6] vs [7]`) | green, 1 run, then 50/50 |
| 360 ms | `off` red, 1 run | green, 1 run |
| 400, 500, 600 ms | `off` red 4/4 at each | green, 1 run (600 ms) |

**Product.** The game sends the same requests in both languages: 6 with thinking mode off, 7 staged. A diagnostic copy of the test read Regenerate Stats at each request, alone and under the 97-file load. It was disabled from Send to the end of the turn. The memory pass starts after it is enabled again.

**No permanent delayed case (Q41).** One `off` case at 300 ms takes 4.9 s, the whole cost of a new case (the plain `off` case takes 3.8 s). That is more than a few seconds, so it was left out, as Q41 rules. A reliability note for that decision: with the whole pre-fix fixture put back, the case went red in 1 of 5 runs as the file's fourth case. Without the per-arm reset, the earlier cases leave the probe answers in memory, so neither arm probes. Run first in its file, it would match the pre-fix `off` case (10/11).

### Not verified

- That no red happened under the current test: inferred from the failure records, and not reproduced under the real gate load.
- The pre-fix test under the real gate load: not run; the 300 ms delay stood in for it (Q39).

### For you

- Nothing a player can judge. The fault was in a test.

### Open for the spec session

- Whether to keep a timing case at about 5 s per run of the file. See "No permanent delayed case".
