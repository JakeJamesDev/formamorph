# 07: Decode The Legacy Forms

Status: ready-for-agent
Blocked by: 06
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: a migration path with an async worker and a fallback. The mounted tests reach it only through canned worker answers, so the ticket 03 fixtures are the one real check.

## What to build

A nested legacy save and a raw best-effort load go through the Save Codec. The player sees what ticket 01 left: no further change.

- Decode owns the choice among the three stored forms and the fallback order (Q8). A record that is not an envelope goes to the passed flatten function. A throw in the legacy path's flatten, migration or world fit falls back to the raw best-effort chain.
- The flatten function returns the two parts the worker returns today: the converted data and the flattened states. Play passes the worker; tests pass the direct function.
- Each form keeps its present chain. The module names each step a form skips: the raw form skips the world fit.
- Both forms return every per-save value with its default (Q16), and the nested form returns the converted rollback states (Q15).
- **Notices.** Legacy converted and conversion failed. The provider shows their toasts and writes no log line for them (Q19).
- **Progress toast.** The provider shows it before the flatten finishes and dismisses it on success and on failure (Q18). The ticket picks the smallest start signal that keeps today's timing: a classify call before decode, or a callback on the flatten function.
- The provider's load then holds one path: read the record, decode, apply, report.

## Acceptance criteria

- [ ] The provider's load holds no form check, no legacy branch and no migration call of its own.
- [ ] A codec test decodes the nested fixture of ticket 03 with the direct flatten function and matches the stored expected state.
- [ ] A codec test decodes the raw fixture with a flatten function that throws and matches the stored expected state, with the conversion-failed notice.
- [ ] A codec test shows a throw in the legacy migration, after a good flatten, also takes the raw fallback.
- [ ] The existing mounted tests that mock the worker's answer pass unedited.
- [ ] A mounted test shows the progress toast up during the conversion and gone after it, on success and on failure.
- [ ] One guard is proved to bite: with the fallback removed once, the raw fixture test is red.
- [ ] The spec's Further Notes list each gap found, with its evidence; none is fixed.
