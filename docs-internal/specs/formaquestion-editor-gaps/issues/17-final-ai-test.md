# 17: Final AI Test

Status: ready-for-agent
Blocked by: 16, 18, 19, 20, 21
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: high, because it has a `For you:` line, it can change prompt text or page text, and the result rests on a drifting model.

## What to build

The effort reaches the Q8 bar, or the report says which group does not and why.

- Run the full probe on the default cloud model: 14 groups, three questions each, five runs each, with ticket 01's control in the same batch. Run the two extra groups too. Smoke first.
- If a group misses its bar, find the cause in the request body first: a missing fact, unclear page text, or the model. Fix the page text or the rule, then run the full batch again. Do not change an answer key or a question to pass.
- Run the in-game leak cases again.
- Measure the largest page and the number of pages for each bundled world, and the index rebuild time.

Spec: Q8; Testing Decisions; Further Notes.

## Acceptance criteria

- [ ] All scored runs together reach 90%, and no group is below 80%, with each group's number beside its control in the ticket
- [ ] The two extra groups do not score below the control
- [ ] The in-game leak cases do not get worse than their last recorded run
- [ ] The answer keys did not change after the first scored batch
- [ ] The ticket reports the largest page, the pages per bundled world against the 400 limit, and the rebuild time against 50 ms

For you: With an item open in the World Editor, ask "check this item's placeholders" and "is this set up right?". Judge if the answers are useful.
