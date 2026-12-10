# 02: Trait Report As Its Own Check

Status: ready-for-agent
Blocked by: None (can start immediately)
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: high
Model rationale: High: it carries a For you line, and it changes the runner's timeout and skip path, where a miss can fail a whole pass that the unit tests' fake worker might not show.

## What to build

When the shared trait gate report is too slow or throws, the author sees one row for it, not ten, and the rest of the pass still shows.

- The report gets its own check id: a rule head whose summary is the new check name.
- The rule pass builds the report under that id's phase, before the first gate rule. The runner then treats a hang there like any stuck rule: it stops the worker and reruns the pass with that id skipped.
- With that id in the skip set, the rule pass skips all ten gate rules and gives one timed-out row for the report.
- A report that throws gives one failed row with Copy Details, and the ten gate rules are skipped for that pass.
- Check Again on the row runs the report and the ten rules again.
- A gate rule that throws after the report is built still fails alone, as today.
- The new check name and any row copy are written from the Writing Guide, from a facts list in the author's words. The spec's words are placeholders.

## Acceptance criteria

- [ ] A stuck-rule test with the fake Bench worker: a report phase that hangs gives one timed-out row with the new name, every non-gate finding still shows, and none of the ten gate rules runs.
- [ ] The same setup: Check Again on that row runs the report and the ten gate rules again.
- [ ] A rule-pass test: a report that throws gives one failed row, and no gate rule runs.
- [ ] A rule-pass test: the report's phase is posted before the first gate rule's phase.
- [ ] A rule-pass test: with the report's id in the skip set, the pass gives exactly one timed-out row for the ten gate rules.
- [ ] The no-Worker path gives the same rows as the worker path.
- [ ] A changelog fragment: a slow trait check shows as one row, not ten.
- [ ] A frame of the timed-out report row in the Bench Popover, light and dark, at 1280 px: `.scratch/frames/trait-report-timed-out-light.png`, `.scratch/frames/trait-report-timed-out-dark.png`.

For you: read the new check name in the timed-out row and decide whether an author knows which checks it covers.
