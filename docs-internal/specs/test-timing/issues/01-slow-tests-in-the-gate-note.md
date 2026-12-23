# 01: Slow Tests in the Gate Note

Status: ready-for-human
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the note and the reporter both exist, and their tests check the whole result.
Spec: `docs-internal/specs/test-timing/spec.md` (Problem Statement; Finding new tests; Q12)

## What to build

Formamorph's test gate hands its slow-test and new-test warnings to the gate runner, so that a later ticket can print them under `PASS`.

This ticket owns the shared shape: the gate note gains one field, `warnings`, a list of ready-to-print lines. Any gate in any repo may write it.

The new-test check moves from the title in the file text to recorded names. A test is new when its file changed since the merge base with main and it has fewer than 5 recorded runs. With no history at all, no test is new.

## Acceptance criteria

- [x] A run with a regressed test, a test slow from load and an over-budget new test puts one line for each in `warnings`. A run with none of them writes no field. Verified: "writes one line for a new test over budget, a regressed one and one slow from load"; "is absent from a run with nothing to warn about".
- [x] The list is capped and ends with a count of the rest. The note stays under its 16 KB limit with the largest list and 20 failed tests in it. Verified: "stays under the note limit with 10 long lines, the count of the rest and 20 long failed names".
- [x] A test from an `.each` table that has a full history is not called new. Verified: `newTests` "counts a test with under five runs in a changed file".
- [x] A new test in an old file is called new, and so is one in a new file. Verified: "names each slow new test in a changed file and leaves the run green".
- [x] A checkout with no timing history, such as CI, warns about no new test. Verified: "names no new test in a checkout with no timing history" and its rerun twin.
- [x] The gate note table in the hooks reference names the new field. Verified: the `warnings` row in `implement-reference.md`, committed in `~/.claude`.
- [x] A changelog fragment is written. Verified: `docs-internal/changelog.d/test-timing-01.md`.
- [x] With a partial history, an over-budget test in an unchanged file is not called new. Verified: `newTests` "counts a test with under five runs in a changed file" (the unchanged file is left out).
- [x] A test that is slow in a first run and fast in the timeout rerun has no line in `warnings`. One that is slow in both has one line, with the rerun's numbers. Verified: "holds only the rerun's verdict on a rerun test, judged on the history from before the run", a real gate run.

## Landed

**Not verified**

- Nothing. The "Slow from load" line is tested on the verdict functions, not through a real gate run.

**For you**

- Nothing.
