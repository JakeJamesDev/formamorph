# 01: Slow Tests in the Gate Note

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Sonnet 5.6 (`claude-sonnet-5-6`)
Reasoning effort: medium
Model rationale: medium, the default: the note and the reporter both exist, and their tests check the whole result.
Spec: `docs-internal/specs/test-timing/spec.md` (Problem Statement; Finding new tests; Q12)

## What to build

Formamorph's test gate hands its slow-test and new-test warnings to the gate runner, so that a later ticket can print them under `PASS`.

This ticket owns the shared shape: the gate note gains one field, `warnings`, a list of ready-to-print lines. Any gate in any repo may write it.

The new-test check moves from the title in the file text to recorded names. A test with fewer than 5 recorded runs is new. With no history at all, no test is new.

## Acceptance criteria

- [ ] A run with a regressed test, a test slow from load and an over-budget new test puts one line for each in `warnings`. A run with none of them writes no field.
- [ ] The list is capped and ends with a count of the rest. The note stays under its 16 KB limit with the largest list and 20 failed tests in it.
- [ ] A test from an `.each` table that has a full history is not called new.
- [ ] A new test in an old file is called new, and so is one in a new file.
- [ ] A checkout with no timing history, such as CI, warns about no new test.
- [ ] The gate note table in the hooks reference names the new field.
- [ ] A changelog fragment is written.
