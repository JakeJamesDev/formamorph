# 03: Isolate Each Rule

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Medium: a clear-scope change at the pure rule-pass seam, with prior art in the existing rule tests. The new finding row has a For you line, but its logic is fully testable.

## What to build

When one World Doctor rule throws, the author still sees every other finding, plus one finding that names the check that failed.

- The rule pass runs each rule in its own try/catch (Q4). A throw becomes one failure finding.
- The rule pass accepts a set of rule ids to skip. It adds a timed-out failure finding for each skipped rule. Ticket 05 feeds this set.
- A failure finding has the rule id `bench-check-failed`, a `failedRuleId` field, severity error, and a kind: failed or timed out. It has no Fix button and shows in Simple mode, even for an Advanced rule (Q10).
- The failure finding offers Copy Details with the payload from Q11: rule id, error name or "timed out", the stack frames without the message line, and the app version. Build it in the worker with the existing stack-frame helper of Error Details. Never include the error message.
- In DEV, the pass logs each rule's time.
- Write the finding's copy from the Writing Guide. The spec's words are placeholders.

## Acceptance criteria

- [ ] A rule-pass test with one rule that throws gives one `bench-check-failed` finding for it and every other rule's findings.
- [ ] A rule-pass test with a skip set gives a timed-out finding for each skipped rule, and never runs that rule.
- [ ] The failure finding has no Fix button and shows in Simple mode when the failed rule is Advanced.
- [ ] A test proves Copy Details leaves out the error message. Use an error whose message quotes world text.
- [ ] The no-Worker path gives the same failure findings as the worker path.
- [ ] A changelog fragment names the change: one broken check no longer hides the other findings.
- [ ] A frame of the failure finding in the Issues list, Simple mode, light and dark, at 1280 px: `.scratch/frames/failure-finding-light.png`, `.scratch/frames/failure-finding-dark.png`.

For you: open a world with a rule forced to throw (dev only) and read the failure finding and its Copy Details text in the Issues list.
