# 02: Arm Comparison

Status: ready-for-agent
Blocked by: 01
Recommended model: Claude Opus 5.5 (`claude-opus-5-5`)
Reasoning effort: medium
Model rationale: Opus at medium, the default: clear-scope features on the loader from 01, checked by its seam tests.

## What to build

The user compares two arms of a case and sees exactly what the scorer matched.

- **Word diff per section** between paired arms. Unchanged sections collapse, and changed ones show inserted and removed words (Q7).
- **Evidence highlights by offset** in the request and the output, colored by the run's legend, with the label and note on hover (Q6).
- **Sorts** on the declared primary metric: largest gap between arms, worst first, best first, by case. Each respects the metric's good direction.
- **Narrow layout.** Below about 1200px, the arms become tabs at fixed positions, and switching tabs never moves them (Q8).

## Acceptance criteria

- [ ] The loader's diff marks inserted and removed words, and an unchanged section reports no change.
- [ ] Evidence lands on the right text by offset, in the request and in the output, including a match that is not a record name.
- [ ] The gap, worst and best sorts follow the primary metric and its direction, and each test fails when the direction is reversed.
- [ ] At 800px the arms show as tabs, and the tab positions measure the same across every selection; frame at `.scratch/frames/probe-viewer-02-800.png`, dark.
- [ ] At 1400px the arms sit side by side with the diff visible; frame at `.scratch/frames/probe-viewer-02-1400.png`, dark.
